import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import test from 'node:test'
import { selectMigration, deployMigration } from './deployment.mjs'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const version = '20261229075206'
const filename = `supabase/migrations/${version}_workset.sql`
const sha = 'a'.repeat(40)
const sql = 'create table public.demo (id bigint);'

test('refuses apply outside an owner dispatch from main before loading credentials', () => {
  const script = fileURLToPath(new URL('./deployment.mjs', import.meta.url))

  const result = spawnSync(process.execPath, [script], {
    env: { QA_APPLY: 'true' },
    encoding: 'utf8',
  })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /Owner dispatch from main required/)
})

function githubForMigration() {
  const pages = new Map([
    ['pulls/1/files?per_page=100&page=1', [migration({ sha: 'blob' })]],
    [
      'pulls/1',
      {
        state: 'open',
        base: { ref: 'main' },
        head: { sha, repo: { full_name: 'usmaanalii/personal-tools' } },
        user: { type: 'User' },
        author_association: 'OWNER',
        changed_files: 1,
      },
    ],
    [
      `contents/${filename}?ref=${sha}`,
      {
        type: 'file',
        sha: 'blob',
        encoding: 'base64',
        content: Buffer.from(sql).toString('base64'),
      },
    ],
  ])

  return async (path) => pages.get(path)
}

function plan(overrides = {}) {
  return {
    dryRun: true,
    target: { project_ref: 'bponobzvbmaxxawybiac' },
    migrations: ['20261229075206_workset.sql'],
    roles: [],
    seeds: [],
    ...overrides,
  }
}

test('stops after planning when Supabase selects different or extra SQL, seed data, roles or a different project', async (t) => {
  for (const change of [
    { migrations: ['20261229075206_other.sql'] },
    { migrations: ['other.sql', ...plan().migrations] },
    { seeds: ['seed.sql'] },
    { roles: ['admin.sql'] },
    { target: { project_ref: 'another-project' } },
  ]) {
    const run = t.mock.fn(async () => plan(change))

    await assert.rejects(
      deployMigration(
        { number: 1, sha, version, apply: true },
        githubForMigration(),
        [],
        run,
      ),
      /Unexpected QA plan/,
    )
    assert.equal(run.mock.callCount(), 2)
  }
})

test('loads QA history before a dry run with only the pinned new SQL', async (t) => {
  const run = t.mock.fn(async (args, directory) => {
    if (args[0] === 'migration') return

    assert.equal(await readFile(join(directory, filename), 'utf8'), sql)
    assert.deepEqual(await readdir(join(directory, 'supabase/migrations')), [
      '20261229075206_workset.sql',
    ])

    return plan()
  })

  await deployMigration(
    { number: 1, sha, version },
    githubForMigration(),
    [],
    run,
  )

  assert.deepEqual(
    run.mock.calls.map((call) => call.arguments[0]),
    [
      ['migration', 'fetch', '--remote=bponobzvbmaxxawybiac', '--yes'],
      [
        'db',
        'push',
        '--remote=bponobzvbmaxxawybiac',
        '--include-all',
        '--skip-vault',
        '--dry-run',
      ],
    ],
  )
})

function migration(overrides = {}) {
  return { filename, status: 'added', ...overrides }
}

test('selects only the reviewed PR migration from the changed files', () => {
  const files = [{ filename: 'supabase/ownership.yaml' }, migration()]

  const selected = selectMigration(files, version, ['20261229094500'])

  assert.equal(selected, filename)
})

test('fails verification if the CLI reports a dry run after approval', async (t) => {
  const run = t.mock.fn(async () => plan())

  await assert.rejects(
    deployMigration(
      { number: 1, sha, version, apply: true },
      githubForMigration(),
      [],
      run,
    ),
    /QA apply did not confirm/,
  )
})

test('stops before applying if the head changes during planning', async (t) => {
  const github = githubForMigration()
  const run = t.mock.fn(async () => plan())
  const moved = async (path) => {
    const response = await github(path)

    if (path === 'pulls/1' && run.mock.callCount() === 2)
      return { ...response, head: { ...response.head, sha: 'b'.repeat(40) } }

    return response
  }

  await assert.rejects(
    deployMigration({ number: 1, sha, version, apply: true }, moved, [], run),
    /Expected trusted open PR/,
  )
  assert.equal(run.mock.callCount(), 2)
})

test('applies the single approved file to QA only after the dry run', async (t) => {
  const run = t.mock.fn(async (args) =>
    plan({ dryRun: args.includes('--dry-run') }),
  )

  const deployed = await deployMigration(
    { number: 1, sha, version, apply: true },
    githubForMigration(),
    [],
    run,
  )

  assert.equal(deployed, '20261229075206_workset.sql')
  assert.deepEqual(
    run.mock.calls.map((call) => call.arguments[0].at(-1)),
    ['--yes', '--dry-run', '--yes'],
  )
  assert.deepEqual(run.mock.calls[2].arguments[0], [
    'db',
    'push',
    '--remote=bponobzvbmaxxawybiac',
    '--include-all',
    '--skip-vault',
    '--yes',
  ])
})

test('rejects a substituted migration before calling the CLI', async (t) => {
  const run = t.mock.fn()
  const github = githubForMigration()
  const substituted = async (path) =>
    path.startsWith('contents/')
      ? { ...(await github(path)), sha: 'different' }
      : github(path)

  await assert.rejects(
    deployMigration({ number: 1, sha, version }, substituted, [], run),
    /Pinned source/,
  )
  assert.equal(run.mock.callCount(), 0)
})

test('refuses replays, ambiguous versions, unsafe paths and modified history', () => {
  for (const files of [
    [migration({ status: 'modified' })],
    [
      migration(),
      migration({ filename: filename.replace('workset', 'duplicate') }),
    ],
    [migration({ filename: filename.replace('workset', '../../other') })],
    [migration({ filename: 'supabase/migrations/20261229094500_other.sql' })],
  ]) {
    assert.throws(
      () => selectMigration(files, version, []),
      /one new migration/,
    )
  }

  assert.throws(
    () => selectMigration([migration()], version, [version]),
    /already applied/,
  )
})
