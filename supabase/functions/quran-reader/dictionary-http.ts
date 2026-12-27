import {
  LaneCollectionSchema,
  LanePageRequestSchema,
} from '../../../packages/api-contracts/src/quran-lane.ts'
import {
  MufradatCollectionSchema,
  MufradatPageRequestSchema,
} from '../../../packages/api-contracts/src/quran-mufradat.ts'
import {
  buildLaneItems,
  getLanePageSummary,
  InvalidDictionaryCursor,
  type DictionaryPages,
} from './dictionary-pages.ts'
import { dictionaryRoutes, laneCollectionPath } from './routes.ts'

export function getDictionaryRoute(path: string) {
  return dictionaryRoutes.find((route) => route.path === path)
}

export function createDictionaryHandler({
  lane,
  mufradat,
  timeoutMs,
}: DictionaryPages & { timeoutMs: number }) {
  return async (
    route: (typeof dictionaryRoutes)[number]['path'],
    searchParams: URLSearchParams,
    requestSignal: AbortSignal,
    headers: HeadersInit,
    error: (
      message: string,
      status: number,
      headers?: HeadersInit,
      code?: string,
    ) => Response,
  ): Promise<Response> => {
    const input = Object.fromEntries(searchParams)
    const getSignal = () =>
      AbortSignal.any([requestSignal, AbortSignal.timeout(timeoutMs)])

    if (route === laneCollectionPath) {
      const query = LanePageRequestSchema.safeParse(input)

      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)

      try {
        const page = await lane.page(query.data, getSignal())

        const body = LaneCollectionSchema.parse({
          ...getLanePageSummary(page),
          items: buildLaneItems(page.entries, page.match),
          entryIds: page.entryIds,
          revision: page.revision,
          nextCursor: page.nextCursor,
        })

        return Response.json(body, { headers })
      } catch (cause) {
        if (cause instanceof InvalidDictionaryCursor)
          return error(
            'Invalid or expired dictionary continuation.',
            400,
            headers,
            'INVALID_CURSOR',
          )

        return error('Dictionary temporarily unavailable.', 503)
      }
    }

    const query = MufradatPageRequestSchema.safeParse(input)

    if (!query.success) return error('Invalid Mufradat request.', 400)
    if (!mufradat) return error('Mufradat temporarily unavailable.', 503)

    try {
      const { cursor, ...lookup } = query.data
      const { entries, total, nextCursor } = await mufradat.page(
        lookup,
        cursor,
        getSignal(),
      )

      return Response.json(
        MufradatCollectionSchema.parse({
          status:
            total === 0 ? 'missing' : total === 1 ? 'available' : 'ambiguous',
          items: entries,
          nextCursor,
        }),
        { headers },
      )
    } catch (cause) {
      if (cause instanceof InvalidDictionaryCursor)
        return error(
          'Invalid or expired dictionary continuation.',
          400,
          headers,
          'INVALID_CURSOR',
        )

      return Response.json(
        MufradatCollectionSchema.parse({
          status: 'temporarily_unavailable',
          items: [],
          nextCursor: null,
        }),
        { headers },
      )
    }
  }
}
