import assert from 'node:assert/strict'
import test from 'node:test'
import { selectPrototypeE2e } from './selection.mjs'

test('does not select Prototype E2E for a Quran README-only pull request', async () => {
  const selected = await selectPrototypeE2e(
    { event: 'pull_request', pullRequestBase: 'a'.repeat(40) },
    { changedSince: () => ['supabase/functions/quran-reader/README.md'] },
  )

  assert.equal(selected, false)
})

test('does not select Prototype E2E for a Quran README-only push after successful verification', async () => {
  const verified = 'a'.repeat(40)

  const selected = await selectPrototypeE2e(
    { event: 'push' },
    {
      github: async () => ({
        workflow_runs: [{ conclusion: 'success', head_sha: verified }],
      }),
      changedSince: (base) =>
        base === verified
          ? ['supabase/functions/quran-reader/README.md']
          : null,
    },
  )

  assert.equal(selected, false)
})

test('selects Prototype E2E when GitHub cannot supply main verification history', async () => {
  const selected = await selectPrototypeE2e(
    { event: 'push' },
    {
      github: async () => {
        throw new Error('GitHub unavailable')
      },
      changedSince: () => [],
    },
  )

  assert.equal(selected, true)
})

test('selects Prototype E2E for a pull request that changes shared auth and the Quran README', async () => {
  const selected = await selectPrototypeE2e(
    { event: 'pull_request', pullRequestBase: 'a'.repeat(40) },
    {
      changedSince: () => [
        'supabase/functions/quran-reader/README.md',
        'packages/auth/src/index.ts',
      ],
    },
  )

  assert.equal(selected, true)
})

test('selects Prototype E2E on a documentation push with shared auth awaiting verification', async () => {
  const unverified = 'a'.repeat(40)
  const verified = 'b'.repeat(40)

  const selected = await selectPrototypeE2e(
    { event: 'push' },
    {
      github: async () => ({
        workflow_runs: [
          { conclusion: 'failure', head_sha: unverified },
          { conclusion: 'success', head_sha: verified },
        ],
      }),
      changedSince: (base) => [
        'supabase/functions/quran-reader/README.md',
        ...(base === verified ? ['packages/auth/src/index.ts'] : []),
      ],
    },
  )

  assert.equal(selected, true)
})

test('does not select Prototype E2E for a Prototype agent-guide-only pull request', async () => {
  const selected = await selectPrototypeE2e(
    { event: 'pull_request', pullRequestBase: 'a'.repeat(40) },
    { changedSince: () => ['apps/prototype/AGENTS.md'] },
  )

  assert.equal(selected, false)
})

test('selects Prototype verification when a new workspace package has no known consumers', async () => {
  const selected = await selectPrototypeE2e(
    { event: 'pull_request', pullRequestBase: 'a'.repeat(40) },
    { changedSince: () => ['packages/new-package/package.json'] },
  )

  assert.equal(selected, true)
})
