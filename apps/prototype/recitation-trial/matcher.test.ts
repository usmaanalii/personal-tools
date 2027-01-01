import { expect, it } from 'vitest'
import { sampleRate } from './acoustic'
import { createMatcher, windows, type HeardWord } from './matcher'

const opening = 'شمس بدر قمر'
const first = 'أَحْمَر أخضر أزرق'
const second = 'ليل فجر نهار'
const last = 'رمل صخر بحر'

it('extends a restarted phrase through its held final word without splitting the passage', async () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} ${second} ${last}` },
  ])

  match.add(0, heard(`${first} ${second}`, 18))
  const samples = new Float32Array(42 * sampleRate)
  samples.fill(0.1, 30 * sampleRate, 39 * sampleRate)

  const passages = await match.refineEnds(samples, async (start, end) => [
    ...heard(second, 21 - start),
    ...heard(`${second} ${last}`, 26 - start).map((item) =>
      item.word === 'بحر' ? { ...item, end: end - start } : item,
    ),
  ])

  expect(passages).toMatchObject([
    { first: 1, last: 1, start: 18, end: 39, uncertainEnd: false },
  ])
})

const index = [
  { surah: 1, aayah: 1, text: opening },
  { surah: 2, aayah: 5, text: first },
  { surah: 2, aayah: 6, text: second },
  { surah: 3, aayah: 1, text: last },
  { surah: 3, aayah: 2, text: 'صوت صوت صوت' },
  { surah: 4, aayah: 1, text: 'فجر نهار شجر' },
  { surah: 5, aayah: 1, text: 'فجر نهار شجر' },
]

function heard(text: string, start: number): HeardWord[] {
  return text
    .split(' ')
    .map((word, i) => ({ word, start: start + i, end: start + i + 0.5 }))
}

it('joins exact runs across two missed aayahs within one window', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: first },
    { surah: 6, aayah: 2, text: opening },
    { surah: 6, aayah: 3, text: last },
    { surah: 6, aayah: 4, text: second },
  ])

  match.add(0, heard(first, 1))
  match.add(20, heard(second, 5))

  expect(match.results()).toMatchObject([
    { surah: 6, first: 1, last: 4, start: 1, end: 27.5 },
  ])
})

it('keeps one passage when a restart first repeats only earlier words of an unfinished aayah', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} ${second} ${last}` },
  ])

  match.add(0, [...heard(`${first} ${second}`, 1), ...heard(first, 8)])
  match.add(20, heard(last, 5))

  expect(match.results()).toMatchObject([
    { first: 1, last: 1, start: 1, end: 27.5, uncertainEnd: false },
  ])
})

it('ends a stretched final word at the pause before the next voice inside the window', async () => {
  const match = createMatcher(index)
  const samples = new Float32Array(40 * sampleRate)
  samples.fill(0.1, 16 * sampleRate, 20 * sampleRate)
  samples.fill(0.1, 22 * sampleRate, 26 * sampleRate)
  match.add(0, [
    ...heard('احمر اخضر', 14),
    { word: 'ازرق', start: 16, end: 24 },
  ])

  const passages = await match.refineEnds(samples, async () => [])

  expect(passages).toMatchObject([{ first: 5, last: 5, end: 20 }])
})

it('includes the held tail of a long word ending away from a window boundary', async () => {
  const match = createMatcher(index)
  const samples = new Float32Array(30 * sampleRate)
  samples.fill(0.1, 8 * sampleRate, 13 * sampleRate)
  match.add(0, [...heard('احمر اخضر', 6), { word: 'ازرق', start: 8, end: 12 }])

  const passages = await match.refineEnds(samples, async () => [])

  expect(passages).toMatchObject([{ first: 5, last: 5, end: 13 }])
})

it('flags a recovered two-word final aayah before a pause on the second listen', async () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} ${second}` },
    { surah: 6, aayah: 2, text: 'البحار الجبال' },
  ])

  match.add(0, heard(first, 19))
  const samples = new Float32Array(42 * sampleRate)

  const passages = await match.refineEnds(samples, async (start) => [
    ...heard('البحر الجبا', 25 - start),
    ...heard('صوت', 29 - start),
  ])

  expect(passages).toMatchObject([
    { surah: 6, first: 1, last: 2, end: 27.5, uncertainEnd: true },
  ])
})

it('keeps the original range when a second listen hears only two short common words', async () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} ${second}` },
    { surah: 6, aayah: 2, text: 'من في' },
  ])

  match.add(0, heard(first, 19))
  const samples = new Float32Array(42 * sampleRate)

  const passages = await match.refineEnds(samples, async (start) => [
    ...heard('من في', 25 - start),
    ...heard('صوت', 29 - start),
  ])

  expect(passages).toMatchObject([{ first: 1, last: 1, end: 21.5 }])
})

it('covers the final samples once the last 24 second window runs short', () => {
  expect(windows(45)).toEqual([
    [0, 24],
    [20, 44],
    [40, 45],
  ])
  expect(windows(24)).toEqual([[0, 24]])
  expect(windows(3)).toEqual([[0, 3]])
})

it('joins continued recitation across overlap and silence and retains later repeats and surah changes', () => {
  const match = createMatcher(index)
  match.add(0, heard('احمر اخضر ازرق', 20))
  match.add(20, [...heard(first, 0), ...heard(opening, 5)])
  match.add(40, [...heard(second, 6), ...heard(first, 10), ...heard(last, 14)])

  expect(match.results()).toEqual([
    {
      surah: 2,
      first: 5,
      last: 6,
      start: 20,
      end: 48.5,
      uncertainStart: false,
      uncertainEnd: false,
    },
    {
      surah: 2,
      first: 5,
      last: 5,
      start: 50,
      end: 52.5,
      uncertainStart: false,
      uncertainEnd: false,
    },
    {
      surah: 3,
      first: 1,
      last: 1,
      start: 54,
      end: 56.5,
      uncertainStart: false,
      uncertainEnd: false,
    },
  ])
})

it('extends an established passage to a distinctive pair after a missed word', () => {
  const match = createMatcher(index)

  match.add(0, heard(first, 1))
  match.add(20, heard('خطأ فجر نهار', 5))

  expect(match.results()).toMatchObject([
    { surah: 2, first: 5, last: 6, end: 27.5, uncertainEnd: false },
  ])
})

it('keeps the established end when a later pair consists of short common words', () => {
  const match = createMatcher([{ surah: 6, aayah: 1, text: `${first} في من` }])

  match.add(0, heard(`${first} خطأ في من`, 1))

  expect(match.results()).toMatchObject([{ end: 3.5 }])
})

it('flags a continued ending when the next two long words have an insertion and a substitution', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: first },
    { surah: 6, aayah: 2, text: 'النجوم سحاب' },
  ])

  match.add(0, heard(`${first} النجووم سحار`, 1))

  expect(match.results()).toMatchObject([
    { surah: 6, first: 1, last: 2, end: 5.5, uncertainEnd: true },
  ])
})

it('flags the next aayah when two distinctive words each lose their last letter', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: first },
    { surah: 6, aayah: 2, text: 'النجوم سحاب' },
  ])

  match.add(0, heard(`${first} النجو سحا`, 1))

  expect(match.results()).toMatchObject([
    { surah: 6, first: 1, last: 2, end: 5.5, uncertainEnd: true },
  ])
})

it('flags the last aayah when only the final word is missing a letter', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} سحاب النجوم` },
  ])

  match.add(0, heard(`${first} خطأ سحاب النجم`, 1))

  expect(match.results()).toMatchObject([{ end: 6.5, uncertainEnd: true }])
})

it('places the uncertain end in the pause after a fragmented last word', () => {
  const match = createMatcher([{ surah: 6, aayah: 1, text: `${first} السحاب` }])

  match.add(0, [...heard(first, 1), ...heard('ا ارح', 4), ...heard('صوت', 7)])

  expect(match.results()).toMatchObject([
    { first: 1, last: 1, end: 6.25, uncertainEnd: true },
  ])
})

it('keeps the original cue when the estimate would move it over four seconds', () => {
  const match = createMatcher([{ surah: 6, aayah: 1, text: `${first} السحاب` }])

  match.add(0, [
    ...heard(first, 1),
    ...heard('ا', 4),
    { word: 'ارح', start: 5, end: 10 },
    ...heard('صوت', 12),
  ])

  expect(match.results()).toMatchObject([{ end: 3.5 }])
})

it('keeps the original end when a pair arrives more than a window later', () => {
  const match = createMatcher(index)

  match.add(0, heard(first, 1))
  match.add(20, heard('فجر نهار', 7.6))

  expect(match.results()).toMatchObject([{ last: 5, end: 3.5 }])
})

it('keeps a new surah when its opening word could also extend the previous passage', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} شروق سحاب` },
    { surah: 7, aayah: 1, text: 'سحاب مطر رعد' },
  ])

  match.add(0, heard(`${first} خطأ شروق سحاب مطر رعد`, 1))

  expect(match.results()).toMatchObject([
    { surah: 6, end: 3.5 },
    { surah: 7, start: 6, end: 8.5 },
  ])
})

it('marks both partial edges and ignores evidence confined to overlapping audio', () => {
  const match = createMatcher(index)
  match.add(0, heard('أخضر أزرق ليل فجر', 5))
  match.add(20, heard(last, 0))

  expect(match.results()).toEqual([
    {
      surah: 2,
      first: 5,
      last: 6,
      start: 5,
      end: 8.5,
      uncertainStart: true,
      uncertainEnd: true,
    },
  ])
})

it.each([opening, 'صوت صوت صوت', 'فجر نهار شجر', 'رمل صخر', ''])(
  'abstains for unsupported evidence "%s"',
  (text) => {
    const match = createMatcher(index)
    match.add(0, heard(text, 1))

    expect(match.results()).toEqual([])
  },
)

it('uses a phrase straddling a window boundary once when it advances into new audio', () => {
  const match = createMatcher(index)
  match.add(0, heard('أحمر أخضر', 22))
  match.add(20, heard(first, 2))

  expect(match.results()).toMatchObject([
    { surah: 2, first: 5, last: 5, start: 22, end: 24.5 },
  ])
})

it('ignores a reversed opening pair from overlapping audio windows', () => {
  const match = createMatcher(index)

  match.add(0, heard('احمر', 23))
  match.add(20, heard(`اخضر ${second}`, 1))

  expect(match.results()).toMatchObject([
    { first: 6, last: 6, start: 22, uncertainStart: false },
  ])
})

it('includes a four-word opening aayah when its first half leads into an exact reading', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} شروق` },
    { surah: 6, aayah: 2, text: second },
  ])

  match.add(0, heard(`احمر اخضر ${second}`, 1))

  expect(match.results()).toMatchObject([
    { first: 1, last: 2, start: 1, uncertainStart: true },
  ])
})

it('recovers a short opening aayah from a distinctive pair before a confirmed run, including across windows', () => {
  const match = createMatcher(index)

  match.add(0, heard('احمر اخضر', 21))
  match.add(20, heard(second, 6))
  match.add(40, heard(`احمر اخضر ${second}`, 6))

  expect(match.results()).toMatchObject([
    { first: 5, last: 6, start: 21, uncertainStart: true },
    { first: 5, last: 6, start: 46, uncertainStart: true },
  ])
})

it('joins a restarted unfinished aayah and retains a subsequent full repeat', () => {
  const match = createMatcher(index)

  match.add(0, heard(`${first} ليل فجر`, 1))
  match.add(0, heard(second, 8))
  match.add(0, heard(second, 14))

  expect(match.results()).toMatchObject([
    { first: 5, last: 6, start: 1, end: 10.5 },
    { first: 6, last: 6, start: 14, end: 16.5 },
  ])
})

it('separates adjacent aayahs after a multi-aayah Al-Fatihah reading', () => {
  const match = createMatcher([
    { surah: 1, aayah: 1, text: opening },
    { surah: 1, aayah: 2, text: last },
    { surah: 2, aayah: 5, text: first },
    { surah: 2, aayah: 6, text: second },
  ])

  match.add(0, heard(first, 1))
  match.add(20, heard(`${opening} ${last}`, 5))
  match.add(40, heard(second, 6))

  expect(match.results()).toMatchObject([
    { first: 5, last: 5, end: 3.5 },
    { first: 6, last: 6, start: 46 },
  ])
})

it('ignores a misleading suffix of a shared Al-Fatihah phrase', () => {
  const match = createMatcher([
    { surah: 1, aayah: 2, text: opening },
    { surah: 6, aayah: 1, text: opening },
    { surah: 7, aayah: 1, text: 'بدر قمر نجوم' },
  ])

  match.add(0, heard(`${opening} نجوم`, 1))

  expect(match.results()).toEqual([])
})

it('keeps one passage when a partial aayah restarts mid-phrase and continues', () => {
  const match = createMatcher([
    { surah: 6, aayah: 1, text: `${first} ${second} ${last}` },
  ])

  match.add(0, heard(`${first} ${second}`, 15))
  match.add(20, heard(`${second} ${last}`, 5))

  expect(match.results()).toMatchObject([
    { surah: 6, first: 1, last: 1, start: 15, end: 30.5 },
  ])
})
