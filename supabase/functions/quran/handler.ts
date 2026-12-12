import { VersesRequestSchema } from '../../../packages/api-contracts/src/quran.ts'
import {
  LaneRequestSchema,
  LaneResponseSchema,
  LanePageRequestSchema,
  LanePageResponseSchema,
} from '../../../packages/api-contracts/src/quran-lane.ts'
import {
  MufradatRequestSchema,
  MufradatResponseSchema,
  MufradatCompleteResponseSchema,
} from '../../../packages/api-contracts/src/quran-mufradat.ts'
import {
  CoverageLookupRequestSchema,
  CoverageLookupResponseSchema,
} from '../../../packages/api-contracts/src/quran-coverage.ts'
import { SearchQuerySchema } from '../../../packages/api-contracts/src/quran-search.ts'
import { buildApiErrorResponse } from '../../../packages/api-contracts/src/error.ts'
import {
  createQuranFoundation,
  QuranFoundationRequestError,
} from './quran-foundation.ts'
import type { MorphologyReader } from './morphology.ts'
import {
  InvalidLaneCursor,
  type createBundledLaneReader,
} from './bundled-lane.ts'
import type { createBundledMufradatReader } from './bundled-mufradat.ts'
import { createVerseReader } from './verse-composition.ts'
import { InvalidCoverageCursor, type createCoverageLookup } from './coverage.ts'

type Config = {
  clientId: string
  clientSecret: string
  environment: string
  origins: readonly string[]
  timeoutMs?: number
  readMorphology?: MorphologyReader
  lane?: ReturnType<typeof createBundledLaneReader>
  mufradat?: ReturnType<typeof createBundledMufradatReader>
  lookupCoverage?: ReturnType<typeof createCoverageLookup>
}

function providerStatus(cause: unknown) {
  return cause instanceof QuranFoundationRequestError && cause.status === 429
    ? 429
    : 502
}

export function createQuranHandler(config: Config) {
  const { clientId, clientSecret, environment, lane, mufradat } = config
  const timeoutMs = config.timeoutMs ?? 8_000
  const foundation = createQuranFoundation({
    clientId,
    clientSecret,
    environment,
    timeoutMs,
  })
  const readVersePage = createVerseReader({
    readRequiredPage: foundation.readVersePage,
    readMorphology: config.readMorphology,
    lane,
    mufradat,
    timeoutMs,
  })
  let windowStart = Date.now()
  let requests = 0

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'apikey, content-type',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }
    const error = (message: string, status: number) =>
      buildApiErrorResponse(message, { status, headers })
    if (!config.origins.includes(origin))
      return new Response(null, { status: 403 })
    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers })
    if (request.method !== 'GET') return error('Method not allowed.', 405)
    const url = new URL(request.url)
    const pathRoute = url.pathname.split('/quran/')[1] ?? ''
    const ownedContract = pathRoute.startsWith('v2/')
    const route = ownedContract ? pathRoute.slice(3) : pathRoute
    const chapter = url.searchParams.get('chapter') ?? ''
    const page = url.searchParams.get('page') ?? '1'
    const completeMufradat = ownedContract && route === 'mufradat/entries'
    const mufradatRoute =
      ownedContract && (route === 'mufradat' || completeMufradat)
    const dictionaryPage = ownedContract && route === 'dictionary/entries'
    const dictionary =
      ownedContract &&
      (route === 'dictionary' || dictionaryPage || mufradatRoute)
    const coverage = ownedContract && route === 'coverage/lookup'
    const search = ownedContract && route === 'search'
    const allowed = search
      ? Object.keys(SearchQuerySchema.shape)
      : coverage
        ? ['mode', 'query', 'cursor']
        : dictionaryPage
          ? ['root', 'lemma', 'cursor']
          : dictionary
            ? ['root', 'lemma']
            : route === 'chapters'
              ? []
              : ['chapter', 'page']
    if (
      (!search &&
        !coverage &&
        !dictionary &&
        route !== 'chapters' &&
        route !== 'verses') ||
      [...url.searchParams.keys()].some(
        (key) =>
          !allowed.includes(key) || url.searchParams.getAll(key).length !== 1,
      )
    )
      return error('Invalid content request.', 400)
    if (
      route === 'verses' &&
      (!/^[1-9]\d{0,2}$/.test(chapter) ||
        !/^[1-9]\d?$/.test(page) ||
        !VersesRequestSchema.safeParse({
          chapter: Number(chapter),
          page: Number(page),
        }).success)
    )
      return error('Invalid chapter or page.', 400)
    if (!coverage && !dictionary && !foundation.isConfigured)
      return error('Quran content is not configured yet.', 503)
    if (Date.now() - windowStart >= 60_000) {
      windowStart = Date.now()
      requests = 0
    }
    // A bounded per-isolate budget, not a global or per-user rate limiter.
    if (++requests > 60)
      return buildApiErrorResponse(
        'Too many requests. Please try again shortly.',
        {
          status: 429,
          headers: { ...headers, 'Retry-After': '60' },
        },
      )
    if (search) {
      const input = SearchQuerySchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!input.success) return error('Invalid search request.', 400)
      try {
        return Response.json(await foundation.search(input.data), { headers })
      } catch (cause) {
        return error(
          'Quran search is temporarily unavailable. Please try again.',
          providerStatus(cause),
        )
      }
    }
    if (coverage) {
      const query = CoverageLookupRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Enter an Arabic word or root.', 400)
      if (!config.lookupCoverage)
        return error('Coverage lookup temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(timeoutMs),
        ])
        return Response.json(
          CoverageLookupResponseSchema.parse(
            await config.lookupCoverage(query.data, signal),
          ),
          { headers },
        )
      } catch (cause) {
        if (cause instanceof InvalidCoverageCursor)
          return error('Restart the lookup to see current results.', 400)
        return error('Coverage lookup temporarily unavailable.', 503)
      }
    }
    if (dictionaryPage) {
      const query = LanePageRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(timeoutMs),
        ])
        return Response.json(
          LanePageResponseSchema.parse(await lane.page(query.data, signal)),
          { headers },
        )
      } catch (cause) {
        if (cause instanceof InvalidLaneCursor)
          return error('Invalid or expired dictionary continuation.', 400)
        return error('Dictionary temporarily unavailable.', 503)
      }
    }
    if (mufradatRoute) {
      const query = MufradatRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Invalid Mufradat request.', 400)
      if (!mufradat) return error('Mufradat temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(timeoutMs),
        ])
        const content = completeMufradat
          ? MufradatCompleteResponseSchema.parse(
              await mufradat.all(query.data, signal),
            )
          : MufradatResponseSchema.parse(
              await mufradat.legacy(query.data, signal),
            )
        return Response.json(content, { headers })
      } catch {
        return error('Mufradat temporarily unavailable.', 503)
      }
    }
    if (dictionary) {
      const query = LaneRequestSchema.safeParse(
        Object.fromEntries(url.searchParams),
      )
      if (!query.success) return error('Invalid dictionary request.', 400)
      if (!lane) return error('Dictionary temporarily unavailable.', 503)
      try {
        const signal = AbortSignal.any([
          request.signal,
          AbortSignal.timeout(timeoutMs),
        ])
        const content = LaneResponseSchema.parse(
          await lane.legacy(query.data, signal),
        )
        return Response.json(content, { headers })
      } catch {
        return error('Dictionary temporarily unavailable.', 503)
      }
    }

    try {
      if (route === 'chapters') {
        const chapters = ownedContract
          ? await foundation.readChapters()
          : await foundation.readLegacyChapters()
        return Response.json(chapters, { headers })
      }

      const chapterId = Number(chapter)
      const pageNumber = Number(page)
      if (!ownedContract)
        return Response.json(
          await foundation.readLegacyVerses(chapterId, pageNumber),
          { headers },
        )

      return Response.json(
        await readVersePage(chapterId, pageNumber, request.signal),
        { headers },
      )
    } catch (cause) {
      return error(
        'Quran content is temporarily unavailable. Please try again.',
        providerStatus(cause),
      )
    }
  }
}
