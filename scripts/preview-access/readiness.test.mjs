import { getVercelUsage, checkVercel } from './vercel.mjs'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { inspectPreview, reportPreviews } from './readiness.mjs'
import { readInventory } from './qa.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getBlockers,
  checkReader,
  getWarnings,
  checkGoogle,
  checkDeployment,
} from './readiness.mjs'

const version = '20261229075206'
const origin =
  'https://personal-tools-preview-git-test-usyyys-projects.vercel.app'

test('requires separate Workset server verification after its migration is applied', () => {
  const files = [
    { filename: 'apps/workset/app.tsx' },
    { filename: `supabase/migrations/${version}_workset.sql`, status: 'added' },
  ]

  const blockers = getBlockers(files, { versions: [version] })

  assert.deepEqual(blockers, [
    'Verify Workset separately on its owner-only Sites server',
  ])
})

test('warns about missing token dates even when credentials prevent the health check', () => {
  const script = fileURLToPath(new URL('./readiness.mjs', import.meta.url))

  const result = spawnSync(process.execPath, [script], {
    env: {},
    encoding: 'utf8',
  })

  assert.equal(result.status, 1)
  assert.match(result.stdout, /::warning::Missing expiry for QA deployment/)
  assert.match(result.stderr, /Missing GitHub credentials/)
})

test('fails readiness in Actions when the sync output is missing', () => {
  const script = fileURLToPath(new URL('./readiness.mjs', import.meta.url))

  const result = spawnSync(process.execPath, [script], {
    env: { GITHUB_ACTIONS: 'true' },
    encoding: 'utf8',
  })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /Invalid QA registrations/)
})

test('reports a missing vocabulary flag and rolling team activity without printing settings', async () => {
  const run = async ([command, path, target, ...options]) => {
    if (
      command === 'env' &&
      path === 'ls' &&
      target === 'preview' &&
      options.includes('personal-tools-preview')
    )
      return '  VITE_SUPABASE_URL  hidden\n VITE_SUPABASE_PUBLISHABLE_KEY hidden'

    if (
      command === 'api' &&
      path.startsWith('/v6/deployments?') &&
      path.includes('since=86400000')
    )
      return JSON.stringify({ deployments: [{ state: 'READY' }] })

    throw new Error('Unexpected Vercel request')
  }

  const result = await checkVercel(run, 172800000)

  assert.deepEqual(result, {
    total: 1,
    cancelled: 0,
    warning: false,
    missing: ['VITE_QURAN_VOCABULARY_LEARNING'],
  })
})

test('fails a local quota check when the Vercel CLI is missing', () => {
  const script = fileURLToPath(new URL('./vercel.mjs', import.meta.url))

  const result = spawnSync(process.execPath, [script], {
    env: { PATH: '' },
    encoding: 'utf8',
  })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /Vercel CLI/)
})

test('warns at 80 team deployments and counts cancelled records separately', () => {
  const deployments = Array.from({ length: 79 }, () => ({ state: 'READY' }))

  const below = getVercelUsage(deployments)
  const threshold = getVercelUsage([...deployments, { state: 'CANCELED' }])

  assert.deepEqual(below, { total: 79, cancelled: 0, warning: false })
  assert.deepEqual(threshold, { total: 80, cancelled: 1, warning: true })
})

test('allows reading settings QA when vocabulary learning is offline', () => {
  const files = [
    { filename: 'apps/prototype/quran-vocabulary-tracker/reader-settings.tsx' },
  ]

  const blockers = getBlockers(files, {
    versions: [],
    functions: [],
    catalogue: false,
  })

  assert.deepEqual(blockers, [])
})

test('reports a failed Vercel build instead of waiting for it', () => {
  const preview = { origins: [], deployments: [] }

  for (const state of ['failure', 'error']) {
    const statuses = [{ context: 'Vercel', state }]

    assert.throws(
      () => checkDeployment(preview, statuses),
      /Vercel build failed/,
    )
  }
})

test('labels an unfinished deployment as waiting for Vercel', async () => {
  const preview = {
    number: 3,
    sha: 'a'.repeat(40),
    origins: [],
    deployments: [],
  }
  const github = async () => ({ statuses: [] })

  const report = await reportPreviews([preview], (row) =>
    inspectPreview(row, github, {}),
  )

  assert.deepEqual(report, {
    lines: ['#3 aaaaaaaa — Waiting for Vercel at this commit'],
    failed: false,
  })
})

function buildReadyPreview(files = []) {
  const deployment = 'https://vercel.com/team/preview/123'
  const preview = {
    number: 2,
    sha: '1'.repeat(40),
    origins: [origin],
    deployments: [deployment],
  }

  const pages = new Map([
    [
      `commits/${preview.sha}/status`,
      {
        statuses: [
          { context: 'Vercel', target_url: deployment, state: 'success' },
        ],
      },
    ],
    ['pulls/2/files?per_page=100&page=1', files],
    [
      'pulls/2',
      {
        state: 'open',
        base: { ref: 'main' },
        head: {
          sha: preview.sha,
          repo: { full_name: 'usmaanalii/personal-tools' },
        },
        user: { type: 'User' },
        author_association: 'OWNER',
        changed_files: files.length,
      },
    ],
  ])

  const registration = { number: preview.number, sha: preview.sha, origin }

  return { preview, registration, github: async (path) => pages.get(path) }
}

async function denyReader(url) {
  return new URL(url).pathname === '/auth/v1/authorize'
    ? Response.redirect('https://accounts.google.com/', 302)
    : new Response(null, { status: 403 })
}

test('waits without probing a preview that first became Ready after sync', async (t) => {
  const { preview, github } = buildReadyPreview()
  const request = t.mock.fn(denyReader)

  const report = await reportPreviews([preview], (row) =>
    inspectPreview(row, github, {}, request, []),
  )

  assert.deepEqual(report, {
    lines: ['#2 11111111 — Waiting for QA registration'],
    failed: false,
  })
  assert.equal(request.mock.callCount(), 0)
})

test('waits when only a different head or branch origin was registered', async (t) => {
  const { preview, github, registration } = buildReadyPreview()
  const request = t.mock.fn(denyReader)
  const registrations = [
    { ...registration, sha: '2'.repeat(40) },
    { ...registration, origin: origin.replace('-test-', '-other-') },
  ]

  const report = await reportPreviews([preview], (row) =>
    inspectPreview(row, github, {}, request, registrations),
  )

  assert.deepEqual(report.lines, ['#2 11111111 — Waiting for QA registration'])
  assert.equal(request.mock.callCount(), 0)
})

test('fails a registered Reader 403 even while another preview waits for registration', async () => {
  const { preview, github, registration } = buildReadyPreview()
  const pending = { ...preview, number: 3 }

  const report = await reportPreviews([preview, pending], (row) =>
    inspectPreview(row, github, {}, denyReader, [registration]),
  )

  assert.deepEqual(report, {
    lines: [
      '#2 11111111 — Reader access failed (HTTP 403)',
      '#3 11111111 — Waiting for QA registration',
    ],
    failed: true,
  })
})

test('keeps healthy links visible alongside a blocked PR without leaking raw errors', async () => {
  const previews = [1, 2, 3].map((number) => ({
    number,
    sha: String(number).repeat(40),
  }))
  const inspect = async ({ number }) => {
    if (number === 1) throw new Error('sensitive details')
    if (number === 2) return { origin, blockers: ['Missing private catalogue'] }

    return { origin, blockers: [] }
  }

  const report = await reportPreviews(previews, inspect)

  assert.equal(report.failed, true)
  assert.deepEqual(report.lines, [
    '#1 11111111 — Check failed',
    `[#2 22222222](${origin}/) — Partial. Missing private catalogue`,
    `[#3 33333333](${origin}/) — Checks passed`,
  ])
})

test('reports a verified Reader and Google redirect separately from a pending migration', async () => {
  const { preview, github, registration } = buildReadyPreview([
    { filename: `supabase/migrations/${version}_workset.sql`, status: 'added' },
  ])

  const request = async (url, options) => {
    if (
      new URL(url).pathname === '/auth/v1/authorize' &&
      options.redirect === 'manual'
    )
      return Response.redirect(
        'https://accounts.google.com/o/oauth2/v2/auth',
        302,
      )

    if (
      new URL(url).pathname === '/functions/v1/quran-reader/v3/chapters' &&
      options.headers.Origin === origin
    )
      return Response.json(
        {
          items: Array.from({ length: 114 }, (_, index) => ({ id: index + 1 })),
        },
        { headers: { 'access-control-allow-origin': origin } },
      )

    throw new Error('Unexpected request')
  }

  const result = await inspectPreview(
    preview,
    github,
    { versions: [] },
    request,
    [registration],
  )

  assert.deepEqual(result, {
    origin,
    blockers: [`Missing migration ${version}`],
  })
})

test('reads migration versions and the catalogue flag from the plain query result in Actions', async () => {
  const run = async ([command]) =>
    command === 'db' ? [{ versions: [version], catalogue: true }] : []

  const inventory = await readInventory(run)

  assert.deepEqual(inventory, {
    versions: [version],
    catalogue: true,
    functions: [],
  })
})

test('rejects incomplete or ambiguous QA inventory before reporting or deploying', async () => {
  const row = { versions: [version], catalogue: true }

  for (const result of [
    [{}],
    [],
    { rows: [row, row] },
    { rows: [{ ...row, versions: [null] }] },
    [{ ...row, catalogue: 'false' }],
    null,
  ]) {
    const run = async ([command]) => (command === 'db' ? result : [])

    await assert.rejects(readInventory(run), /Invalid QA inventory/)
  }
})

test('reads migration versions and only active functions from the QA project', async () => {
  const run = async (args) => {
    assert.ok(
      args.includes('--workdir') &&
        args[args.indexOf('--workdir') + 1] !== process.cwd(),
    )
    assert.ok(args.includes('--remote=bponobzvbmaxxawybiac'))

    if (args[0] === 'functions' && args[1] === 'list')
      return [
        { slug: 'quran-reader', status: 'ACTIVE' },
        { slug: 'other', status: 'REMOVED' },
      ]

    if (args[0] === 'db' && args[1] === 'query' && args.includes('--read-only'))
      return { rows: [{ versions: [version], catalogue: false }] }

    throw new Error('Unexpected command')
  }

  const inventory = await readInventory(run)

  assert.deepEqual(inventory, {
    versions: [version],
    catalogue: false,
    functions: ['quran-reader'],
  })
})

test('blocks an earlier Ready comment when the PR head deployed elsewhere', () => {
  const preview = { origins: [origin], deployments: ['https://vercel.com/old'] }
  const statuses = [
    {
      context: 'Vercel',
      state: 'success',
      target_url: 'https://vercel.com/new',
    },
  ]

  assert.throws(() => checkDeployment(preview, statuses), /Waiting for Vercel/)
})

test('rejects a redirect to the app when Google sign-in is disabled', async () => {
  const request = async () => Response.redirect(origin, 302)

  await assert.rejects(checkGoogle(origin, request), /Google/)
})

test('warns at fourteen days and distinguishes expired or missing expiry dates', () => {
  const dates = {
    access: '2027-03-15',
    deploy: '2027-03-16',
    read: '2027-03-01',
    unknown: '',
  }

  const warnings = getWarnings(dates, Date.parse('2027-03-01'))

  assert.deepEqual(warnings, [
    'Rotate access by 2027-03-15',
    'Expired read',
    'Missing expiry for unknown',
  ])
})

test('rejects a full catalogue returned for a different browser origin', async () => {
  const items = Array.from({ length: 114 }, (_, index) => ({ id: index + 1 }))
  const request = async () =>
    Response.json(
      { items },
      {
        headers: { 'access-control-allow-origin': 'https://example.com' },
      },
    )

  await assert.rejects(checkReader(origin, request), /Reader access/)
})

test('rejects a 114-row catalogue with duplicate chapter IDs', async () => {
  const items = Array.from({ length: 114 }, () => ({ id: 1 }))
  const request = async () =>
    Response.json(
      { items },
      { headers: { 'access-control-allow-origin': origin } },
    )

  await assert.rejects(checkReader(origin, request), /114 chapters/)
})

test('rejects a successful Reader response with the pre-live catalogue', async () => {
  const request = async () =>
    Response.json(
      { items: [{ id: 1 }, { id: 2 }] },
      {
        headers: { 'access-control-allow-origin': origin },
      },
    )

  await assert.rejects(checkReader(origin, request), /114 chapters/)
})

test('reports missing vocabulary dependencies even with an applied migration', () => {
  const files = [
    { filename: 'apps/prototype/quran-vocabulary-tracker/review/client.ts' },
  ]
  const inventory = {
    versions: [version],
    functions: ['quran-reader'],
    catalogue: false,
  }

  const blockers = getBlockers(files, inventory)

  assert.deepEqual(blockers, [
    'Missing vocabulary function',
    'Missing private catalogue',
    'Verify VITE_QURAN_VOCABULARY_LEARNING on the deployed build',
  ])
})

test('requires manual review for changed functions and edits to old migrations', () => {
  const files = [
    {
      filename: `supabase/migrations/${version}_workset.sql`,
      status: 'modified',
    },
    {
      filename: 'supabase/functions/quran-reader/index.ts',
      status: 'modified',
    },
    {
      filename: 'supabase/functions/quran-reader/tests/reader.test.ts',
      status: 'modified',
    },
  ]

  const blockers = getBlockers(files, { versions: [version] })

  assert.deepEqual(blockers, [
    'Review migration history',
    'Verify QA function revision',
  ])
})

test('lists only the missing PR migration when another is already applied', () => {
  const files = [
    {
      filename: 'supabase/migrations/20261228073157_initial.sql',
      status: 'added',
    },
    { filename: `supabase/migrations/${version}_workset.sql`, status: 'added' },
  ]

  const blockers = getBlockers(files, { versions: ['20261228073157'] })

  assert.deepEqual(blockers, [`Missing migration ${version}`])
})
