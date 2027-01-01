import { z } from 'zod'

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
  .max(sessionLimit)
  .refine(
    (entries) => new Set(entries.map(({ id }) => id)).size === entries.length,
  )

const modeSchema = z.enum(['explanation', 'missing-word'])
export const recallMethods = modeSchema.options

const sessionSchema = z.object({
  id: z.uuid().optional(),
  mode: modeSchema,
  retryFlagged: z.boolean().optional(),
  queue: queueSchema,
})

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
