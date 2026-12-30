import { z } from 'zod'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { categories } from './recognition'

export const colours = ['Green', 'Yellow', 'Red'] as const
export const grouping = z.enum(['Start event', 'Join previous'])

export const currentMark = z.object({
  ref: wordReferenceSchema,
  kind: z.enum(categories),
  grouping: grouping.optional(),
  history: z.enum(colours).optional(),
})

export type CurrentMark = z.infer<typeof currentMark>

export function sortMarks(marks: readonly CurrentMark[]) {
  return [...marks].sort((a, b) =>
    a.ref.localeCompare(b.ref, 'en', { numeric: true }),
  )
}

export function countMarks(marks: readonly CurrentMark[]) {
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
  return { mistakes: starts.length }
}

export function groupMarks(marks: readonly CurrentMark[]) {
  return groupBy(sortMarks(marks), (mark) =>
    mark.ref.slice(0, mark.ref.lastIndexOf(':')),
  )
}

export function mistakeLabel(count: number | null) {
  return count === null
    ? 'Mistakes not recorded'
    : `${count} ${count === 1 ? 'mistake' : 'mistakes'}`
}

export function groupBy<T, K>(items: readonly T[], key: (item: T) => K) {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const id = key(item)
    const row = groups.get(id)
    if (row) row.push(item)
    else groups.set(id, [item])
  }
  return groups
}
