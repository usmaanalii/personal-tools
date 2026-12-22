import { expect, test } from 'vitest'
import {
  buildLibraryCatalogueRows,
  buildLibraryCatalogueSql,
  readFoundationWords,
} from '../../scripts/vocabulary/library-catalogue.ts'
import { importCorpus } from '../../scripts/quran-data/corpus.ts'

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

test('Foundation snapshot uses all word coordinates across chapter page boundaries', async () => {
  const first = {
    chapter: 1,
    verse: 1,
    position: 1,
    arabic: 'بِسْمِ',
    meaning: null,
    transliteration: null,
  }
  const second = { ...first, verse: 2 }

  const words = await readFoundationWords({
    readChapters: async () => ({
      chapters: [
        {
          id: 1,
          name: 'Al-Fatihah',
          arabic: 'الفاتحة',
          meaning: 'The Opening',
          verses: 2,
          place: 'Meccan',
        },
      ],
    }),
    readVersePage: async (chapter, page) => {
      if (chapter !== 1 || (page !== 1 && page !== 2))
        throw new Error('Unexpected chapter page')

      return {
        verses: [
          {
            number: page,
            arabic: 'بِسْمِ',
            translationHtml: 'In the name',
            words: [page === 1 ? first : second],
          },
        ],
        translationName: 'Al-Fatihah',
        nextPage: page === 1 ? 2 : null,
      }
    },
  })

  expect(words).toEqual([
    { chapter: 1, verse: 1, position: 1, arabic: 'بِسْمِ' },
    { chapter: 1, verse: 2, position: 1, arabic: 'بِسْمِ' },
  ])
})
