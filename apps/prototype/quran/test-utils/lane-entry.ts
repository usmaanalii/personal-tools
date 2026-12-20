/// <reference lib="es2024.promise" />
import {
  LaneEntrySchema,
  type LaneEntry,
} from '@scratch-pages/api-contracts/quran'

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
