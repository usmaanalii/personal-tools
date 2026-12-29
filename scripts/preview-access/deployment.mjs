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
  const source = await github(`contents/${filename}?ref=${sha}`)

  if (
    source.type !== 'file' ||
    source.encoding !== 'base64' ||
    !source.content ||
    source.sha !== files.find((file) => file.filename === filename).sha
  )
    throw new Error('Pinned source does not match the reviewed migration')

  return inWorkspace(async (directory) => {
    await mkdir(join(directory, 'supabase/migrations'), { recursive: true })
    await run(['migration', 'fetch', remote, '--yes'], directory)
    await writeFile(
      join(directory, filename),
      Buffer.from(source.content, 'base64'),
      { flag: 'wx' },
    )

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

export function selectMigration(files, version, applied) {
  const migrations = files.filter(({ filename, previous_filename }) =>
    [filename, previous_filename].some((path) =>
      path?.startsWith('supabase/migrations/'),
    ),
  )
  const [file] = migrations

  if (
    migrations.length !== 1 ||
    file.status !== 'added' ||
    !/^\d{14}$/.test(version) ||
    !/^supabase\/migrations\/\d{14}_\w+\.sql$/.test(file.filename) ||
    !file.filename.startsWith(`supabase/migrations/${version}_`)
  )
    throw new Error(
      'Expected exactly one new migration matching the approved version',
    )

  if (applied.includes(version)) throw new Error('Migration already applied')

  return file.filename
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
