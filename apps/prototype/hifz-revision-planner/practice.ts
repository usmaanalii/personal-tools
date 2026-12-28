import { z } from 'zod'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { categories } from './recognition'
import type { BookPage } from './enrolment'
import { buildPageSchedule, getCalendarDate } from './schedule'

export const weights = { Green: 1.25, Yellow: 1.5, Red: 2 }
export const grouping = z.enum(['Start event', 'Join previous'])

export const currentMark = z.object({
  ref: wordReferenceSchema,
  kind: z.enum(categories),
  grouping: grouping.optional(),
  history: z
    .custom<keyof typeof weights>(
      (value) => typeof value === 'string' && Object.hasOwn(weights, value),
    )
    .optional(),
})

export type CurrentMark = z.infer<typeof currentMark>

export function sortMarks(marks: readonly CurrentMark[]) {
  return [...marks].sort((a, b) =>
    a.ref.localeCompare(b.ref, 'en', { numeric: true }),
  )
}

export function scoreMarks(marks: readonly CurrentMark[]) {
  const sorted = sortMarks(marks)
  const starts = sorted.flatMap(({ ref, grouping }, index) => {
    const [chapter, verse, word] = ref.split(':')
    const previous = sorted[index - 1]?.ref
    const prefix = `${chapter}:${verse}:`

    if (!previous?.startsWith(prefix)) return [index]
    if (previous === ref || grouping === 'Join previous') return []
    if (grouping === 'Start event') return [index]

    return previous === prefix + (Number(word) - 1) ? [] : [index]
  })
  const runs = starts.map((start, index) => {
    const words = sorted.slice(start, starts[index + 1])

    const strongest = words.reduce(
      (best, { history }) => {
        if (!history || weights[history] <= best.weight) return best

        return { colour: history, weight: weights[history] }
      },
      { colour: 'New', weight: 1 },
    )

    return { ...strongest, words }
  })

  return {
    events: runs,
    mistakes: runs.length,
    score: runs.reduce((total, run) => total + run.weight, 0),
    reason: runs
      .map(({ colour, weight }) => `${colour} ×${weight}`)
      .join(' + '),
  }
}

export function getPracticeResult(
  page: BookPage,
  read: BookPage['completions'][number],
) {
  const { score, reason } = read.marks?.length
    ? scoreMarks(read.marks)
    : { score: read.mistakes, reason: 'Manual count' }
  const count = read.repetitions ?? 0
  const due = score !== null && score >= 3
  const superseded =
    due &&
    count < 3 &&
    page.completions.some((other) => other.scheduled_date > read.scheduled_date)

  return { score, reason, count, due, superseded }
}

export function getPracticeDeadline(
  page: BookPage,
  read: BookPage['completions'][number],
) {
  const next = buildPageSchedule(page).find(
    (day) => day.activity === 'Recite' && day.date > read.scheduled_date,
  )
  const limit = getCalendarDate(read.completed_date, 2)

  if (!next || next.date > limit) return limit
  if (next.date <= read.completed_date) return read.completed_date

  return getCalendarDate(next.date, -1)
}
