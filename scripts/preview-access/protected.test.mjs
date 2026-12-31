import assert from 'node:assert/strict'
import test from 'node:test'
import { project, pull, preview } from './test-utils/fixtures.mjs'
import { authenticatePreview, getBrowserOptions } from './browser.mjs'

const origin =
  'https://personal-tools-preview-3gu245a1r-usyyys-projects.vercel.app'
const revision = { number: 1, sha: pull(1).head.sha }

function buildVerification({
  head = pull(1).head,
  url = origin,
  dashboard = `${project}/abc`,
  publisher = preview(origin).user,
  deployment = {},
  state = 'success',
} = {}) {
  const creator = preview(origin).user
  const requests = []
  const records = new Map([
    ['pulls/1', { ...pull(1), head, base: { ref: 'main' }, state: 'open' }],
    [
      `commits/${revision.sha}/statuses`,
      [{ context: 'Vercel', state: 'success', creator, target_url: dashboard }],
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
      [{ creator: publisher, state, environment_url: url }],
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
      /preview/,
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
