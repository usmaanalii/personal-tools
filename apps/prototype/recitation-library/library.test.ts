import { readFile } from 'node:fs/promises'
import { readMemoDetails } from './memo-details'
import {
  buildOriginal,
  findOriginals,
  getMemoSchema,
  getMemoId,
  restoreMemo,
  saveMemo,
} from './memos'
import { expect, it, vi, onTestFinished } from 'vitest'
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

it('restores repeated passage starts and rejects a marker at the end or an invalid range', () => {
  const passage = { surah: 2, first: 260, last: 262, seconds: 310 }
  const backup = {
    version: 1,
    id: 'a'.repeat(64),
    date: '',
    place: '',
    reciter: '',
    passages: [passage, { ...passage, seconds: 400 }],
  }

  const schema = getMemoSchema(chapters, 401)

  expect(schema.parse(backup)).toEqual(backup)
  expect(getMemoSchema(chapters, 400).safeParse(backup).success).toBe(false)

  for (const change of [{ last: 287 }, { first: 263 }, { seconds: -1 }]) {
    const passages = [{ ...passage, ...change }]

    expect(schema.safeParse({ ...backup, passages }).success).toBe(false)
  }
})

it('relinks the exported ranges to identical audio under a new filename and rejects a different original', async () => {
  const original = new File(['abc'], 'first.m4a')
  const renamed = new File(['abc'], 'second.m4a')
  const other = new File(['xyz'], 'first.m4a')
  const backup = JSON.stringify({
    version: 1,
    id: await getMemoId(original),
    date: '2026-10-21',
    place: 'Example Hall',
    reciter: '',
    passages: [
      { surah: 2, first: 253, last: 257 },
      { surah: 2, first: 260, last: 262, seconds: 310 },
    ],
  })

  const memo = await restoreMemo(chapters, renamed, 360, backup)

  expect(memo.file).toBe(renamed)
  expect(getRecordings([memo], 2, 255)[0]?.recording).toBe(memo)
  expect(getRecordings([memo], 2, 259)).toEqual([])
  expect(getRecordings([memo], 2, 261)[0]?.matches).toMatchObject([
    { seconds: 310 },
  ])
  await expect(restoreMemo(chapters, other, 360, backup)).rejects.toThrow(
    /original/,
  )
})

it('reports insufficient space before writing the original when only the metadata fits', async () => {
  const file = new File([new Uint8Array(4096)], 'original.m4a')
  const memo = {
    version: 1 as const,
    id: await getMemoId(file),
    reciter: '',
    date: '',
    place: '',
    passages: [{ surah: 2, first: 255, last: 255 }],
  }

  vi.stubGlobal('navigator', {
    storage: { estimate: async () => ({ quota: 5000, usage: 2000 }) },
  })

  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  await expect(saveMemo(memo, file)).rejects.toMatchObject({
    name: 'QuotaExceededError',
  })
})

it('reads the embedded creation date and location from the synthetic M4A and leaves missing details blank', async () => {
  const bytes = await readFile('tests/prototypes/quran/tone.m4a')
  const audio = new File([bytes], 'tone.m4a')

  expect(await readMemoDetails(audio)).toEqual({
    date: '2026-04-14',
    place: '12.3456, 78.1234',
  })
  expect(await readMemoDetails(new File(['abc'], 'unknown.m4a'))).toEqual({
    date: '',
    place: '',
  })
})

it('finds an original by corrected date or place and excludes unrelated recordings', () => {
  const hall = { date: '2026-04-15', place: 'Example Hall' }
  const park = { date: '2026-04-16', place: 'Park' }
  const originals = [{ memo: hall }, { memo: park }]

  expect(findOriginals(originals, 'hall')).toEqual([{ memo: hall }])
  expect(findOriginals(originals, '2026-04-16')).toEqual([{ memo: park }])
  expect(findOriginals(originals, '')).toEqual([{ memo: park }, { memo: hall }])
})

it('keeps source times for undo and offers jumps only inside the kept interval', () => {
  const file = new File(['tone'], 'tone.m4a')
  const passages = [1, 2.5, 7, 9].map((seconds) => ({
    surah: 2,
    first: 255,
    last: 255,
    seconds,
  }))

  const memo = getMemoSchema(chapters, 10).parse({
    version: 1,
    id: 'a'.repeat(64),
    date: '',
    place: '',
    reciter: '',
    passages,
  })

  const edited = buildOriginal(memo, file, {
    start: 2.5,
    end: 9,
    reduceNoise: false,
    bytes: new ArrayBuffer(8),
  })

  expect(edited.markers.map(({ seconds }) => seconds)).toEqual([0, 4.5])
  expect(edited.memo.passages).toEqual(passages)
  expect(edited.file).toBe(file)
})
