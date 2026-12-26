import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { canPublish, selectRelease as selectReleasePlan } from './policy.mjs'

test('Pages requires successful checks and a verified or explicitly unaffected backend', () => {
  const ready = {
    selection: 'success',
    build: 'success',
    backend: 'success',
    required: 'true',
  }
  assert.equal(canPublish(ready), true)
  assert.equal(
    canPublish({ ...ready, required: 'false', backend: 'skipped' }),
    true,
  )
  for (const change of [
    { backend: 'failure' },
    { backend: 'cancelled' },
    { backend: 'skipped' },
    { required: '' },
    { selection: 'failure' },
    { build: 'failure' },
    { required: 'false', backend: 'failure' },
  ])
    assert.equal(
      canPublish({ ...ready, ...change }),
      false,
      JSON.stringify(change),
    )
})

const verified = { sha: 'a'.repeat(40), state: 'success' }

const reader = { slug: 'quran-reader', verifyJwt: false }
const readerConfig = '[functions.quran-reader]\nverify_jwt = false\n'
const readerEntrypoint = 'supabase/functions/quran-reader/index.ts'

function selectRelease(options, io) {
  return selectReleasePlan(options, {
    ...io,
    filesAt: io.filesAt ?? (() => [readerEntrypoint]),
    readAt: (sha, path) =>
      path === 'supabase/config.toml'
        ? io.filesAt
          ? io.readAt(sha, path)
          : readerConfig
        : io.readAt(sha, path),
  })
}

test('selects neither release for a documentation-only revision', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['README.md'],
    },
  )
  assert.deepEqual(result, { functions: [], pages: false })
})

test('selects neither release when only the Prototype agent guide changes since verified deployments', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['apps/prototype/AGENTS.md'],
    },
  )

  assert.deepEqual(result, { functions: [], pages: false })
})

test('a forced dispatch selects every eligible target at the verified revision', async () => {
  const digest = { slug: 'daily-digest', verifyJwt: true }
  const io = {
    latest: async () => verified,
    changedSince: async () => [],
    readAt: () =>
      `${readerConfig}[functions.daily-digest]\n[functions.local]\nenabled = false\n`,
    filesAt: () => [
      readerEntrypoint,
      `supabase/functions/${digest.slug}/index.ts`,
      'supabase/functions/local/index.ts',
    ],
  }

  const forced = await selectRelease({ manual: true, forceBackend: true }, io)
  const regular = await selectRelease({ manual: true }, io)

  assert.deepEqual(forced, { functions: [digest, reader], pages: true })
  assert.deepEqual(regular, { functions: [], pages: true })
})

test('selects both releases when deployment history and change detection are unavailable', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async (environment) =>
        environment === 'supabase-production' ? null : verified,
      changedSince: async () => {
        throw new Error('Missing ancestor')
      },
    },
  )
  assert.deepEqual(result, { functions: [reader], pages: true })
})

test('selects the backend after a failed attempt with no changed files', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async (environment) =>
        environment === 'supabase-production'
          ? { ...verified, state: 'failure' }
          : verified,
      changedSince: async () => [],
    },
  )
  assert.deepEqual(result, { functions: [reader], pages: false })
})

test('selects only Pages when a frontend file changes', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['apps/prototype/src/main.tsx'],
    },
  )
  assert.deepEqual(result, { functions: [], pages: true })
})

test('selects a pending API reference change for Pages without redeploying functions', async () => {
  const previouslyPublished = 'b'.repeat(40)
  const io = {
    latest: async (environment) =>
      environment === 'github-pages'
        ? { ...verified, sha: previouslyPublished }
        : verified,
    changedSince: async (sha) =>
      sha === previouslyPublished
        ? ['scripts/api-docs/pnpm-lock.yaml', 'README.md']
        : ['README.md'],
  }

  const result = await selectRelease({}, io)

  assert.deepEqual(result, { functions: [], pages: true })
})

test('selects Pages when a documented function or its configuration changes', async () => {
  for (const path of [
    'supabase/functions/quran-com-mushaf/read.ts',
    'supabase/config.toml',
  ]) {
    const result = await selectFunctionChanges([path])

    assert.equal(result.pages, true, path)
  }
})

test('selects Pages and reuses the verified backend when the artifact workflow changes', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['.github/workflows/pages-artifact.yml'],
    },
  )

  assert.deepEqual(result, { functions: [], pages: true })
})

test('selects only Pages when the shared auth package changes', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['packages/auth/src/index.ts'],
    },
  )

  assert.deepEqual(result, { functions: [], pages: true })
})

test('selects only Pages for a frontend dependency bump', async () => {
  const revision = 'b'.repeat(40)
  const manifest = 'apps/prototype/package.json'
  const lock = 'pnpm-lock.yaml'
  const oldManifest = readFileSync(manifest, 'utf8')
  const oldLock = readFileSync(lock, 'utf8')
  const react = JSON.parse(oldManifest).dependencies.react.replace(/^\^/, '')
  const updatedManifest = oldManifest.replaceAll(react, '99.0.0')
  const updatedLock = oldLock.replaceAll(react, '99.0.0')
  assert.notEqual(updatedManifest, oldManifest)
  assert.notEqual(updatedLock, oldLock)

  const result = await selectRelease(
    { revision },
    {
      latest: async () => verified,
      changedSince: async () => [manifest, lock],
      readAt: (sha, path) => {
        if (path === manifest)
          return sha === revision ? updatedManifest : oldManifest
        return sha === revision ? updatedLock : oldLock
      },
    },
  )
  assert.deepEqual(result, { functions: [], pages: true })
})

test('a changed Zod resolution selects the backend even when only the lockfile changed', async () => {
  const revision = 'b'.repeat(40)
  const lock = readFileSync('pnpm-lock.yaml', 'utf8')
  const manifest = JSON.parse(
    readFileSync('supabase/functions/package.json', 'utf8'),
  )
  const updatedLock = lock.replaceAll(manifest.dependencies.zod, '99.0.0')
  assert.notEqual(updatedLock, lock)
  const io = {
    latest: async () => verified,
    changedSince: async () => ['pnpm-lock.yaml'],
  }

  const changed = await selectRelease(
    { revision },
    {
      ...io,
      readAt: (sha) => (sha === revision ? updatedLock : lock),
    },
  )
  const unchanged = await selectRelease(
    { revision },
    { ...io, readAt: () => updatedLock },
  )

  assert.deepEqual(changed, { functions: [reader], pages: true })
  assert.deepEqual(unchanged, { functions: [], pages: true })
})

test('selects Reader when the coverage generator imports a different module', async () => {
  const manifest = 'supabase/functions/package.json'
  const before = JSON.parse(readFileSync(manifest, 'utf8'))
  const after = {
    ...before,
    exports: {
      ...before.exports,
      './quran-reader/coverage': './quran-reader/coverage-v2.ts',
    },
  }

  const result = await selectRelease(
    { revision: 'b'.repeat(40) },
    {
      latest: async () => verified,
      changedSince: async () => [manifest],
      readAt: (sha) => JSON.stringify(sha === verified.sha ? before : after),
    },
  )

  assert.deepEqual(result.functions, [reader])
})

test('unreadable generator dependencies require a backend release', async () => {
  const result = await selectRelease(
    { revision: 'b'.repeat(40) },
    {
      latest: async () => verified,
      changedSince: async () => ['pnpm-lock.yaml'],
      readAt: () => 'unknown lockfile layout',
    },
  )
  assert.deepEqual(result, { functions: [reader], pages: true })
})

test('retains release coverage for the existing shipped backend inputs', async () => {
  for (const path of [
    'supabase/functions/quran-reader/deno.lock',
    'supabase/functions/_shared/quran-foundation/token.ts',
    'packages/api-contracts/src/quran-reading.ts',
    'supabase/functions/quran-reader/assets/data/quran/publication.json',
    'supabase/functions/quran-reader/assets/data/lane/source/lane-7dd04e1.tar.gz',
    'supabase/functions/quran-reader/assets/data/mufradat/expanded-mappings.json',
    'supabase/functions/quran-reader/assets/scripts/quran-data/coverage-index.mjs',
    'supabase/functions/quran-reader/assets/scripts/lane-data/import.py',
    'supabase/functions/quran-reader/assets/scripts/mufradat-data/import.py',
    '.github/workflows/deploy-pages.yml',
    '.github/actions/setup-release-node/action.yml',
    'scripts/release-shared/github.mjs',
  ]) {
    const result = await selectRelease(
      {},
      {
        latest: async () => verified,
        changedSince: async () => [path],
      },
    )

    assert.deepEqual(result.functions, [reader], path)
  }
})

test('selects both releases when the shared runtime setup changes', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => [
        '.github/actions/setup-release-node/action.yml',
      ],
    },
  )

  assert.deepEqual(result, { functions: [reader], pages: true })
})

test('selects a newly configured function when its runtime changes', async () => {
  const slug = 'daily-digest'
  const entrypoint = `supabase/functions/${slug}/index.ts`
  const configuration = `[functions.${slug}]\nverify_jwt = false\n`
  const result = await selectRelease(
    { revision: 'b'.repeat(40) },
    {
      latest: async () => verified,
      changedSince: async () => ['supabase/config.toml', entrypoint],
      readAt: (sha) => (sha === verified.sha ? '' : configuration),
      filesAt: (sha) => (sha === verified.sha ? [] : [entrypoint]),
    },
  )

  assert.deepEqual(result.functions, [{ slug, verifyJwt: false }])
})

function selectFunctionChanges(
  paths,
  {
    before = '[functions.quran-reader]\n[functions.daily-digest]\n',
    after = before,
    oldFiles = [readerEntrypoint, 'supabase/functions/daily-digest/index.ts'],
    newFiles = oldFiles,
  } = {},
) {
  return selectRelease(
    { revision: 'b'.repeat(40) },
    {
      latest: async () => verified,
      changedSince: async () => paths,
      readAt: (sha) => (sha === verified.sha ? before : after),
      filesAt: (sha) => (sha === verified.sha ? oldFiles : newFiles),
    },
  )
}

test('selects only the functions whose runtime files changed', async () => {
  const digest = 'supabase/functions/daily-digest/handler.ts'
  const reader = 'supabase/functions/quran-reader/handler.ts'

  const single = await selectFunctionChanges([digest])
  const multiple = await selectFunctionChanges([digest, reader])

  assert.deepEqual(
    single.functions.map(({ slug }) => slug),
    ['daily-digest'],
  )
  assert.deepEqual(
    multiple.functions.map(({ slug }) => slug),
    ['daily-digest', 'quran-reader'],
  )
})

test('selects all targets for a shared runtime file with uncertain consumers', async () => {
  const result = await selectFunctionChanges([
    'supabase/functions/vocabulary-helpers/batch.ts',
  ])

  assert.deepEqual(
    result.functions.map(({ slug }) => slug),
    ['daily-digest', 'quran-reader'],
  )
})

test('selects the target whose deployment settings changed and omits retired targets', async () => {
  const oldEntrypoint = 'supabase/functions/obsolete/index.ts'
  const files = [readerEntrypoint, 'supabase/functions/daily-digest/index.ts']
  const after =
    '[functions.quran-reader]\n[functions.daily-digest]\nverify_jwt = false\n'

  const result = await selectFunctionChanges(
    ['supabase/config.toml', oldEntrypoint],
    {
      before: `${after.replace('false', 'true')}[functions.obsolete]\n`,
      after,
      oldFiles: [...files, oldEntrypoint],
      newFiles: files,
    },
  )

  assert.deepEqual(result.functions, [
    { slug: 'daily-digest', verifyJwt: false },
  ])
})

test('a Reader dependency update leaves personal Learning out of the release', async () => {
  const config = readFileSync('supabase/config.toml', 'utf8')
  const files = [
    readerEntrypoint,
    'supabase/functions/prototype-quran-vocabulary-learning/index.ts',
  ]

  const plan = await selectFunctionChanges(
    ['supabase/functions/quran-reader/deno.lock'],
    { before: config, oldFiles: files },
  )

  assert.deepEqual(plan.functions, [reader])
})

test('selects consumers of an import map or bundled asset owned by another target', async () => {
  const prefix = 'supabase/functions/quran-reader/'
  const settings =
    '[functions.quran-reader]\n[functions.daily-digest]\n' +
    'import_map = "./functions/quran-reader/deno.json"\n' +
    'static_files = ["./functions/quran-reader/assets/*.json"]\n'

  for (const path of [
    `${prefix}deno.json`,
    `${prefix}deno.lock`,
    `${prefix}assets/words.json`,
  ]) {
    const result = await selectFunctionChanges([path], { before: settings })

    assert.deepEqual(
      result.functions.map(({ slug }) => slug),
      ['daily-digest', 'quran-reader'],
      path,
    )
  }
})

test('publishes Prototype tooling changes without redeploying Reader', async () => {
  const result = await selectFunctionChanges([
    'apps/prototype/scripts/vocabulary/generate.ts',
  ])

  assert.deepEqual(result, { functions: [], pages: true })
})

test('selects the Quran reader for changes to its generated asset inputs', async () => {
  const result = await selectFunctionChanges([
    'supabase/functions/quran-reader/assets/data/quran/publication.json',
    'supabase/functions/quran-reader/assets/scripts/quran-data/coverage-index.mjs',
  ])

  assert.deepEqual(result.functions, [
    { slug: 'quran-reader', verifyJwt: true },
  ])
})

test('reuses production for changes limited to local functions, tests and documentation', async () => {
  const local = 'supabase/functions/local-playground/'
  const disabled = 'supabase/functions/disabled-preview/'
  const files = [readerEntrypoint, `${local}index.ts`, `${disabled}index.ts`]
  const paths = [
    `${local}index.ts`,
    `${disabled}handler.ts`,
    'supabase/functions/quran-reader/tests/dictionary.test.ts',
    'supabase/functions/quran-reader/operations.md',
    'supabase/functions/tests/setup.ts',
    'scripts/pages-release/policy.test.mjs',
  ]

  const result = await selectFunctionChanges(paths, {
    before: `${readerConfig}[functions.disabled-preview]\nenabled = false\n`,
    oldFiles: files,
  })

  assert.deepEqual(result.functions, [])
})

test('selects pending function changes from the backend baseline after a Pages-only release', async () => {
  const pagesSha = 'b'.repeat(40)
  const config = '[functions.daily-digest]\n'
  const entrypoint = 'supabase/functions/daily-digest/index.ts'

  const result = await selectRelease(
    { revision: 'c'.repeat(40) },
    {
      latest: async (environment) =>
        environment === 'github-pages'
          ? { ...verified, sha: pagesSha }
          : verified,
      changedSince: async (sha) => (sha === verified.sha ? [entrypoint] : []),
      filesAt: () => [entrypoint],
      readAt: () => config,
    },
  )

  assert.deepEqual(result, {
    functions: [{ slug: 'daily-digest', verifyJwt: true }],
    pages: false,
  })
})

test('selects consumers when a document shipped as a static asset changes', async () => {
  const settings =
    '[functions.quran-reader]\n[functions.daily-digest]\n' +
    'static_files = ["./functions/daily-digest/templates/*.md"]\n'

  const result = await selectFunctionChanges(
    ['supabase/functions/daily-digest/templates/email.md'],
    { before: settings },
  )

  assert.deepEqual(result.functions, [
    { slug: 'daily-digest', verifyJwt: true },
  ])
})
