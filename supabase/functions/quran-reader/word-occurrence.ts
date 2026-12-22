import type { z } from 'zod'
import {
  type WordOccurrenceQuerySchema,
  WordOccurrenceResponseSchema,
  type WordReference,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import {
  type createWordReader,
  InvalidWordContinuation,
} from './word-composition.ts'

export async function readWordOccurrence(
  reference: WordReference,
  {
    laneCursor,
    mufradatCursor,
    ...query
  }: z.infer<typeof WordOccurrenceQuerySchema>,
  readWord: ReturnType<typeof createWordReader>,
  signal: AbortSignal,
) {
  function cursorCodec(source: 'lane' | 'mufradat', lookup = 0) {
    async function encode(cursor: string) {
      const { chapter, verse, position } = reference
      const bytes = new TextEncoder().encode(
        JSON.stringify([chapter, verse, position, source, lookup, cursor]),
      )
      const binding = new Uint8Array(
        await crypto.subtle.digest('SHA-256', bytes),
      )

      return `${cursor}.${Array.from(binding, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
    }

    return {
      encode,
      async decode(cursor?: string) {
        if (!cursor) return undefined

        const sourceCursor = cursor.slice(0, cursor.lastIndexOf('.'))
        if (cursor !== (await encode(sourceCursor)))
          throw new InvalidWordContinuation()

        return sourceCursor
      },
    }
  }

  const laneCodec = cursorCodec('lane', query.laneLookup)
  const mufradatCodec = cursorCodec('mufradat', query.mufradatLookup)
  const [laneContinuation, mufradatContinuation] = await Promise.all([
    laneCodec.decode(laneCursor),
    mufradatCodec.decode(mufradatCursor),
  ])
  const { lane, mufradat, ...details } = await readWord(
    {
      ...reference,
      ...query,
      laneCursor: laneContinuation,
      mufradatCursor: mufradatContinuation,
    },
    signal,
  )

  const [laneNext, mufradatNext] = await Promise.all([
    lane && 'nextCursor' in lane && lane.nextCursor
      ? laneCodec.encode(lane.nextCursor)
      : null,
    mufradat && 'nextCursor' in mufradat && mufradat.nextCursor
      ? mufradatCodec.encode(mufradat.nextCursor)
      : null,
  ])

  return WordOccurrenceResponseSchema.parse({
    ...details,
    lane:
      lane &&
      ('entries' in lane
        ? {
            ...lane,
            items: lane.entries.map(({ id, entry, match }) =>
              entry
                ? { ...entry, match }
                : {
                    id,
                    status: 'temporarily_unavailable',
                    match: match ?? lane.match,
                  },
            ),
            nextCursor: laneNext,
          }
        : lane),
    mufradat:
      mufradat &&
      ('entries' in mufradat
        ? {
            ...mufradat,
            items: mufradat.entries,
            nextCursor: mufradatNext,
          }
        : mufradat),
  })
}
