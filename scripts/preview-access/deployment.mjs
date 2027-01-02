import { githubRepository } from '../release-shared/github.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getChanges } from './sync.mjs'
import { remote, inWorkspace, readInventory, runQa } from './qa.mjs'

export async function deployMigration(
  { number, sha, version, apply },
  github,
  applied,
  run,
) {
  const files = await getChanges(github, number, sha)
  const filename = selectMigration(files, version, applied)
  const sql = await readPinned(
    github,
    sha,
    files.find((file) => file.filename === filename),
  )

  return inWorkspace(async (directory) => {
    for (const file of migrationFiles(files)) {
      if (file.filename === filename) continue

      const pinned = await readPinned(github, sha, file)
      const [, appliedVersion, name] = file.filename.match(migrationPath)
      const query = `select name, statements from supabase_migrations.schema_migrations where version = '${appliedVersion}'`
      const result = await run([
        'db',
        'query',
        '--read-only',
        query,
        remote,
        '--workdir',
        directory,
      ])
      const rows = Array.isArray(result) ? result : result?.rows

      if (
        !Array.isArray(rows) ||
        rows.length !== 1 ||
        rows[0]?.name !== name ||
        !matchesStatements(pinned.toString('utf8'), rows[0].statements)
      )
        throw new Error(`Cannot verify ${file.filename} against QA history`)
    }

    await mkdir(join(directory, 'supabase/migrations'), { recursive: true })
    await run(['migration', 'fetch', remote, '--yes'], directory)
    await writeFile(join(directory, filename), sql, { flag: 'wx' })

    const push = ['db', 'push', remote, '--include-all', '--skip-vault']
    const plan = await run([...push, '--dry-run'], directory)

    if (
      plan.dryRun !== true ||
      `--remote=${plan.target.project_ref}` !== remote ||
      plan.migrations.length !== 1 ||
      filename !== `supabase/migrations/${plan.migrations[0]}` ||
      plan.seeds.length ||
      plan.roles.length
    )
      throw new Error('Unexpected QA plan')

    if (apply === true) {
      await getChanges(github, number, sha)
      const result = await run([...push, '--yes'], directory)

      if (
        result.dryRun !== false ||
        result.migrations.length !== 1 ||
        result.migrations[0] !== plan.migrations[0]
      )
        throw new Error('QA apply did not confirm the approved migration')
    }

    return plan.migrations[0]
  })
}

function matchesStatements(sql, statements) {
  if (!Array.isArray(statements) || !statements.length) return false

  // Supabase stores statements without their separators. Preserve whitespace inside each statement.
  let remaining = sql.trimStart()

  for (const statement of statements) {
    if (
      typeof statement !== 'string' ||
      !statement.length ||
      !remaining.startsWith(statement)
    )
      return false

    remaining = remaining.slice(statement.length).trimStart()
    if (!remaining.startsWith(';')) return false

    remaining = remaining.slice(1).trimStart()
  }

  return remaining === ''
}

async function readPinned(github, sha, file) {
  const source = await github(`contents/${file.filename}?ref=${sha}`)

  if (
    source.type !== 'file' ||
    source.encoding !== 'base64' ||
    !source.content ||
    !file.sha ||
    source.sha !== file.sha
  )
    throw new Error('Pinned source does not match the reviewed migration')

  return Buffer.from(source.content, 'base64')
}

function migrationFiles(files) {
  return files.filter(({ filename, previous_filename }) =>
    [filename, previous_filename].some((path) =>
      path?.startsWith('supabase/migrations/'),
    ),
  )
}

const migrationPath = /^supabase\/migrations\/(\d{14})_(\w+)\.sql$/

export function selectMigration(files, version, applied) {
  const migrations = migrationFiles(files)
  const versions = migrations.map(
    (file) => file.filename.match(migrationPath)?.[1],
  )
  const pending = migrations.filter(
    (_, index) => !applied.includes(versions[index]),
  )

  if (applied.includes(version)) throw new Error('Migration already applied')

  if (
    migrations.some(
      (file) => file.status !== 'added' || file.previous_filename,
    ) ||
    versions.includes(undefined) ||
    new Set(versions).size !== versions.length ||
    pending.length !== 1 ||
    !/^\d{14}$/.test(version) ||
    !pending[0].filename.startsWith(`supabase/migrations/${version}_`)
  )
    throw new Error(
      'Expected exactly one new migration matching the approved version',
    )

  return pending[0].filename
}

if (import.meta.main) {
  const env = process.env
  const apply = env.QA_APPLY === 'true'

  if (
    apply &&
    (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_ACTOR !== 'usmaanalii' ||
      env.GITHUB_REPOSITORY !== 'usmaanalii/personal-tools' ||
      env.GITHUB_RUN_ATTEMPT !== '1')
  )
    throw new Error('Owner dispatch from main required')

  if (!env.GITHUB_TOKEN) throw new Error('Missing GitHub credentials')

  const github = githubRepository('usmaanalii/personal-tools', env.GITHUB_TOKEN)
  const selection = {
    number: Number(env.QA_PR),
    sha: env.QA_SHA,
    version: env.QA_VERSION,
    apply,
  }
  const { versions } = await readInventory()
  const filename = await deployMigration(selection, github, versions, runQa)

  if (apply && !(await readInventory()).versions.includes(selection.version))
    throw new Error('Missing migration after QA deployment')

  console.log(
    `${apply ? 'Applied' : 'Planned'} ${filename} for #${selection.number} at ${selection.sha}`,
  )
}
