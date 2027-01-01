import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { project, pull, preview } from './test-utils/fixtures.mjs'
import { inspectPreview, waitForPreview } from './inspect.mjs'
import { authenticatePreview, getBrowserOptions } from './browser.mjs'

const origin =
  'https://personal-tools-preview-3gu245a1r-usyyys-projects.vercel.app'
const hostname = new URL(origin).hostname
const other = hostname.replace('3gu245a1r', 'abcdef123')
const secret = 'VERCEL_AUTOMATION_BYPASS_SECRET'

function cloudStatus(domains = [hostname], state = 'ready') {
  return {
    capturedAt: Date.now(),
    environment_id: 'task',
    spec_revision: '2',
    observed_spec_revision: '2',
    observations_current: true,
    network_policy: { state: 'enforced' },
    secrets: [
      {
        name: secret,
        state,
        target: { environment_variable: secret, allowed_domains: domains },
      },
    ],
  }
}

const revision = {
  number: 1,
  sha: pull(1).head.sha,
  environmentId: 'task',
  reviewedHost: hostname,
  reviewedDashboard: `${project}/abc`,
  reviewedDeploymentId: 42,
  cloud: cloudStatus(),
}

function buildVerification({
  head = pull(1).head,
  url = origin,
  target = url,
  commitState = 'success',
  merged = false,
  dashboard = `${project}/abc`,
  publisher = preview(origin).user,
  deployment = {},
  state = 'success',
} = {}) {
  const creator = preview(origin).user
  const requests = []
  const records = new Map([
    [
      'pulls/1',
      {
        ...pull(1),
        head,
        base: { ref: 'main' },
        state: merged ? 'closed' : 'open',
        merged,
      },
    ],
    [
      `commits/${revision.sha}/statuses`,
      [
        {
          context: 'Vercel',
          state: commitState,
          creator,
          target_url: dashboard,
        },
      ],
    ],
    [
      `deployments?sha=${revision.sha}&environment=Preview`,
      [
        {
          id: 42,
          creator,
          sha: revision.sha,
          environment: 'Preview',
          production_environment: false,
          ...deployment,
        },
      ],
    ],
    [
      'deployments/42/statuses',
      [
        {
          creator: publisher,
          state,
          environment_url: url,
          environment: 'Preview',
          target_url: target,
        },
      ],
    ],
  ])

  return {
    github: async (path) => records.get(path),
    requests,
    context: {
      request: {
        async get(url, options) {
          requests.push({ url, options })

          return { status: () => 302, headers: () => ({ location: '/' }) }
        },
      },
      cookies: async () => [
        { name: '_vercel_jwt', secure: true, domain: new URL(origin).hostname },
      ],
    },
  }
}

test('the CLI rejects discovery credentials and malformed browser status without echoing them', () => {
  const script = fileURLToPath(new URL('./inspect.mjs', import.meta.url))
  const readStatus = `import {readCloudStatus} from '${new URL('./inspect.mjs', import.meta.url)}'; readCloudStatus()`
  for (const [env, error] of [
    [{ [secret]: 'dummy-credential' }, /Unset the preview HTTP secret/],
    [{}, /Pass fresh environment_status/],
  ]) {
    const result = spawnSync(
      process.execPath,
      env[secret]
        ? [script, '1', revision.sha]
        : ['--input-type=module', '-e', readStatus],
      {
        env,
        input: 'bad-metadata',
        encoding: 'utf8',
      },
    )
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, error)
    assert.doesNotMatch(result.stderr, /dummy-credential|bad-metadata/)
  }
})

test('uses the HTTPS proxy without passing the bypass to Chromium', () => {
  const server = 'http://proxy.example:3128'

  const options = getBrowserOptions({
    HTTPS_PROXY: server,
    VERCEL_AUTOMATION_BYPASS_SECRET: 'placeholder',
  })

  assert.deepEqual(options, {
    env: { HTTPS_PROXY: server },
    proxy: { server },
  })
})

test('rejects a stale PR commit without sending the bypass', async () => {
  const { github, context, requests } = buildVerification({
    head: pull(2).head,
  })

  await assert.rejects(
    authenticatePreview(context, revision, 'placeholder', github),
    /PR head/,
  )

  assert.deepEqual(requests, [])
})

test('reports the verified host without sending a request when the secret is missing', async () => {
  const { github, context, requests } = buildVerification()

  await assert.rejects(authenticatePreview(context, revision, '', github), {
    message: `Missing preview HTTP secret for ${origin}`,
  })

  assert.deepEqual(requests, [])
})

test('hides request diagnostics when the cookie exchange fails', async () => {
  const { github, context } = buildVerification()
  const bypass = 'placeholder'
  const failure = new Error(`request headers include ${bypass}`)

  await assert.rejects(
    authenticatePreview(
      {
        ...context,
        request: {
          get: async () => {
            throw failure
          },
        },
      },
      revision,
      bypass,
      github,
    ),
    { message: 'Preview authentication failed' },
  )
})

for (const [reason, overrides] of Object.entries({
  'a pending commit status': { commitState: 'pending' },
  'a mismatched deployment status URL': { target: `https://${other}` },
  'a branch alias': { url: origin.replace('3gu245a1r', 'git-feature') },
  'a URL with a path': { url: `${origin}/` },
  'a non-HTTPS origin': { url: origin.replace('https:', 'http:') },
  'a fork': {
    head: { ...pull(1).head, repo: { full_name: 'fork/personal-tools' } },
  },
  'an inactive deployment': { state: 'inactive' },
  'a non-preview environment': { deployment: { environment: 'Staging' } },
  'a production deployment': { deployment: { production_environment: true } },
  'a deployment for a different commit': {
    deployment: { sha: pull(2).head.sha },
  },
  'a deployment status from another publisher': { publisher: { id: 42 } },
  'a commit status for another project': {
    dashboard: 'https://vercel.com/usyyys-projects/other/abc',
  },
  'another Vercel team’s hostname': {
    url: origin.replace('usyyys-projects', 'elsewhere'),
  },
})) {
  test(`rejects ${reason} without sending the bypass`, async () => {
    const { github, context, requests } = buildVerification(overrides)

    await assert.rejects(
      authenticatePreview(context, revision, 'placeholder', github),
      /preview|PR head/,
    )

    assert.deepEqual(requests, [])
  })
}

test('requests a cookie only at the immutable preview for the PR head', async () => {
  const { github, context, requests } = buildVerification()
  const bypass = 'placeholder'

  const verified = await authenticatePreview(context, revision, bypass, github)

  assert.equal(verified, origin)
  assert.deepEqual(requests, [
    {
      url: origin,
      options: {
        headers: {
          'x-vercel-protection-bypass': bypass,
          'x-vercel-set-bypass-cookie': 'true',
        },
        maxRedirects: 0,
      },
    },
  ])
})

test('discovery returns the records for manual review without declaring access ready', async () => {
  const { github } = buildVerification({ merged: true })
  assert.deepEqual(await inspectPreview(revision, github), {
    number: 1,
    sha: revision.sha,
    dashboard: revision.reviewedDashboard,
    githubDeploymentId: 42,
    hostname,
  })
})

for (const [reason, overrides] of Object.entries({
  'a different dashboard for the same hostname': {
    reviewedDashboard: `${project}/another`,
  },
  'a different GitHub deployment for the same hostname': {
    reviewedDeploymentId: 41,
  },
  'missing dashboard evidence': { reviewedDashboard: undefined },
  'missing deployment evidence': { reviewedDeploymentId: undefined },
})) {
  test(`blocks authentication with ${reason}`, async () => {
    const { github, context, requests } = buildVerification()
    await assert.rejects(
      authenticatePreview(
        context,
        { ...revision, ...overrides },
        'placeholder',
        github,
      ),
      /manual dashboard/,
    )
    assert.deepEqual(requests, [])
  })
}

for (const [reason, cloud] of Object.entries({
  'a snapshot from another task': { ...cloudStatus(), environment_id: 'other' },
  'an expired ready snapshot': {
    ...cloudStatus(),
    capturedAt: Date.now() - 61_000,
  },
  'a future timestamp': { ...cloudStatus(), capturedAt: Date.now() + 60_000 },
  'an undated snapshot': { ...cloudStatus(), capturedAt: undefined },
  'a pending settings revision': {
    ...cloudStatus(),
    observed_spec_revision: '1',
  },
  'missing Cloud status': undefined,
  'stale observations': { ...cloudStatus(), observations_current: false },
  'unknown policy': { ...cloudStatus(), network_policy: { state: 'unknown' } },
  'a wildcard': cloudStatus(['*.vercel.app']),
  'an alias': cloudStatus([hostname.replace('3gu245a1r', 'git-main')]),
  'multiple domains': cloudStatus([hostname, other]),
  'no domains': cloudStatus([]),
  'a direct variable': {
    ...cloudStatus(),
    secrets: [{ name: secret, target: { environment_variable: secret } }],
  },
  'duplicate bindings': {
    ...cloudStatus(),
    secrets: [...cloudStatus().secrets, ...cloudStatus().secrets],
  },
  'an unready binding': cloudStatus([hostname], 'unknown'),
  'no binding': { ...cloudStatus(), secrets: [] },
  'the previous host still active': cloudStatus([other]),
})) {
  test(`blocks authentication with ${reason}`, async () => {
    const { github, context, requests } = buildVerification()
    await assert.rejects(
      authenticatePreview(
        context,
        { ...revision, cloud },
        'placeholder',
        github,
      ),
      /Cloud|HTTP secret/,
    )
    assert.deepEqual(requests, [])
  })
}

test('requires the exact reviewed hostname even after Cloud switches to a new deployment at the same SHA', async () => {
  const { github } = buildVerification()
  const plan = await inspectPreview(revision, github)
  const next = buildVerification({ url: `https://${other}` })
  for (const reviewedHost of [
    undefined,
    plan.hostname,
    '*.vercel.app',
    `https://${other}`,
  ]) {
    await assert.rejects(
      authenticatePreview(
        next.context,
        { ...revision, reviewedHost, cloud: cloudStatus([other]) },
        'placeholder',
        next.github,
      ),
      /manual dashboard/,
    )
  }
  assert.deepEqual(next.requests, [])
})

test('waits for a pending build and verifies the PR head again before reporting the preview', async () => {
  for (const changed of [false, true]) {
    let github = buildVerification({ commitState: 'pending' }).github
    let waits = 0
    const result = waitForPreview(
      revision,
      (path) => github(path),
      async () => {
        waits++
        github = buildVerification({ head: pull(changed ? 2 : 1).head }).github
      },
    )
    if (changed) await assert.rejects(result, /PR head/)
    else assert.equal((await result).hostname, hostname)
    assert.equal(waits, 1)
  }
})

test('bounds pending retries and stops on failure or API error', async () => {
  for (const [github, retries] of [
    [buildVerification({ state: 'in_progress' }).github, 5],
    [buildVerification({ commitState: 'failure' }).github, 0],
    [
      async () => {
        throw new Error('GitHub lookup failed')
      },
      0,
    ],
  ]) {
    let waits = 0
    await assert.rejects(
      waitForPreview(revision, github, async () => {
        waits++
      }),
      /pending|failed/,
    )
    assert.equal(waits, retries)
  }
})
