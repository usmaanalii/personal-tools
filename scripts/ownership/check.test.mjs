import assert from 'node:assert/strict'
import test from 'node:test'
import {
  checkOwnership,
  checkRepository,
  readLocalInventory,
} from './check.mjs'

const prototype = (resources = {}) => ({
  kind: 'active',
  purpose: 'Compare reading sessions',
  source: 'fixtures/reader',
  ...resources,
})

test('reports an unregistered private table by name', () => {
  const table = 'hidden.entries'

  assert.throws(
    () => checkOwnership({}, { tables: [table] }),
    /unregistered tables hidden.entries/,
  )
})

test('reports a missing declared view', () => {
  const owners = {
    reading_lab: prototype({ views: ['public.prototype_reading_lab__recent'] }),
  }

  assert.throws(
    () => checkOwnership(owners, {}),
    /missing views public.prototype_reading_lab__recent/,
  )
})

test('rejects an invalid owner ID even without resources', () => {
  assert.throws(
    () => checkOwnership({ 'reading-Lab': prototype() }, {}),
    /invalid owner reading-Lab/,
  )
})

test('rejects assigning a live table to a retired owner', () => {
  const tables = ['public.prototype_reading_lab__entries']
  const owners = { reading_lab: prototype({ kind: 'retired', tables }) }

  assert.throws(
    () => checkOwnership(owners, { tables }),
    /retired.*prototype_reading_lab__entries/,
  )
})

test('rejects a table named for another experiment', () => {
  const tables = ['public.prototype_other__entries']

  assert.throws(
    () => checkOwnership({ reading_lab: prototype({ tables }) }, { tables }),
    /reading_lab.*prototype_other__entries/,
  )
})

test('rejects SQL identifiers over 63 bytes before PostgreSQL truncates them', () => {
  const tables = [`public.prototype_reading_lab__${'a'.repeat(41)}`]

  assert.throws(
    () => checkOwnership({ reading_lab: prototype({ tables }) }, { tables }),
    /63 bytes.*prototype_reading_lab/,
  )
})

test('accepts a shared routine and its exact compatibility alias', () => {
  const routines = ['public.reader_search(text)', 'public.old_search(text)']
  const reader = {
    kind: 'shared',
    purpose: 'Chapter search',
    consumers: ['reader'],
    routines: [routines[0]],
    legacy: {
      routines: [routines[1]],
      reason: 'Old clients',
      transition: '#1',
      replacement: routines[0],
      removeWhen: 'Clients upgraded',
    },
  }

  assert.doesNotThrow(() => checkOwnership({ reader }, { routines }))
})

test('rejects an undocumented exception for a legacy table', () => {
  const tables = ['public.old_entries']
  const reader = prototype({ legacy: { tables } })

  assert.throws(
    () => checkOwnership({ reader }, { tables }),
    /reader.legacy.reason/,
  )
})

test('rejects an unknown owner classification with its resource', () => {
  const tables = ['public.prototype_reader__entries']
  const reader = prototype({ kind: 'unknown', tables })

  assert.throws(
    () => checkOwnership({ reader }, { tables }),
    /unknown.*reader.*prototype_reader__entries/,
  )
})

test('accepts overlapping prototype names with distinct SQL resources and a documented manual Edge release', () => {
  const tables = [
    'public.prototype_reading__entries',
    'public.prototype_reading_lab__entries',
  ]
  const edge = 'prototype-reading-lab-entries'
  const owners = {
    reading: prototype({ tables: [tables[0]] }),
    reading_lab: prototype({
      tables: [tables[1]],
      edge,
      release: 'manual',
      procedure: 'docs/ship.md',
    }),
    previous: prototype({ kind: 'retired' }),
  }

  assert.doesNotThrow(() =>
    checkOwnership(
      owners,
      { tables, edge: [edge] },
      { files: ['docs/ship.md'], targets: [] },
    ),
  )
})

test('rejects duplicate final slugs across overlapping owner IDs', () => {
  const edge = 'prototype-reading-lab-entries'
  const service = prototype({ edge, release: 'pages' })
  const release = { targets: [{ slug: edge }] }

  assert.throws(
    () =>
      checkOwnership(
        { reading: service, reading_lab: service },
        { edge: [edge] },
        release,
      ),
    /duplicate edge prototype-reading-lab-entries/,
  )
})

test('rejects a Pages function missing from the release selector', () => {
  const edge = 'prototype-reading-lab-entries'
  const reading = prototype({ edge, release: 'pages' })

  assert.throws(
    () => checkOwnership({ reading }, { edge: [edge] }, { targets: [] }),
    /missing release.*prototype-reading-lab-entries/,
  )
})

test('reports a new unconfigured Edge entry while ignoring support and test files', async () => {
  const files = [
    '_shared/index.ts',
    'tests/index.ts',
    'sample/tests/index.ts',
    'experiment/index.ts',
  ].map((path) => `supabase/functions/${path}`)

  await assert.rejects(
    checkRepository('version: 1\nowners: {}', {}, files, ''),
    /unregistered edge experiment/,
  )
})

test('rejects enabled configuration pointing to a missing entry', async () => {
  const config = '[functions.example]\nverify_jwt = true'

  await assert.rejects(
    checkRepository('version: 1\nowners: {}', {}, [], config),
    /missing entry.*example/,
  )
})

test('rejects registering a retired ID a second time', async () => {
  const source =
    'version: 1\nowners:\n  lab: {kind: retired}\n  lab: {kind: active}'

  await assert.rejects(checkRepository(source, {}, [], ''), /duplicat.*key/i)
})

test('rejects a misspelt resource kind before it can hide a missing declaration', () => {
  const reader = prototype({ tabels: ['public.prototype_reader__entries'] })

  assert.throws(() => checkOwnership({ reader }, {}), /reader.*tabels/)
})

test('rejects assigning a prototype-prefixed routine to a shared schema', () => {
  const routines = ['reader.prototype_other_search(text)']
  const reader = {
    kind: 'shared',
    purpose: 'Search',
    consumers: ['book'],
    routines,
  }

  assert.throws(
    () => checkOwnership({ reader }, { routines }),
    /expected owner reader.*prototype_other_search/,
  )
})

test('rejects a quoted project override before using a disposable stack', async () => {
  await assert.rejects(
    readLocalInventory([], '"project_id" = "existing"'),
    /directory-scoped/,
  )
})
