import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { canPublish, needsBackendRelease, selectRelease } from './policy.mjs'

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

test('selects neither release for a documentation-only revision', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['README.md'],
    },
  )
  assert.deepEqual(result, { backend: false, pages: false })
})

test('selects neither release when only the Prototype agent guide changes since verified deployments', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['apps/prototype/AGENTS.md'],
    },
  )

  assert.deepEqual(result, { backend: false, pages: false })
})

test('controlled manual recovery can redeploy the backend at the current revision', async () => {
  const io = { latest: async () => verified, changedSince: async () => [] }
  assert.deepEqual(
    await selectRelease({ manual: true, forceBackend: true }, io),
    {
      backend: true,
      pages: true,
    },
  )
  assert.deepEqual(await selectRelease({ manual: true }, io), {
    backend: false,
    pages: true,
  })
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
  assert.deepEqual(result, { backend: true, pages: true })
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
  assert.deepEqual(result, { backend: true, pages: false })
})

test('selects only Pages when a frontend file changes', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['apps/prototype/src/main.tsx'],
    },
  )
  assert.deepEqual(result, { backend: false, pages: true })
})

test('selects Pages and reuses the verified backend when the artifact workflow changes', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['.github/workflows/pages-artifact.yml'],
    },
  )

  assert.deepEqual(result, { backend: false, pages: true })
})

test('selects only Pages when the shared auth package changes', async () => {
  const result = await selectRelease(
    {},
    {
      latest: async () => verified,
      changedSince: async () => ['packages/auth/src/index.ts'],
    },
  )

  assert.deepEqual(result, { backend: false, pages: true })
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
  assert.deepEqual(result, { backend: false, pages: true })
})

test('a changed Zod resolution selects the backend even when only the lockfile changed', async () => {
  const revision = 'b'.repeat(40)
  const lock = readFileSync('pnpm-lock.yaml', 'utf8')
  const manifest = JSON.parse(
    readFileSync('apps/prototype/package.json', 'utf8'),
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

  assert.deepEqual(changed, { backend: true, pages: true })
  assert.deepEqual(unchanged, { backend: false, pages: true })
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
  assert.deepEqual(result, { backend: true, pages: true })
})

test('frontend and unrelated changes reuse the verified backend', () => {
  assert.equal(
    needsBackendRelease(['apps/prototype/src/main.tsx', 'README.md']),
    false,
  )
})

test('backend README and policy-test changes do not redeploy a verified bundle', () => {
  assert.equal(
    needsBackendRelease([
      'supabase/functions/quran-reader/README.md',
      'scripts/pages-release/policy.test.mjs',
      'scripts/release-shared/github.test.mjs',
    ]),
    false,
  )
})

test('colocated Quran reader tests reuse the verified backend', () => {
  assert.equal(
    needsBackendRelease([
      'supabase/functions/quran-reader/tests/dictionary.test.ts',
    ]),
    false,
  )
})

test('changes confined to the retired greeting function do not select a backend release', () => {
  assert.equal(
    needsBackendRelease(['supabase/functions/hello/index.ts']),
    false,
  )
})

test('each shipped backend input selects a backend release', () => {
  for (const path of [
    'supabase/config.toml',
    'supabase/functions/quran-reader/deno.lock',
    'supabase/functions/_shared/quran-foundation/token.ts',
    'packages/api-contracts/src/quran-reading.ts',
    'apps/prototype/data/quran/publication.json',
    'apps/prototype/data/lane/source.zip',
    'apps/prototype/data/mufradat/source.xml',
    'apps/prototype/scripts/quran-data/coverage-index.mjs',
    'apps/prototype/scripts/lane-data/import.py',
    'apps/prototype/scripts/mufradat-data/import.py',
    '.github/workflows/deploy-pages.yml',
    '.github/actions/setup-release-node/action.yml',
    'scripts/release-shared/github.mjs',
  ])
    assert.equal(needsBackendRelease([path]), true, path)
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

  assert.deepEqual(result, { backend: true, pages: true })
})
