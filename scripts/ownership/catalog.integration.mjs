import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { checkRepository } from './check.mjs'

const query = readFileSync(new URL('./catalog.sql', import.meta.url), 'utf8')

function readCatalog(setup) {
  const project = process.env.TEST_PROJECT
  assert.match(project, /^pt[a-f0-9]{8}$/)

  const input = `${setup} ${query} rollback;`
  const result = execFileSync(
    'docker',
    [
      'exec',
      '-i',
      `supabase_db_${project}`,
      'psql',
      '-XqAt',
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input, encoding: 'utf8', timeout: 30000 },
  )

  return JSON.parse(result)
}

test('discovers newly introduced private tables and excludes extension objects', () => {
  const catalog = readCatalog(`begin;
    create schema unseen;
    create table unseen.notes(id int);
    create extension if not exists hstore schema public;`)

  assert.ok(catalog.tables.includes('unseen.notes'))
  assert.ok(!catalog.routines.some((name) => name.startsWith('public.hstore(')))
})

test('reconciles the migrated catalogue and Edge release entries with the inventory', async () => {
  const files = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter((path) => existsSync(path))
  const catalog = readCatalog('begin read only;')

  await checkRepository(
    readFileSync('supabase/ownership.yaml', 'utf8'),
    catalog,
    files,
    readFileSync('supabase/config.toml', 'utf8'),
  )
})
