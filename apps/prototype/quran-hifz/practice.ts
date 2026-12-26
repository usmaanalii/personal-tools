import { z } from 'zod'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { categories } from './recognition'
import type { BookPage } from './enrolment'
import { buildSchedule, getCalendarDate } from './schedule'

export const weights = { Green: 1.25, Yellow: 1.5, Red: 2 }

export const currentMark = z.object({
  ref: wordReferenceSchema,
  kind: z.enum(categories),
  history: z
    .custom<keyof typeof weights>(
      (value) => typeof value === 'string' && Object.hasOwn(weights, value),
    )
    .optional(),
})

export type CurrentMark = z.infer<typeof currentMark>

export function scoreMarks(marks: readonly CurrentMark[]) {
  const sorted = [...marks].sort((a, b) =>
    a.ref.localeCompare(b.ref, 'en', { numeric: true }),
  )
  const starts = sorted.flatMap(({ ref }, index) => {
    const [chapter, verse, word] = ref.split(':')
    const previous = sorted[index - 1]?.ref
    const adjacent = previous === `${chapter}:${verse}:${Number(word) - 1}`

    return previous === ref || adjacent ? [] : [index]
  })
  const runs = starts.map((start, index) => {
    const words = sorted.slice(start, starts[index + 1])

    return words.reduce(
      (best, { history }) => {
        if (!history || weights[history] <= best.weight) return best

        return { colour: history, weight: weights[history] }
      },
      { colour: 'New', weight: 1 },
    )
  })

  return {
    mistakes: runs.length,
    score: runs.reduce((total, run) => total + run.weight, 0),
    reason: runs
      .map(({ colour, weight }) => `${colour} ×${weight}`)
      .join(' + '),
  }
}

export function getPracticeDeadline(
  page: BookPage,
  read: BookPage['completions'][number],
) {
  const next = buildSchedule(page.start_date).find(
    (day) => day.activity === 'Recite' && day.date > read.scheduled_date,
  )
  const limit = getCalendarDate(read.completed_date, 2)

  if (!next || next.date > limit) return limit
  if (next.date <= read.completed_date) return read.completed_date

  return getCalendarDate(next.date, -1)
}
