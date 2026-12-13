import { buildApiErrorResponse } from '../../../packages/api-contracts/src/error.ts'
import {
  LanePageRequestSchema,
  LanePageResponseSchema,
  LaneRequestSchema,
  LaneResponseSchema,
} from '../../../packages/api-contracts/src/quran-lane.ts'
import {
  MufradatCompleteResponseSchema,
  MufradatRequestSchema,
  MufradatResponseSchema,
} from '../../../packages/api-contracts/src/quran-mufradat.ts'
import {
  InvalidLaneCursor,
  type createBundledLaneReader,
} from './bundled-lane.ts'
import type { createBundledMufradatReader } from './bundled-mufradat.ts'

const lookupKeys = ['root', 'lemma'] as const
const dictionaryRoutes = [
  { path: 'v2/dictionary', queryKeys: lookupKeys },
  { path: 'v2/dictionary/entries', queryKeys: [...lookupKeys, 'cursor'] },
  { path: 'v2/mufradat', queryKeys: lookupKeys },
  { path: 'v2/mufradat/entries', queryKeys: lookupKeys },
] as const

export function getDictionaryRoute(path: string) {
  return dictionaryRoutes.find((route) => route.path === path)
}

export type DictionaryReaders = {
  lane?: ReturnType<typeof createBundledLaneReader>
  mufradat?: ReturnType<typeof createBundledMufradatReader>
}

export function createDictionaryHandler({
  lane,
  mufradat,
  timeoutMs,
}: DictionaryReaders & { timeoutMs: number }) {
  return async (
    route: (typeof dictionaryRoutes)[number]['path'],
    searchParams: URLSearchParams,
    requestSignal: AbortSignal,
    headers: HeadersInit,
  ): Promise<Response> => {
    const input = Object.fromEntries(searchParams)
    const error = (message: string, status: number) =>
      buildApiErrorResponse(message, { status, headers })
    const getSignal = () =>
      AbortSignal.any([requestSignal, AbortSignal.timeout(timeoutMs)])

    if (route === 'v2/dictionary/entries') {
      const query = LanePageRequestSchema.safeParse(input)

      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)

      try {
        const page = await lane.page(query.data, getSignal())

        return Response.json(LanePageResponseSchema.parse(page), { headers })
      } catch (cause) {
        if (cause instanceof InvalidLaneCursor)
          return error('Invalid or expired dictionary continuation.', 400)

        return error('Dictionary temporarily unavailable.', 503)
      }
    }

    if (route === 'v2/dictionary') {
      const query = LaneRequestSchema.safeParse(input)

      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)

      try {
        const result = await lane.legacy(query.data, getSignal())

        return Response.json(LaneResponseSchema.parse(result), { headers })
      } catch {
        return error('Dictionary temporarily unavailable.', 503)
      }
    }

    const query = MufradatRequestSchema.safeParse(input)

    if (!query.success) return error('Invalid Mufradat request.', 400)
    if (!mufradat) return error('Mufradat temporarily unavailable.', 503)

    try {
      const signal = getSignal()
      const result =
        route === 'v2/mufradat/entries'
          ? MufradatCompleteResponseSchema.parse(
              await mufradat.all(query.data, signal),
            )
          : MufradatResponseSchema.parse(
              await mufradat.legacy(query.data, signal),
            )

      return Response.json(result, { headers })
    } catch {
      return error('Mufradat temporarily unavailable.', 503)
    }
  }
}
