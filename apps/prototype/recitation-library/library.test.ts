import { expect, it } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { getRecordings, parseSelection } from './library'
import { samples } from './samples'
import { getBackupSchema } from './links'

it('selects the same 2:255 reference from search and the Al-Baqarah picker', () => {
  const search = parseSelection(chapters, '2:255')
  const picker = parseSelection(chapters, '255', 2)

  expect(search).toEqual([2, 255])
  expect(picker).toEqual(search)
})

it('accepts the final aayah of Al-Baqarah and rejects the next number', () => {
  const last = parseSelection(chapters, '2:286')
  const outside = parseSelection(chapters, '287', 2)

  expect(last).toEqual([2, 286])
  expect(outside).toBeUndefined()
})

it('finds the recordings covering each aayah from 2:254 through 2:258', () => {
  const sources = [254, 255, 256, 257, 258].map((aayah) =>
    getRecordings(samples, 2, aayah).map(({ recording }) => recording.source),
  )

  const a = 'Sample A'
  const b = 'Sample B'
  const c = 'Sample C'

  expect(sources).toEqual([[a], [a, b, c], [a, b], [a, b], []])
})

it('returns one original with only its matching ranges for an aayah', () => {
  const opening = { surah: 2, first: 1, last: 5 }
  const passage = { surah: 2, first: 4, last: 6 }
  const recording = {
    source: 'A',
    passages: [
      opening,
      { surah: 1, first: 1, last: 5 },
      passage,
      { surah: 2, first: 8, last: 9 },
    ],
  }

  const results = getRecordings([recording], 2, 4)

  expect(results).toEqual([{ recording, matches: [opening, passage] }])
})

it('lists each recording once per surah with all its passages in that surah', () => {
  const first = { surah: 2, first: 253, last: 257 }
  const repeat = { surah: 2, first: 255, last: 255 }
  const other = { surah: 1, first: 1, last: 7 }
  const recording = { source: 'A', passages: [first, other, repeat] }

  const results = getRecordings(
    [recording, { source: 'B', passages: [other] }],
    2,
  )

  expect(results).toEqual([{ recording, matches: [first, repeat] }])
})

it('rejects a backup that would merge distinct bookmarks on the next edit', () => {
  const item = {
    id: crypto.randomUUID(),
    url: 'https://example.org/one',
    start: '',
    reciter: '',
    surah: 2,
    first: 255,
    last: 257,
  }

  const duplicate = { ...item, url: 'https://example.org/two' }

  const result = getBackupSchema(chapters).safeParse({
    version: 1,
    links: [item, duplicate],
  })

  expect(result.error?.issues[0]?.message).toBe('Duplicate link identifier.')
})
