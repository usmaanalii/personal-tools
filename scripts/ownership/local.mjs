import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { readLocalInventory } from './check.mjs'

const api = process.argv.includes('--api')
const project = 'pt' + randomBytes(4).toString('hex')
const cwd = resolve('.e2e', project)
const database = 'supabase_db_' + project
const env = { ...process.env, TEST_WORKDIR: cwd, TEST_PROJECT: project }

function cli(args) {
  const result = spawnSync('supabase', args, {
    cwd,
    timeout: 600000,
    encoding: 'utf8',
  })

  if (result.status !== 0)
    throw new Error(
      `supabase ${args[0]} failed for ${project} (${result.error?.code ?? result.status})`,
    )

  return result.stdout
}

async function installEntries() {
  const fixture = readFileSync(
    'supabase/tests/database/ownership/entries.inc',
    'utf8',
  )
  execFileSync(
    'docker',
    [
      'exec',
      '-i',
      database,
      'psql',
      '-XqAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
    ],
    {
      input: `begin; ${fixture} notify pgrst, 'reload schema'; commit;`,
      timeout: 30000,
    },
  )

  const { ANON_KEY } = JSON.parse(cli(['status', '-o', 'json']))
  const deadline = Date.now() + 90000

  while (Date.now() < deadline) {
    if (await fixtureReady(ANON_KEY)) return

    await delay(500)
  }

  throw new Error('PostgREST did not expose the protected fixture')
}

async function fixtureReady(key) {
  try {
    const response = await fetch(
      'http://127.0.0.1:54321/rest/v1/prototype_reading_lab__entries',
      {
        headers: { apikey: key },
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      },
    )

    return response.status === 401 && (await response.json()).code === '42501'
  } catch (error) {
    if (error.name === 'TimeoutError' || error.cause?.code === 'ECONNREFUSED')
      return false

    throw error
  }
}

if (
  execFileSync('supabase', ['--version'], { encoding: 'utf8' }).trim() !==
  '3.0.0'
)
  throw new Error('Install Supabase CLI 3.0.0')

await readLocalInventory([], readFileSync('supabase/config.toml', 'utf8'))

mkdirSync('.e2e', { recursive: true })
mkdirSync(cwd)
console.log(`Replaying local migrations in ${cwd}`)

try {
  for (const path of [
    'supabase/config.toml',
    'supabase/migrations',
    'supabase/functions',
    'packages/api-contracts/src',
  ]) {
    cpSync(path, resolve(cwd, path), {
      recursive: true,
      filter: (source) => !/(^|\/)(node_modules|\.env.*|\.temp)$/.test(source),
    })
  }

  cli(
    api
      ? [
          'start',
          '-x',
          'realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,logflare,vector,supavisor',
        ]
      : ['db', 'start'],
  )
  execFileSync(
    process.execPath,
    ['--test', 'scripts/ownership/catalog.integration.mjs'],
    { env, stdio: 'inherit', timeout: 90000 },
  )

  if (api) {
    await installEntries()
    execFileSync(
      'pnpm',
      [
        '--filter',
        'edge-functions',
        'exec',
        'vitest',
        'run',
        '--config',
        'tests/vitest.api.ts',
        '--reporter=verbose',
      ],
      {
        env,
        stdio: 'inherit',
        timeout: 480000,
      },
    )
  }
} finally {
  cli(['stop', '--no-backup'])
  rmSync(cwd, { recursive: true })
  console.log(`Removed local project ${project}`)
}
