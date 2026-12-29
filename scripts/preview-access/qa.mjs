import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

export const remote = '--remote=bponobzvbmaxxawybiac'
const execute = promisify(execFile)

export async function runQa(args, directory) {
  const workdir = directory ? ['--workdir', directory] : []
  const format = directory ? '--output-format' : '-o'
  const result = await execute(
    'supabase',
    [...args, ...workdir, format, 'json'],
    { timeout: 90000 },
  ).catch(() => {
    throw new Error(`QA ${args[0]} ${args[1]} failed`)
  })

  return JSON.parse(result.stdout)
}

export async function inWorkspace(action) {
  const directory = await mkdtemp(join(tmpdir(), 'preview-qa-'))

  try {
    return await action(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

export async function readInventory(run = runQa) {
  const query = `select array_agg(version order by version) as versions,
    exists(select from quran_vocabulary_private.library_catalogue)
    and exists(select from quran_vocabulary_private.library_occurrences) as catalogue
    from supabase_migrations.schema_migrations`
  const read = (args) =>
    inWorkspace((dir) => run([...args, remote, '--workdir', dir]))
  const [{ rows }, functions] = await Promise.all([
    read(['db', 'query', '--read-only', query]),
    read(['functions', 'list']),
  ])

  return {
    versions: rows[0].versions,
    catalogue: rows[0].catalogue,
    functions: functions
      .filter(({ status }) => status === 'ACTIVE')
      .map(({ slug }) => slug),
  }
}
