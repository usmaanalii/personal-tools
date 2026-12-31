import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import {
  getPreviewAccess,
  parseRegistrations,
  getPreviews,
  syncAccess,
  getChanges,
} from './sync.mjs'

const origin =
  'https://personal-tools-preview-git-test-supabase-ef0958-usyyys-projects.vercel.app'
const project = 'https://vercel.com/usyyys-projects/personal-tools-preview'

test('exits unsuccessfully when the workflow has no QA credential', () => {
  const script = fileURLToPath(new URL('./sync.mjs', import.meta.url))

  const result = spawnSync(process.execPath, [script], {
    env: {},
    encoding: 'utf8',
  })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /Missing QA workflow credentials/)
})

function preview(url, status = 'Ready') {
  return {
    user: { id: 35613825 },
    body: `| [personal-tools-preview](${project}) | ![${status}](https://vercel.com/static/status/ready.svg) [${status}](${project}/abc) | [Preview](${url}) | time |`,
  }
}

function pull(number) {
  return {
    number,
    head: {
      sha: String(number).repeat(40),
      repo: { full_name: 'usmaanalii/personal-tools' },
    },
    user: { type: 'User' },
    author_association: 'OWNER',
  }
}

test('reports the ready branch and head for each trusted PR including ones still waiting', async () => {
  const ready = pull(1)
  const waiting = pull(2)
  const pages = new Map([
    ['pulls?state=open&base=main&per_page=100&page=1', [ready, waiting]],
    ['issues/1/comments?per_page=100&page=1', [preview(origin)]],
    ['issues/2/comments?per_page=100&page=1', [preview(stale, 'Building')]],
  ])

  const previews = await getPreviews(async (path) => pages.get(path))

  assert.deepEqual(previews, [
    {
      number: 1,
      sha: ready.head.sha,
      origins: [origin],
      deployments: [`${project}/abc`],
    },
    { number: 2, sha: waiting.head.sha, origins: [], deployments: [] },
  ])
})

function openPull() {
  return { ...pull(1), state: 'open', base: { ref: 'main' }, changed_files: 1 }
}

test('returns the files for a trusted open PR at the requested commit', async () => {
  const pr = openPull()
  const files = [
    {
      filename: 'supabase/migrations/20261229075206_example.sql',
      status: 'added',
    },
  ]
  const pages = new Map([
    ['pulls/1', pr],
    ['pulls/1/files?per_page=100&page=1', files],
  ])

  const changes = await getChanges(
    async (path) => pages.get(path),
    pr.number,
    pr.head.sha,
  )

  assert.deepEqual(changes, files)
})

test('refuses a moved head, closed PR, changed base or untrusted author', async () => {
  const pr = openPull()

  for (const changed of [
    { head: pull(2).head },
    { state: 'closed' },
    { base: { ref: 'develop' } },
    { author_association: 'NONE' },
    { head: { ...pr.head, repo: { full_name: 'other/fork' } } },
  ]) {
    const github = async (path) =>
      path === 'pulls/1' ? { ...pr, ...changed } : [{}]

    await assert.rejects(
      getChanges(github, pr.number, pr.head.sha),
      /Expected trusted open PR/,
    )
  }
})

test('rejects an incomplete PR file list', async () => {
  const pr = openPull()
  const github = async (path) => (path === 'pulls/1' ? pr : [])

  await assert.rejects(
    getChanges(github, pr.number, pr.head.sha),
    /Incomplete PR/,
  )
})

test('rejects ambiguous pull numbers and abbreviated commits before contacting GitHub', async (t) => {
  const github = t.mock.fn()
  const pr = openPull()

  await assert.rejects(
    getChanges(github, '../issues', pr.head.sha),
    /Invalid PR/,
  )
  await assert.rejects(getChanges(github, 1, 'abc1234'), /Invalid PR/)
  assert.equal(github.mock.callCount(), 0)
})

test('returns each ready Vercel branch once across open PRs targeting main', async () => {
  const second =
    'https://personal-tools-preview-git-z-usyyys-projects.vercel.app'
  const pages = new Map([
    ['pulls?state=open&base=main&per_page=100&page=1', [pull(1), pull(2)]],
    ['issues/1/comments?per_page=100&page=1', [preview(second)]],
    [
      'issues/2/comments?per_page=100&page=1',
      [preview(origin), preview(origin)],
    ],
  ])

  const { origins } = await getPreviewAccess(async (path) => pages.get(path))

  assert.deepEqual(origins, [origin, second])
})

test('rejects copied comments, other projects, ignored deployments and lookalike hosts', async () => {
  const row = preview(origin)
  const comments = [
    { ...row, user: { id: 123 } },
    {
      ...row,
      body: row.body.replaceAll(project, 'https://vercel.com/team/other'),
    },
    preview(origin, 'Ignored'),
    preview(`${origin}.example.com`),
    preview(`${origin}/path`),
    preview(origin.replace('-git-', '-custom-')),
  ]
  const github = async (path) =>
    path.startsWith('pulls?') ? [pull(1)] : comments

  const { origins } = await getPreviewAccess(github)

  assert.deepEqual(origins, [])
})

test('finds a ready preview beyond the first page of comments', async () => {
  const pages = new Map([
    ['pulls?state=open&base=main&per_page=100&page=1', [pull(1)]],
    [
      'issues/1/comments?per_page=100&page=1',
      Array.from({ length: 100 }, () => ({ user: { id: 1 } })),
    ],
    ['issues/1/comments?per_page=100&page=2', [preview(origin)]],
  ])

  const { origins } = await getPreviewAccess(async (path) => pages.get(path))

  assert.deepEqual(origins, [origin])
})

const qa = 'https://api.supabase.com/v1/projects/bponobzvbmaxxawybiac'
const callback = '/quran-translation-grammar/'
const local = 'http://localhost:5173/'
const stale =
  'https://personal-tools-preview-git-old-usyyys-projects.vercel.app'

function qaApi(t, redirects, { secrets = [], fail = [] } = {}) {
  return t.mock.fn(async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer qa-test')
    assert.equal(options.redirect, 'error')

    if (url === `${qa}/config/auth` && options.method === 'GET') {
      return Response.json({ uri_allow_list: redirects })
    }

    if (url === `${qa}/secrets` && options.method === 'GET')
      return Response.json(secrets)

    if (fail.includes(options.method)) {
      return new Response('private', { status: 403 })
    }

    return new Response(null, { status: 204 })
  })
}

function writes(request) {
  return request.mock.calls
    .map(({ arguments: [url, options] }) => [options.method, url, options.body])
    .filter(([method]) => method !== 'GET')
    .map(([method, url, body]) => [method, url, JSON.parse(body)])
}

test('replaces stale QA access with the ready origin and exact callback while keeping local redirects', async (t) => {
  const request = qaApi(t, `${local},${stale}${callback}`)
  const github = async (path) =>
    path.startsWith('pulls?') ? [pull(1)] : [preview(origin)]

  await syncAccess(github, 'qa-test', request)

  assert.deepEqual(writes(request), [
    [
      'PATCH',
      `${qa}/config/auth`,
      { uri_allow_list: `${local},${origin}${callback}` },
    ],
    ['POST', `${qa}/secrets`, [{ name: 'QF_ALLOWED_ORIGINS', value: origin }]],
  ])
})

function qaWithReaderOrigin(t, { redirects = origin + callback, fail } = {}) {
  return qaApi(t, redirects, {
    fail,
    secrets: [
      {
        name: 'QF_ALLOWED_ORIGINS',
        value:
          '6e83ea0fdd27eb76882da382bf9c34bb7bec035bfed167369906710325372e80',
      },
    ],
  })
}

test('returns only the synced PR number, full head and origin when settings are unchanged', async (t) => {
  const request = qaWithReaderOrigin(t)
  const github = async (path) =>
    path.startsWith('pulls?') ? [pull(1)] : [preview(origin)]

  const registrations = await syncAccess(github, 'qa-test', request)

  assert.deepEqual(registrations, [
    { number: 1, sha: pull(1).head.sha, origin },
  ])
  assert.deepEqual(writes(request), [])
})

test('accepts a synced registration or an empty list but rejects missing or malformed sync output', () => {
  const entry = { number: 1, sha: pull(1).head.sha, origin }
  const invalid = [
    undefined,
    '',
    'invalid',
    'null',
    '{}',
    '[null]',
    JSON.stringify([{ ...entry, number: 0 }]),
    JSON.stringify([{ ...entry, sha: entry.sha.slice(0, 8) }]),
    JSON.stringify([{ ...entry, origin: `${origin}.example.com` }]),
  ]

  assert.deepEqual(parseRegistrations(JSON.stringify([entry])), [entry])
  assert.deepEqual(parseRegistrations('[]'), [])

  for (const value of invalid)
    assert.throws(() => parseRegistrations(value), /Invalid QA registrations/)
})

test('keeps existing access during a rebuild without admitting a first build', async (t) => {
  const request = qaWithReaderOrigin(t)
  const firstBuild =
    'https://personal-tools-preview-git-new-usyyys-projects.vercel.app'
  const pages = new Map([
    ['pulls?state=open&base=main&per_page=100&page=1', [pull(1), pull(2)]],
    ['issues/1/comments?per_page=100&page=1', [preview(origin, 'Building')]],
    [
      'issues/2/comments?per_page=100&page=1',
      [preview(firstBuild, 'Building')],
    ],
  ])

  const registrations = await syncAccess(
    async (path) => pages.get(path),
    'qa-test',
    request,
  )

  assert.deepEqual(registrations, [
    { number: 1, sha: pull(1).head.sha, origin },
  ])
  assert.deepEqual(writes(request), [])
})

test('removes a building preview’s callback when the Reader allows a different origin', async (t) => {
  const request = qaWithReaderOrigin(t, { redirects: stale + callback })
  const github = async (path) =>
    path.startsWith('pulls?') ? [pull(1)] : [preview(stale, 'Building')]

  await syncAccess(github, 'qa-test', request)

  assert.deepEqual(writes(request), [
    ['PATCH', `${qa}/config/auth`, { uri_allow_list: '' }],
    ['POST', `${qa}/secrets`, [{ name: 'QF_ALLOWED_ORIGINS', value: ',' }]],
  ])
})

test('reports a failed QA update without including the response body', async (t) => {
  const request = qaApi(t, '', { fail: ['POST'] })

  await assert.rejects(
    syncAccess(async () => [], 'qa-test', request),
    {
      message: 'QA POST secrets failed (HTTP 403)',
    },
  )
})

test('requests Reader removal and reports the Auth error when callback removal fails', async (t) => {
  const request = qaWithReaderOrigin(t, { fail: ['PATCH'] })

  await assert.rejects(
    syncAccess(async () => [], 'qa-test', request),
    {
      message: 'QA PATCH config/auth failed (HTTP 403)',
    },
  )

  assert.deepEqual(writes(request), [
    ['PATCH', `${qa}/config/auth`, { uri_allow_list: '' }],
    ['POST', `${qa}/secrets`, [{ name: 'QF_ALLOWED_ORIGINS', value: ',' }]],
  ])
})

test('reports both rejected QA writes without their response bodies', async (t) => {
  const request = qaWithReaderOrigin(t, { fail: ['PATCH', 'POST'] })

  await assert.rejects(
    syncAccess(async () => [], 'qa-test', request),
    (error) => {
      assert.ok(error instanceof AggregateError)
      assert.deepEqual(
        error.errors.map((cause) => cause.message),
        [
          'QA PATCH config/auth failed (HTTP 403)',
          'QA POST secrets failed (HTTP 403)',
        ],
      )
      assert.doesNotMatch(error.message, /private/)

      return true
    },
  )
})

test('registers the first callback without a blank redirect when Auth starts empty', async (t) => {
  const request = qaApi(t, '')
  const github = async (path) =>
    path.startsWith('pulls?') ? [pull(1)] : [preview(origin)]

  const registrations = await syncAccess(github, 'qa-test', request)

  assert.deepEqual(registrations, [
    { number: 1, sha: pull(1).head.sha, origin },
  ])
  assert.deepEqual(writes(request)[0], [
    'PATCH',
    `${qa}/config/auth`,
    { uri_allow_list: origin + callback },
  ])
})

test('clears the last callback and explicitly denies browser access when no PR is open', async (t) => {
  const request = qaApi(t, origin + callback)

  const registrations = await syncAccess(async () => [], 'qa-test', request)

  assert.deepEqual(registrations, [])
  assert.deepEqual(writes(request), [
    ['PATCH', `${qa}/config/auth`, { uri_allow_list: '' }],
    ['POST', `${qa}/secrets`, [{ name: 'QF_ALLOWED_ORIGINS', value: ',' }]],
  ])
})

test('excludes forks, automation accounts and untrusted authors even with a ready URL', async () => {
  const pulls = [
    { ...pull(1), head: { repo: { full_name: 'someone/fork' } } },
    { ...pull(2), user: { type: 'Bot' } },
    { ...pull(3), author_association: 'NONE' },
  ]
  const github = async (path) =>
    path.startsWith('pulls?') ? pulls : [preview(origin)]

  const { origins } = await getPreviewAccess(github)

  assert.deepEqual(origins, [])
})
