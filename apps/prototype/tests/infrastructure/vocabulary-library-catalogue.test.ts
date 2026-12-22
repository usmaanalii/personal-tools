import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import {
  buildLibraryCatalogueRows,
  buildLibraryCatalogueSql,
} from '../../scripts/vocabulary/library-catalogue.ts'
import { importCorpus } from '../../scripts/quran-data/corpus.ts'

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
    { encoding: 'utf8', env: { PATH: process.env.PATH } },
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
