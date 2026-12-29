import { buildSchedule } from './schedule'
import type { AayahRange, BookPage } from './enrolment'

const dayMilliseconds = 86_400_000
export const weekStart = Date.UTC(2026, 11, 21)
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const weekdayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  timeZone: 'UTC',
})

export const today = Date.UTC(2026, 11, 24)
export const week = Array.from(
  { length: 7 },
  (_, index) => weekStart + index * dayMilliseconds,
)
export const formatDate = (date: number) => dateFormat.format(date)
export const formatWeekday = (date: number) => weekdayFormat.format(date)

export const pageAayahRanges = {
  289: [67, 75],
  290: [76, 86],
  291: [87, 96],
  292: [97, 104],
} as const

export type RecitationPageNumber = keyof typeof pageAayahRanges

export function getSampleRange(
  page: RecitationPageNumber,
  recommended = false,
): AayahRange {
  const [first, last] = pageAayahRanges[page]

  return { first_aayah: [17, recommended ? 89 : first], last_aayah: [17, last] }
}

export function buildPage(
  page: RecitationPageNumber,
  start: number,
  reads: readonly number[] = [],
) {
  const schedule = buildSchedule(new Date(start).toISOString().slice(0, 10))

  return {
    page,
    schedule,
    reads,
    stageStart: start + 7 * dayMilliseconds,
  }
}

export type LedgerPage = ReturnType<typeof buildPage>

export const samplePages = [
  buildPage(289, Date.UTC(2026, 11, 19), week.slice(0, 3)),
  buildPage(290, Date.UTC(2026, 11, 20), week.slice(0, 2)),
  buildPage(291, weekStart, week.slice(0, 2)),
]

export const sampleMarkedPage: BookPage = {
  ...getSampleRange(291),
  edition: 'qul-1405h',
  page: 291,
  start_date: '2026-12-21',
  completions: [
    {
      scheduled_date: '2026-12-22',
      completed_date: '2026-12-22',
      mistakes: 3,
      marks: [
        { ref: '17:87:2', kind: 'Mistake' },
        { ref: '17:90:2', kind: 'Peek' },
        { ref: '17:93:4', kind: 'Tashkeel' },
      ],
    },
  ],
}

export const marks = [
  { aayah: '17:90', events: 1 },
  { aayah: '17:91', events: 1 },
  { aayah: '17:92', events: 2 },
  { aayah: '17:93', events: 2 },
  { aayah: '17:94', events: 1 },
  { aayah: '17:95', events: 1 },
]
