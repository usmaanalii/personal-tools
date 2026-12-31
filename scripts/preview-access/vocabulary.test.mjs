import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { hash } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { preview, pull } from './test-utils/fixtures.mjs'
import { cleanVocabulary } from './vocabulary.mjs'

const project = 'prj_aCJvnluktZnEVpvyR2g4BF7IpeqQ'
const team = 'teamId=team_MZ10t1hz7YShThLCkaopqpe6'
const inventory = `https://api.vercel.com/v10/projects/${project}/env?${team}`
const secrets =
  'https://api.supabase.com/v1/projects/bponobzvbmaxxawybiac/secrets'
const name = 'QURAN_VOCABULARY_ORIGINS'
const approved = 'https://qa.example.org'

function deletion(id) {
  return `https://api.vercel.com/v9/projects/${project}/env/${id}?${team}`
}

function registration(number, overrides = {}) {
  const pr = pull(number)
  const origin = `https://personal-tools-preview-git-test-${number}-usyyys-projects.vercel.app`
  const gitBranch = `feat/test-${number}`

  return {
    origin,
    pr: {
      ...pr,
      base: { ref: 'main' },
      head: { ...pr.head, ref: gitBranch },
      state: 'closed',
      merged: true,
      created_at: '2026-01-01T00:00:00Z',
      closed_at: '2026-01-03T00:00:00Z',
      ...overrides,
    },
    flag: {
      key: 'VITE_QURAN_VOCABULARY_LEARNING',
      id: `env_${number}`,
      gitBranch,
      target: ['preview'],
      customEnvironmentIds: [],
      comment: `qa-vocabulary #${number} ${origin}`,
      createdAt: Date.parse('2026-01-02T00:00:00Z'),
      updatedAt: Date.parse('2026-01-02T00:00:00Z'),
    },
  }
}

function openRegistration(number) {
  return registration(number, { state: 'open', merged: false, closed_at: null })
}

function providers(t, entries, options = {}) {
  const { baseline = approved, failOnce, reviseFlags } = options
  const pages = new Map(
    entries.flatMap(({ pr, origin }) => [
      [`pulls/${pr.number}`, pr],
      [`git/matching-refs/heads/${pr.head.ref}`, []],
      [`issues/${pr.number}/comments?per_page=100&page=1`, [preview(origin)]],
    ]),
  )

  const flags = entries.map(({ flag }) => flag).concat(options.extra ?? [])
  const initial =
    options.value ??
    [baseline, ...entries.map((entry) => entry.origin)].join(',')

  pages.set(
    'pulls?state=open&per_page=100&page=1',
    entries.map(({ pr }) => pr).filter((pr) => pr.state === 'open'),
  )

  const github = async (path) => {
    assert.ok(pages.has(path), path)

    return pages.get(path)
  }

  const request = t.mock.fn(async (url, { method, headers, redirect }) => {
    assert.equal(redirect, 'error')
    assert.equal(
      headers.Authorization,
      url === secrets ? 'Bearer qa' : 'Bearer vercel',
    )

    if (method === failOnce && !writes().some(([verb]) => verb === method))
      return new Response('private', { status: 403 })

    if (url === options.malformed) return new Response('private')

    const previousRead = request.mock.calls.some(
      ({ arguments: [path] }) => path === url,
    )

    if (method === 'GET' && url === inventory) {
      const deleted = successfulWrites('DELETE')
      const envs = flags.filter(
        (flag) => !deleted.some(([, path]) => path === deletion(flag.id)),
      )

      const posted = successfulWrites('POST').length > 0

      return Response.json({
        pagination: options.pagination,
        envs: previousRead && reviseFlags ? reviseFlags(envs, posted) : envs,
      })
    }

    if (method === 'GET' && url === secrets) {
      const saved = successfulWrites('POST').at(-1)?.[2][0].value
      const latest = previousRead ? (options.revisedValue ?? initial) : initial
      const current = options.stale ? initial : (saved ?? latest)

      return Response.json(
        Array.from({ length: options.count ?? 1 }, () => ({
          name,
          value: hash('sha256', current),
        })),
      )
    }

    if (method === 'POST' && url === secrets) return Response.json({})
    if (method === 'DELETE' && flags.some(({ id }) => url === deletion(id)))
      return Response.json([])

    assert.fail(`${method} ${url}`)
  })

  const run = () =>
    cleanVocabulary(
      github,
      { qa: 'qa', vercel: 'vercel', approved: baseline },
      request,
    )
  const writes = () =>
    request.mock.calls
      .map(({ arguments: [url, { method, body }] }) => [
        method,
        url,
        body && JSON.parse(body),
      ])
      .filter(([method]) => method !== 'GET')

  const successfulWrites = (method) =>
    writes()
      .filter(([verb]) => verb === method)
      .slice(failOnce === method ? 1 : 0)

  return { run, writes, pages }
}

test('removes only the merged preview from QA and Vercel alongside an open preview', async (t) => {
  const merged = registration(1)
  const active = openRegistration(2)
  const value = [approved, merged.origin, active.origin].join(',')
  const { run, writes } = providers(t, [active, merged], {
    value,
    extra: [
      { ...merged.flag, id: 'global', gitBranch: null, comment: null },
      { ...merged.flag, id: 'other', key: 'OTHER' },
      { ...merged.flag, id: 'legacy', gitBranch: 'feat/legacy', comment: null },
    ],
  })

  await run()

  assert.deepEqual(writes(), [
    ['POST', secrets, [{ name, value: `${approved},${active.origin}` }]],
    ['DELETE', deletion(merged.flag.id), undefined],
  ])
})

test('replaces the last origin with a reserved address on unmerged close', async (t) => {
  const closed = registration(1, { merged: false })
  const { run, writes } = providers(t, [closed], {
    value: closed.origin,
    baseline: '',
  })

  await run()

  assert.deepEqual(writes(), [
    ['POST', secrets, [{ name, value: 'https://disabled.invalid' }]],
    ['DELETE', deletion(closed.flag.id), undefined],
  ])
})

test('leaves both providers untouched when the QA allowlist includes an unknown origin', async (t) => {
  const closed = registration(1)
  const { run, writes } = providers(t, [closed], {
    value: `${approved},${closed.origin},https://unknown.example.org`,
  })

  await assert.rejects(run, /QA vocabulary digest/)

  assert.deepEqual(writes(), [])
})

test('reports unreadable provider metadata without disclosing response text or writing', async (t) => {
  for (const [malformed, message] of [
    [inventory, 'Unreadable Vercel inventory'],
    [secrets, 'Unreadable QA secrets'],
  ]) {
    const { run, writes } = providers(t, [registration(1)], { malformed })

    await assert.rejects(run, { message })

    assert.deepEqual(writes(), [])
  }
})

test('makes no changes when QA returns duplicate or missing Vocabulary secrets', async (t) => {
  for (const count of [2, 0]) {
    const { run, writes } = providers(t, [registration(1)], { count })

    await assert.rejects(run, /QA vocabulary digest/)

    assert.deepEqual(writes(), [])
  }
})

test('rejects an incomplete Vercel inventory before either write', async (t) => {
  const { run, writes } = providers(t, [registration(1)], {
    pagination: { count: 1, next: 123, prev: null },
  })

  await assert.rejects(run, /Incomplete Vercel inventory/)

  assert.deepEqual(writes(), [])
})

test('exits with a configuration error when credentials or the permanent list are missing', () => {
  const script = fileURLToPath(new URL('./vocabulary.mjs', import.meta.url))

  const settings = {
    GITHUB_TOKEN: 'github',
    SUPABASE_QA_ACCESS_TOKEN: 'qa',
    VERCEL_PREVIEW_TOKEN: 'vercel',
    QA_VOCABULARY_PERMANENT_ORIGINS: 'none',
  }

  for (const key of Object.keys(settings)) {
    const result = spawnSync(process.execPath, [script], {
      env: { ...settings, [key]: '' },
      encoding: 'utf8',
    })

    assert.equal(result.status, 1)
    assert.match(result.stderr, /Missing vocabulary cleanup configuration/)
  }
})

test('protects an open PR with a different branch that shares the same preview URL', async (t) => {
  const entry = registration(1)
  const { run, writes, pages } = providers(t, [entry])
  const active = openRegistration(2)
  pages.set('pulls?state=open&per_page=100&page=1', [active.pr])
  pages.set('issues/2/comments?per_page=100&page=1', [
    preview(entry.origin, 'Building'),
  ])

  await assert.rejects(run, /origin in use/)

  assert.deepEqual(writes(), [])
})

test('preserves the flag after a refused Supabase write and completes cleanup on retry', async (t) => {
  const entry = registration(1)
  const { run, writes } = providers(t, [entry], { failOnce: 'POST' })
  const update = ['POST', secrets, [{ name, value: approved }]]

  await assert.rejects(run, { message: 'QA POST secrets failed (HTTP 403)' })

  assert.deepEqual(writes(), [update])

  await run()

  assert.deepEqual(writes(), [
    update,
    update,
    ['DELETE', deletion(entry.flag.id), undefined],
  ])
})

test('rejects malformed permanent origins even with a matching digest', async (t) => {
  for (const baseline of [
    '*',
    ' ',
    'https://qa.example.org/path',
    `${approved},`,
    'null',
  ]) {
    const { run, writes } = providers(t, [registration(1)], { baseline })

    await assert.rejects(run, /Invalid permanent/)

    assert.deepEqual(writes(), [])
  }
})

test('refuses duplicate registrations or an origin also listed as permanent before writing', async (t) => {
  const entry = registration(1)

  for (const options of [
    { baseline: entry.origin },
    { extra: [{ ...entry.flag, id: 'second' }] },
    { extra: [{ ...entry.flag, comment: null }] },
  ]) {
    const { run, writes } = providers(t, [entry], options)

    await assert.rejects(run, /Ambiguous vocabulary/)

    assert.deepEqual(writes(), [])
  }
})

test('stops at either write if someone edits the marked flag', async (t) => {
  const entry = registration(1)

  for (const afterPost of [false, true]) {
    const { run, writes } = providers(t, [entry], {
      reviseFlags: (flags, posted) =>
        posted === afterPost
          ? [{ ...entry.flag, updatedAt: entry.flag.updatedAt + 1 }]
          : flags,
    })

    await assert.rejects(run, /Vocabulary registrations changed/)

    assert.deepEqual(
      writes(),
      afterPost ? [['POST', secrets, [{ name, value: approved }]]] : [],
    )
  }
})

test('makes no writes when cleanup runs again with zero or one open preview', async (t) => {
  const active = openRegistration(2)

  for (const entries of [[], [active]]) {
    const { run, writes } = providers(t, entries)

    await run()

    assert.deepEqual(writes(), [])
  }
})

test('refuses unsafe scope or ambiguous ownership of a marked Vercel flag before any write', async (t) => {
  const entry = registration(1)

  for (const change of [
    { target: ['preview', 'production'] },
    { target: ['development'] },
    { customEnvironmentIds: ['other'] },
    { configurationId: 'integration' },
    { system: true },
    { gitBranch: null },
    { gitBranch: 'main' },
    { id: '../other' },
    { comment: 'qa-vocabulary #1 https://other.example.org' },
    { comment: `qa-vocabulary #1/../2 ${entry.origin}` },
    { comment: `${entry.flag.comment} extra` },
  ]) {
    const flag = { ...entry.flag, ...change }
    const { run, writes } = providers(t, [{ ...entry, flag }])

    await assert.rejects(run, /Unsafe vocabulary flag/)

    assert.deepEqual(writes(), [])
  }
})

test('refuses cleanup without a trusted main PR for the exact branch and flag lifetime', async (t) => {
  const { pr } = registration(1)

  for (const change of [
    { head: { ...pr.head, repo: { full_name: 'fork/personal-tools' } } },
    { head: { ...pr.head, ref: 'another' } },
    { head: { ...pr.head, sha: '' } },
    { base: { ref: 'other' } },
    { user: { type: 'Bot' } },
    { author_association: 'NONE' },
    { created_at: '2026-01-02T01:00:00Z' },
    { closed_at: '2026-01-01T23:59:59Z' },
    { closed_at: null },
  ]) {
    const { run, writes } = providers(t, [registration(1, change)])

    await assert.rejects(run, /Unverified vocabulary PR/)

    assert.deepEqual(writes(), [])
  }
})

test('leaves both settings intact when the Vercel bot cannot confirm the marked origin', async (t) => {
  const entry = registration(1)

  for (const comments of [
    [],
    [preview(registration(2).origin)],
    [{ ...preview(entry.origin), user: { id: 123 } }],
  ]) {
    const { run, writes, pages } = providers(t, [entry])
    pages.set('issues/1/comments?per_page=100&page=1', comments)

    await assert.rejects(run, /Unverified vocabulary origin/)

    assert.deepEqual(writes(), [])
  }
})

test('blocks both writes on a reused branch or a new tip before a PR opens', async (t) => {
  const entry = registration(1)
  const { head } = entry.pr
  const replacement = {
    ...pull(2),
    head,
    state: 'open',
    base: { ref: 'release' },
  }

  for (const [path, rows] of [
    ['pulls?state=open&per_page=100&page=1', [replacement]],
    [
      'git/matching-refs/heads/feat/test-1',
      [{ ref: 'refs/heads/feat/test-1', object: { sha: pull(2).head.sha } }],
    ],
  ]) {
    const { run, writes, pages } = providers(t, [entry])
    pages.set(path, rows)

    await assert.rejects(run, /branch in use/)

    assert.deepEqual(writes(), [])
  }
})

test('keeps the branch flag until QA confirms the new digest', async (t) => {
  const closed = registration(1)
  const { run, writes } = providers(t, [closed], { stale: true })

  await assert.rejects(run, /QA vocabulary digest/)

  assert.deepEqual(writes(), [['POST', secrets, [{ name, value: approved }]]])
})

test('reports a refused Vercel deletion and retries just that flag on the next run', async (t) => {
  const entry = registration(1)
  const { run, writes } = providers(t, [entry], { failOnce: 'DELETE' })

  await assert.rejects(run, { message: 'Vercel DELETE failed (HTTP 403)' })
  await run()

  const remove = ['DELETE', deletion(entry.flag.id), undefined]
  assert.deepEqual(writes(), [
    ['POST', secrets, [{ name, value: approved }]],
    remove,
    remove,
  ])
})

test('cleans multiple missed closes in one run and makes no further writes on repeat', async (t) => {
  const first = registration(1)
  const second = registration(2, { merged: false })
  const { run, writes } = providers(t, [first, second])

  await run()

  const expected = [
    ['POST', secrets, [{ name, value: `${approved},${second.origin}` }]],
    ['DELETE', deletion(first.flag.id), undefined],
    ['POST', secrets, [{ name, value: approved }]],
    ['DELETE', deletion(second.flag.id), undefined],
  ]
  assert.deepEqual(writes(), expected)

  await run()

  assert.deepEqual(writes(), expected)
})

test('stops before overwriting an allowlist changed during ownership checks', async (t) => {
  const { run, writes } = providers(t, [registration(1)], {
    revisedValue: 'https://another-approved.example.org',
  })

  await assert.rejects(run, /QA vocabulary digest/)

  assert.deepEqual(writes(), [])
})
