import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { changedPaths } from '../release-shared/comparison.mjs'
import { verifiedBase } from '../release-shared/verification-history.mjs'
import { selectPrototypeE2e } from './selection.mjs'

function buildTestRepository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'ci-comparison-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  git('init', '-b', 'main')
  git('config', 'user.name', 'CI fixture')
  git('config', 'user.email', 'ci@example.invalid')
  const write = (file) => writeFileSync(join(cwd, file), `${file}\n`)
  const commit = () => {
    git('add', '.')
    git('commit', '-m', 'Fixture change')
    return git('rev-parse', 'HEAD')
  }
  return { cwd, git, write, commit }
}

test('uses combined-workflow history only when the Prototype summary passed', async (t) => {
  const { commit, write } = buildTestRepository(t)
  write('README.md')
  const verified = commit()
  const run = { id: 17, conclusion: 'success', head_sha: verified }
  const history = (jobs) => async (path) => {
    if (path.startsWith('actions/workflows/')) return { workflow_runs: [run] }
    assert.equal(path, 'actions/runs/17/jobs?filter=latest')
    return { jobs }
  }
  const combinedBase = (jobs) =>
    verifiedBase(history(jobs), '18', 'deploy-pages.yml', 'playwright')

  assert.equal(
    await combinedBase([{ name: 'playwright', conclusion: 'success' }]),
    verified,
  )
  assert.equal(
    await combinedBase([{ name: 'playwright', conclusion: 'skipped' }]),
    null,
  )
  assert.equal(
    await combinedBase([
      { name: 'Pages quality and routing', conclusion: 'success' },
    ]),
    null,
  )
})

test('compares the tested PR merge against its event base and includes deletions and both sides of a move', (t) => {
  const { cwd, git, write, commit } = buildTestRepository(t)
  write('old.ts')
  write('removed.ts')
  const fork = commit()
  git('switch', '-c', 'feature')
  git('mv', 'old.ts', 'new.ts')
  unlinkSync(join(cwd, 'removed.ts'))
  const feature = commit()
  git('switch', 'main')
  write('upstream.ts')
  const base = commit()
  git('merge', '--no-ff', '-m', 'Tested PR merge', 'feature')
  const revision = git('rev-parse', 'HEAD')

  assert.deepEqual(changedPaths({ cwd, base, revision, pullRequest: true }), [
    'new.ts',
    'old.ts',
    'removed.ts',
  ])
  for (const staleBase of [fork, feature, 'a'.repeat(40)]) {
    assert.equal(
      changedPaths({ cwd, base: staleBase, revision, pullRequest: true }),
      null,
    )
  }
  assert.throws(
    () => changedPaths({ cwd, base, revision: feature }),
    /checkout does not match/,
  )
})

test('includes unresolved frontend input from a failed push before a documentation-only push', async (t) => {
  const { cwd, write, commit } = buildTestRepository(t)
  write('README.md')
  const verified = commit()
  write('package.json')
  const failed = commit()
  write('AGENTS.md')
  const revision = commit()
  const changedSince = (base) => changedPaths({ cwd, base, revision })

  assert.deepEqual(changedSince(failed), ['AGENTS.md'])
  assert.deepEqual(changedSince(revision), [])
  assert.equal(changedSince('a'.repeat(40)), null)
  assert.equal(
    await selectPrototypeE2e(
      { event: 'push', runId: '3' },
      {
        changedSince,
        github: async () => ({
          workflow_runs: [
            { conclusion: 'cancelled', head_sha: failed },
            { conclusion: 'success', head_sha: verified },
          ],
        }),
      },
    ),
    true,
  )
})

test('uses conservative verification for incomplete API results but propagates Git detector errors', async () => {
  assert.equal(
    await selectPrototypeE2e(
      { event: 'push' },
      { github: async () => ({ total_count: 2 }) },
    ),
    true,
  )

  await assert.rejects(
    selectPrototypeE2e(
      { event: 'pull_request', pullRequestBase: 'a'.repeat(40) },
      {
        changedSince: () => {
          throw new Error('Git detector error')
        },
      },
    ),
    /Git detector error/,
  )
})
