import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import {
  buildLibraryCatalogueRows,
  buildLibraryCatalogueSql,
  buildQulLibraryAnnotations,
} from '../../scripts/vocabulary/library-catalogue.ts'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import {
  pinnedFoundationReference,
  readPinnedCorpus,
} from 'edge-functions/quran-reader/assets/source'
import { WordOccurrenceSchema } from 'edge-functions/quran-reader/morphology-data'
import { z } from 'zod'

test('both catalogues assign Particle to particle stems and exclude prefix-only matches', async () => {
  const [reference, corpus, qul] = await Promise.all([
    readFile(pinnedFoundationReference, 'utf8'),
    readPinnedCorpus(),
    buildQulLibraryAnnotations(),
  ])

  const { words } = z
    .object({ words: WordOccurrenceSchema.array() })
    .parse(JSON.parse(reference))

  const foundation = buildLibraryCatalogueRows(
    words,
    {},
    importCorpus(corpus.text),
  )

  for (const rows of [foundation, qul]) {
    const grammar = new Map(rows.map((row) => [row.occurrence, row.grammar]))

    expect.soft(grammar.get('1:2:1')).toEqual(['noun'])
    expect.soft(grammar.get('2:3:4')).toEqual(['noun', 'verb'])
    expect.soft(grammar.get('2:4:8')).toEqual(['particle'])
    expect.soft(grammar.get('2:2:3')).toEqual(['particle'])
    expect.soft(grammar.get('2:12:2')).toEqual(['noun', 'particle'])
  }
})

test('catalogue command requires a supplied word snapshot for publication', () => {
  const script = fileURLToPath(
    new URL('../../scripts/vocabulary/library-catalogue.ts', import.meta.url),
  )

  const result = spawnSync(
    process.execPath,
    [
      '--experimental-transform-types',
      script,
      '--fetch-foundation',
      'foundation.json',
    ],
    { encoding: 'utf8', env: { PATH: process.env['PATH'] } },
  )

  expect(result.status).toBe(1)
  expect(result.stderr).toContain('Supply an approved word snapshot')
})

test('catalogue admits Corpus categories only for aligned Foundation words and preserves contextual meanings', () => {
  const corpus = importCorpus(
    [
      '(1:1:1:1)\tbisomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
      '(1:1:2:1)\tbisomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
    ].join('\n'),
  )
  const foundationWords = [
    { chapter: 1, verse: 1, position: 1, arabic: 'بِسْمِ' },
    { chapter: 1, verse: 1, position: 2, arabic: 'ٱللَّهِ' },
  ]
  const meanings = {
    '1:1:1': ' In the name ',
    '1:1:2': 'of Allah',
    '1:1:3': 'the Most Gracious',
  }

  const rows = buildLibraryCatalogueRows(foundationWords, meanings, corpus)

  expect(rows).toEqual([
    {
      occurrence: '1:1:1',
      meaning: 'In the name',
      annotations_available: true,
      roots: ['سمو'],
      grammar: ['noun'],
    },
    {
      occurrence: '1:1:2',
      meaning: 'of Allah',
      annotations_available: true,
      roots: [],
      grammar: [],
    },
    {
      occurrence: '1:1:3',
      meaning: 'the Most Gracious',
      annotations_available: false,
      roots: [],
      grammar: [],
    },
  ])
})

test('catalogue publication rejects a Foundation snapshot missing an entire aayah', () => {
  const corpus = importCorpus(
    [
      '(1:1:1:1)\tbisomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
      '(1:2:1:1)\tbisomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
    ].join('\n'),
  )
  const words = [{ chapter: 1, verse: 1, position: 1, arabic: 'بِسْمِ' }]

  expect(() =>
    buildLibraryCatalogueSql(words, { '1:1:1': 'In the name' }, corpus),
  ).toThrow('Foundation snapshot is missing aayah 1:2')
})

test('QUL catalogue has 77,432 distinct occurrences and omits roots and grammar for sampled alignment failures', async () => {
  const rows = await buildQulLibraryAnnotations()
  const byOccurrence = new Map(rows.map((row) => [row.occurrence, row]))

  expect(byOccurrence.size).toBe(77_432)
  expect(byOccurrence.get('2:2:4')).toEqual({
    occurrence: '2:2:4',
    roots: ['ريب'],
    grammar: ['noun'],
  })
  expect(byOccurrence.get('2:2:6')).toEqual({
    occurrence: '2:2:6',
    roots: [],
    grammar: [],
  })
  expect(byOccurrence.get('2:181:1')).toEqual({
    occurrence: '2:181:1',
    roots: [],
    grammar: [],
  })
})

test('the QUL catalogue command creates private annotation publication SQL', async ({
  onTestFinished,
}) => {
  const directory = await mkdtemp(join(tmpdir(), 'qul-catalogue-'))
  onTestFinished(() => rm(directory, { recursive: true, force: true }))
  const output = join(directory, 'qul.sql')
  const script = fileURLToPath(
    new URL('../../scripts/vocabulary/library-catalogue.ts', import.meta.url),
  )

  const result = spawnSync(
    process.execPath,
    ['--experimental-transform-types', script, '--qul', output],
    { encoding: 'utf8', env: { PATH: process.env['PATH'] } },
  )

  expect(result.status, result.stderr).toBe(0)
  expect((await stat(output)).mode & 0o777).toBe(0o600)
  expect(await readFile(output, 'utf8')).toContain(
    '{"occurrence":"2:2:4","roots":["ريب"],"grammar":["noun"]}',
  )
})
