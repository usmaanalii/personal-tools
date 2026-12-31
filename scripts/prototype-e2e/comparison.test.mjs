import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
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

test('the on-demand scan refuses a remote Docker engine before sending build inputs', (t) => {
  const { cwd } = buildTestRepository(t)
  writeFileSync(
    join(cwd, 'docker'),
    `#!/bin/sh
if [ "$1 $2" = 'context inspect' ]; then
  echo ssh://builder.invalid
  exit 0
fi
echo 'unexpected remote operation' >&2
exit 1
`,
    { mode: 0o755 },
  )

  const result = spawnSync('bash', ['scripts/prototype-e2e/scan-linux.sh'], {
    env: { ...process.env, PATH: `${cwd}:${process.env.PATH}` },
    encoding: 'utf8',
  })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /local Docker/)
  assert.doesNotMatch(result.stderr, /unexpected remote operation/)
})

function runPrePush(cwd, input, scanExit = 1, optIn = true) {
  const scripts = join(cwd, 'scripts/prototype-e2e')
  mkdirSync(scripts, { recursive: true })
  writeFileSync(
    join(scripts, 'scan-linux.sh'),
    `echo "scan $1"\nexit ${scanExit}\n`,
  )

  return spawnSync(join(import.meta.dirname, '../../.githooks/pre-push'), {
    cwd,
    env: { ...process.env, IMPECCABLE_LINUX_SCAN: optIn ? '1' : undefined },
    input,
    encoding: 'utf8',
  })
}

test('a default push to main skips the Linux scan even for a new branch', (t) => {
  const { cwd, write, commit } = buildTestRepository(t)
  write('README.md')
  const revision = commit()
  const result = runPrePush(
    cwd,
    `HEAD ${revision} refs/heads/main ${'0'.repeat(40)}\n`,
    1,
    false,
  )

  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
})

test('warns about an incomplete scan of the outgoing main commit and allows the push', (t) => {
  const { cwd, write, commit } = buildTestRepository(t)
  write('README.md')
  const base = commit()
  mkdirSync(join(cwd, 'apps/prototype'), { recursive: true })
  write('apps/prototype/home.tsx')
  const outgoing = commit()
  write('GLOSSARY.md')
  const head = commit()

  const result = runPrePush(
    cwd,
    `HEAD ${head} refs/heads/preview ${base}\nrefs/heads/fix ${outgoing} refs/heads/main ${base}\n`,
  )

  assert.equal(result.status, 0)
  assert.match(result.stderr, new RegExp(`scan ${outgoing}`))
  assert.doesNotMatch(result.stderr, new RegExp(head))
  assert.match(result.stderr, /incomplete/i)
})

test('scans a new main branch and reports the successful scanner output', (t) => {
  const { cwd, write, commit } = buildTestRepository(t)
  mkdirSync(join(cwd, 'packages/ui'), { recursive: true })
  write('packages/ui/theme.css')
  const revision = commit()

  const result = runPrePush(
    cwd,
    `HEAD ${revision} refs/heads/main ${'0'.repeat(40)}\n`,
    0,
  )

  assert.equal(result.status, 0)
  assert.equal(result.stderr, `scan ${revision}\n`)
})

test('leaves a main deletion alone', (t) => {
  const { cwd, write, commit } = buildTestRepository(t)
  write('README.md')
  const base = commit()

  const result = runPrePush(
    cwd,
    `(delete) ${'0'.repeat(40)} refs/heads/main ${base}\n`,
  )

  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
})

test('skips Linux scans for documentation and Next-only updates to main', (t) => {
  const { cwd, write, commit } = buildTestRepository(t)
  write('GLOSSARY.md')
  const base = commit()
  write('README.md')
  const docs = commit()
  mkdirSync(join(cwd, 'apps/next-vercel-supabase-app'), { recursive: true })
  write('apps/next-vercel-supabase-app/page.tsx')
  const next = commit()

  const result = runPrePush(
    cwd,
    `HEAD ${docs} refs/heads/main ${base}\nHEAD ${next} refs/heads/main ${docs}\n`,
  )

  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
})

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
