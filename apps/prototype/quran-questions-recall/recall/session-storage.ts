import { z } from 'zod'
import { editionSchema } from '@prototype/src/features/mushaf/mushaf-source'
import { pageCount } from '@prototype/src/features/mushaf/mushaf-pages'

export const sessionLimit = 5
const ratingSchema = z.enum(['recalled', 'again', 'skipped'])
const queueSchema = z
  .array(
    z.object({
      id: z.uuid(),
      rating: ratingSchema.optional(),
      flagged: z.boolean().optional(),
    }),
  )
  .refine(
    (entries) => new Set(entries.map(({ id }) => id)).size === entries.length,
  )

const modeSchema = z.enum(['explanation', 'missing-word'])
export const recallMethods = modeSchema.options

const page = z.int().min(1).max(pageCount)
const sessionSchema = z
  .object({
    range: z
      .object({ from: page, to: page, edition: editionSchema })
      .refine(({ from, to }) => from <= to)
      .optional(),
    id: z.uuid().optional(),
    mode: modeSchema,
    retryFlagged: z.boolean().optional(),
    queue: queueSchema,
  })
  .refine(({ range, queue }) => range || queue.length <= sessionLimit)

export type PageRange = NonNullable<RecallSession['range']>

export type Rating = z.infer<typeof ratingSchema>
export type RecallMode = z.infer<typeof modeSchema>
export type RecallSession = Readonly<z.infer<typeof sessionSchema>>

export function readSession(storageKey: string): RecallSession | undefined {
  try {
    const stored = sessionStorage.getItem(storageKey)

    return stored ? sessionSchema.safeParse(JSON.parse(stored)).data : undefined
  } catch {
    return undefined
  }
}

export function writeSession(
  storageKey: string,
  next: RecallSession | undefined,
) {
  if (next) sessionStorage.setItem(storageKey, JSON.stringify(next))
  else sessionStorage.removeItem(storageKey)
}
