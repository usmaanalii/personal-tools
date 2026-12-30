/// <reference lib="es2024.promise" />
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  LaneEntrySchema,
  WordGrammarSchema,
  type LaneEntry,
} from '@scratch-pages/api-contracts/quran'

export function buildDictionaryWord() {
  const segments = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']?.words['1:1:1']?.segments

  return buildWord({
    grammar: WordGrammarSchema.parse({ status: 'available', segments }),
  })
}

export function buildLaneEntry(
  id = 'n20831',
  overrides: Partial<LaneEntry> = {},
) {
  return LaneEntrySchema.parse({
    id,
    headword: id === 'n20831' ? 'اِسْمٌ' : 'اسم آخر',
    root: 'سمو',
    file: 'us0.xml',
    sourceUrl:
      'https://github.com/alpheios-project/lan/blob/7dd04e1182c13a4b0883978867d2a3b04616542a/db/lexica/ara/lan/us0.xml',
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [{ text: 'اِسْمٌ', lang: 'ar', emphasis: false }],
      },
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: 'The name of a thing. (S, M, Msb, K.)',
            lang: null,
            emphasis: true,
          },
        ],
      },
      { kind: 'sense', label: '2', runs: [] },
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: '<img src=x onerror=alert(1)> More senses.',
            lang: null,
            emphasis: false,
          },
        ],
      },
    ],
    ...overrides,
  })
}
