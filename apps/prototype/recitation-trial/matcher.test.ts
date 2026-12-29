import { expect, it } from 'vitest'
import { createMatcher, windows, type HeardWord } from './matcher'

const opening = 'شمس بدر قمر'
const first = 'أَحْمَر أخضر أزرق'
const second = 'ليل فجر نهار'
const last = 'رمل صخر بحر'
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
