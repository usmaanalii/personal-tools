import { expect, it } from 'vitest'
import { buildBookPage } from './test-utils/book-page'
import {
  classifyTime,
  comparablePages,
  intervalsFor,
  samplesFor,
} from './reading-insights'
import type { Reading } from './enrolment'

function reading(day: number, mistakes: number | null, hour = 6): Reading {
  const date = `2026-12-${day}`
  return {
    scheduled_date: date,
    completed_date: date,
    mistakes,
    recited_at: `${date}T${String(hour).padStart(2, '0')}:00:00Z`,
    recited_timezone: 'UTC',
    full_page: true,
  }
}
it('uses the recital zone, not the image or save time, including overnight', () => {
  expect(
    classifyTime({ ...reading(20, 2, 2), recited_timezone: 'Asia/Karachi' }),
  ).toBe('Morning')
  expect(classifyTime({ ...reading(20, 2, 22) })).toBe('Night')
  expect(
    classifyTime({
      ...reading(20, 2),
      recited_at: null,
      image_added_at: '2026-12-20T08:00:00Z',
    }),
  ).toBeUndefined()
})
it('keeps zero and approximate times but excludes missing counts, partial pages and unreported times', () => {
  const page = buildBookPage({
    completions: [
      reading(15, null),
      { ...reading(16, 1), full_page: false },
      { ...reading(17, 2), recited_at: null },
      { ...reading(18, 0), recited_at: null, recited_period: 'Afternoon' },
    ],
  })
  expect(samplesFor([page], '2026-12-14')).toMatchObject([
    { period: 'Afternoon', mistakes: 0 },
  ])
})
it('pairs only the same page, gap and practice, counting dated repeats on the correct side of a reading', () => {
  const page = buildBookPage()
  const practice = {
    recited_date: '2026-12-18',
    from_aayah: page.first_aayah,
    to_aayah: page.last_aayah,
    recorded_at: '2026-12-18T12:30:00Z',
  }
  const records = [
    reading(16, 3),
    { ...reading(18, 1), repeats: [practice] },
    reading(20, 4, 18),
    reading(23, 2, 18),
  ]
  page.completions = records
  expect(intervalsFor(page)[2]?.practice).toMatchObject([{ kind: 'Repeated' }])
  expect(
    comparablePages(samplesFor([page], '2026-12-15'), 'Morning', 'Evening'),
  ).toHaveLength(0)
  page.completions = [...records, reading(25, 0, 18)]
  expect(
    comparablePages(samplesFor([page], '2026-12-15'), 'Morning', 'Evening'),
  ).toMatchObject([{ left: 1, right: 0 }])
})
