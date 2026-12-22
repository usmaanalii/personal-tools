import {
  LaneCollectionSchema,
  LanePageRequestSchema,
  type LanePageResponse,
} from '../../../packages/api-contracts/src/quran-lane.ts'
import {
  MufradatCollectionSchema,
  MufradatPageRequestSchema,
} from '../../../packages/api-contracts/src/quran-mufradat.ts'
import {
  InvalidLaneCursor,
  type createBundledLaneReader,
} from './bundled-lane.ts'
import {
  InvalidMufradatCursor,
  type createBundledMufradatReader,
} from './bundled-mufradat.ts'
import { dictionaryRoutes, laneCollectionPath } from './routes.ts'

export function getDictionaryRoute(path: string) {
  return dictionaryRoutes.find((route) => route.path === path)
}

export type DictionaryReaders = {
  lane?: ReturnType<typeof createBundledLaneReader>
  mufradat?: ReturnType<typeof createBundledMufradatReader>
}

function laneCollectionStatus({ entryIds, entries }: LanePageResponse) {
  if (entries.some(({ entry }) => !entry)) return 'temporarily_unavailable'
  if (entryIds.length === 0) return 'missing'
  if (entryIds.length === 1) return 'available'

  return 'ambiguous'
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
          status: laneCollectionStatus(page),
          items: page.entries.map(({ id, entry, match }) =>
            entry
              ? { ...entry, match }
              : {
                  id,
                  status: 'temporarily_unavailable',
                  match: match ?? page.match,
                },
          ),
          entryIds: page.entryIds,
          revision: page.revision,
          total: page.entryIds.length,
          nextCursor: page.nextCursor,
        })

        return Response.json(body, { headers })
      } catch (cause) {
        if (cause instanceof InvalidLaneCursor)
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
      if (cause instanceof InvalidMufradatCursor)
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
