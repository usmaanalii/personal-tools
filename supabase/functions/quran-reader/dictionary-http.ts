import {
  LaneCollectionSchema,
  LanePageRequestSchema,
  LanePageResponseSchema,
  LaneRequestSchema,
  LaneResponseSchema,
  type LanePageResponse,
} from '../../../packages/api-contracts/src/quran-lane.ts'
import {
  MufradatCollectionSchema,
  MufradatCompleteResponseSchema,
  MufradatPageRequestSchema,
  MufradatRequestSchema,
  MufradatResponseSchema,
} from '../../../packages/api-contracts/src/quran-mufradat.ts'
import {
  InvalidLaneCursor,
  type createBundledLaneReader,
} from './bundled-lane.ts'
import {
  InvalidMufradatCursor,
  type createBundledMufradatReader,
} from './bundled-mufradat.ts'
import {
  dictionaryRoutes,
  laneCollectionPath,
  mufradatCollectionPath,
} from './routes.ts'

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

    if (route === 'v2/dictionary/entries' || route === laneCollectionPath) {
      const query = LanePageRequestSchema.safeParse(input)

      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)

      try {
        const page = await lane.page(query.data, getSignal())

        const body =
          route === laneCollectionPath
            ? LaneCollectionSchema.parse({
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
            : LanePageResponseSchema.parse(page)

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

    if (route === mufradatCollectionPath) {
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
