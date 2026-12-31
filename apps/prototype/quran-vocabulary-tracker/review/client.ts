import { z } from 'zod'
import { wordReferenceSchema } from '@prototype/src/features/mushaf/mushaf-source'
import type { Attempt } from './use-review-round'

const attempt = z
  .object({
    word: wordReferenceSchema,
    rating: z.enum(['remembered', 'missed', 'skipped']),
    recognised: z.literal(true).optional(),
    hinted: z.boolean(),
    due: z.iso.date().optional(),
  })
  .transform(({ recognised, ...answer }) => {
    const rating: Attempt<unknown>['rating'] = recognised
      ? 'recognised'
      : answer.rating

    return { ...answer, rating }
  })

const round = z
  .object({
    id: z.uuid(),
    words: z.array(wordReferenceSchema).nonempty(),
    mode: z.enum(['guided', 'mushaf']),
    multipleChoice: z.boolean().optional(),
    attempts: z.array(attempt),
    first: z.array(attempt).nullable(),
  })
  .transform(({ multipleChoice, ...saved }) => {
    const mode =
      multipleChoice && saved.mode === 'guided'
        ? ('choice' as const)
        : saved.mode

    return { ...saved, mode }
  })

const state = z.object({
  today: z.iso.date(),
  active: round.nullable(),
  items: z.array(
    z.object({
      word: wordReferenceSchema,
      due: z.iso.date().nullable(),
      difficult: z.boolean(),
    }),
  ),
  suggested: z.array(wordReferenceSchema),
})

export type ReviewClient = ReturnType<typeof createReviewClient>
export type ReviewStateResponse = z.input<typeof state>
export type RoundResponse = z.input<typeof round>
export type Round = z.infer<typeof round> & { readonly existing?: boolean }

export function createReviewClient(
  post: (name: string, body: unknown, signal?: AbortSignal) => Promise<unknown>,
) {
  return {
    async add(word: z.infer<typeof wordReferenceSchema>) {
      return z.literal(word).parse(await post('add_review_word', { word }))
    },
    async start(
      selection: readonly string[],
      mode: Round['mode'],
      retryOf: string | null = null,
    ) {
      const id = crypto.randomUUID()
      const result = round.parse(
        await post('start_review', {
          round_id: id,
          selection,
          practice_mode: mode,
          time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          retry_of: retryOf,
        }),
      )

      return { ...result, existing: result.id !== id }
    },
    async end(id: string) {
      return z.literal(id).parse(await post('end_review', { round_id: id }))
    },
    async rate(id: string, answer: z.infer<typeof attempt>) {
      return round.parse(await post('rate_review', { round_id: id, ...answer }))
    },
    async state(signal: AbortSignal) {
      return state.parse(await post('review_state', {}, signal))
    },
  }
}
