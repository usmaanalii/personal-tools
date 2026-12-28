import type { BookPage } from './enrolment'

export function getToday() {
  return new Date().toLocaleDateString('sv-SE')
}

export function getCalendarDate(startDate: string, offset: number) {
  const start = new Date(startDate)
  const date = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate() + offset,
  )

  return new Date(date).toISOString().slice(0, 10)
}

const intervals = [
  'NYNYNYN',
  'NYNNYNN',
  'NYNNNYN',
  'NNNYNNN',
  'NNYNNNN',
  'NNYNNNN',
  'NNNYNNNN',
  'NNNNYNNNN',
  'NNNNNYNNNN',
]

export const stages = intervals.map((sequence, index) => ({
  name: `1–${index + 1}`,
  sequence,
}))

const plan = [
  ...Array.from({ length: 7 }, (_, index) => ({
    activity: index === 0 ? 'Memorisation' : 'Recite',
    stage: '',
    begins: false,
  })),
  ...stages.flatMap(({ name, sequence }) =>
    Array.from(sequence, (mark, day) => ({
      activity: mark === 'Y' ? 'Recite' : 'Rest',
      stage: name,
      begins: day === 0,
    })),
  ),
]

const finalReading = plan.map((day) => day.activity).lastIndexOf('Recite')
const cycleDays = 10
const repeat = plan.slice(-cycleDays)

function getDayOffset(start: string, date: string) {
  return (Date.parse(date) - Date.parse(start)) / 86_400_000
}

export function getNextCycle(start: string, completed: string) {
  const days = getDayOffset(start, completed)
  const cycle = Math.max(0, Math.floor(days / cycleDays) + 1)

  return getCalendarDate(start, cycle * cycleDays)
}

function getQualifyingReading(page: BookPage) {
  const scheduled = getCalendarDate(page.start_date, finalReading)

  if (!page.cycleStart)
    return page.completions.find((item) => item.scheduled_date === scheduled)

  return page.completions
    .filter((item) => {
      const offset = getDayOffset(scheduled, item.scheduled_date)

      return offset >= 0 && offset % cycleDays === 0
    })
    .reduce<BookPage['completions'][number] | undefined>((first, item) => {
      if (!first || item.completed_date < first.completed_date) return item
      if (item.completed_date > first.completed_date) return first

      return item.scheduled_date < first.scheduled_date ? item : first
    }, undefined)
}

export function getPlannedGraduation(page: BookPage) {
  const read = getQualifyingReading(page)

  if (!read) return undefined

  const date = page.cycleStart
    ? getNextCycle(page.cycleStart, read.completed_date)
    : read.completed_date

  return { read, date }
}

export function getGraduation(page: BookPage, today = getToday()) {
  const graduation = getPlannedGraduation(page)

  return graduation && graduation.date <= today ? graduation : undefined
}

export function buildPageSchedule(page: BookPage) {
  if (!page.cycleStart) return buildSchedule(page.start_date)

  const graduation = getPlannedGraduation(page)
  const length = graduation
    ? getDayOffset(page.start_date, graduation.date)
    : Math.max(
        plan.length,
        getDayOffset(page.start_date, getToday()) + cycleDays + 1,
      )

  return buildSchedule(page.start_date, length)
}

export function buildSchedule(startDate: string, length = plan.length) {
  return Array.from({ length }, (_, index) => {
    const day = plan[index] ?? repeat[(index - plan.length) % cycleDays]

    if (!day) throw new Error('Missing revision day')

    return { ...day, date: getCalendarDate(startDate, index) }
  })
}
