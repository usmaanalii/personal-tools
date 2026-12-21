import {
  VerseWordFieldsQuerySchema,
  WordDetailsQuerySchema,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import { InvalidWordOccurrence } from './provider.ts'
import {
  createWordReader,
  InvalidWordContinuation,
} from './word-composition.ts'
import { VersesRequestSchema } from '../../../packages/api-contracts/src/quran-reading.ts'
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
  createDictionaryHandler,
  type DictionaryReaders,
  getDictionaryRoute,
} from './dictionary-http.ts'
import { createVerseReader } from './verse-composition.ts'
import { InvalidCoverageCursor, type createCoverageLookup } from './coverage.ts'
import { readerReadMethod, readerReadPaths } from './routes.ts'

type Config = DictionaryReaders & {
  clientId: string
  clientSecret: string
  environment: string
  origins: readonly string[]
  timeoutMs?: number
  readMorphology?: MorphologyReader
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
  const readWord = createWordReader({
    readWord: foundation.readWord,
    readMorphology: config.readMorphology,
    lane,
    mufradat,
    timeoutMs,
  })
  const handleDictionary = createDictionaryHandler({
    lane,
    mufradat,
    timeoutMs,
  })
  let windowStartMs = Date.now()
  let requestCount = 0

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin')
    const url = new URL(request.url)
    const pathRoute =
      /^\/(?:functions\/v1\/)?(?:quran|quran-reader)\/(.*)$/.exec(
        url.pathname,
      )?.[1] ?? ''
    const serverChapterRead =
      origin === null &&
      request.method === readerReadMethod &&
      pathRoute === 'v2/chapters'
    if (
      !serverChapterRead &&
      (origin === null || !config.origins.includes(origin))
    )
      return new Response(null, { status: 403 })

    const headers = {
      ...(origin !== null && {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'apikey, content-type',
        'Access-Control-Allow-Methods': `${readerReadMethod}, OPTIONS`,
      }),
      Vary: 'Origin',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }
    const error = (message: string, status: number) =>
      buildApiErrorResponse(message, { status, headers })
    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers })
    if (request.method !== readerReadMethod)
      return error('Method not allowed.', 405)
    const ownedContract = pathRoute.startsWith('v2/')
    const route = ownedContract ? pathRoute.slice(3) : pathRoute
    const chapter = url.searchParams.get('chapter') ?? ''
    const page = url.searchParams.get('page') ?? '1'
    const dictionary = getDictionaryRoute(pathRoute)
    const coverage = ownedContract && route === 'coverage/lookup'
    const search = ownedContract && route === 'search'
    const isWordDetailsRoute = ownedContract && route === 'word-details'
    const allowed: readonly string[] = search
      ? Object.keys(SearchQuerySchema.shape)
      : coverage
        ? ['mode', 'query', 'cursor']
        : isWordDetailsRoute
          ? Object.keys(WordDetailsQuerySchema.shape)
          : (dictionary?.queryKeys ??
            (route === 'chapters'
              ? []
              : ownedContract
                ? ['chapter', 'page', 'wordFields', 'include']
                : ['chapter', 'page']))
    if (
      !readerReadPaths.includes(pathRoute) ||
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
    const requestedWordFields = VerseWordFieldsQuerySchema.safeParse(
      url.searchParams.get('wordFields') ??
        url.searchParams.get('include') ??
        undefined,
    )
    if (
      route === 'verses' &&
      (!requestedWordFields.success ||
        (url.searchParams.has('wordFields') && url.searchParams.has('include')))
    )
      return error('Invalid verse include.', 400)
    const wordQuery = isWordDetailsRoute
      ? WordDetailsQuerySchema.safeParse(Object.fromEntries(url.searchParams))
      : undefined
    if (wordQuery && !wordQuery.success)
      return error('Invalid word request.', 400)
    if (!coverage && !dictionary && !foundation.isConfigured)
      return error('Quran content is not configured yet.', 503)
    if (Date.now() - windowStartMs >= 60_000) {
      windowStartMs = Date.now()
      requestCount = 0
    }
    // A bounded per-isolate budget, not a global or per-user rate limiter.
    if (++requestCount > 60)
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
    if (dictionary)
      return handleDictionary(
        dictionary.path,
        url.searchParams,
        request.signal,
        headers,
      )

    try {
      if (wordQuery?.success)
        return Response.json(await readWord(wordQuery.data, request.signal), {
          headers,
        })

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
        await readVersePage(
          chapterId,
          pageNumber,
          request.signal,
          requestedWordFields.data,
        ),
        { headers },
      )
    } catch (cause) {
      if (cause instanceof InvalidWordContinuation)
        return error('Invalid or expired word continuation.', 400)
      if (
        isWordDetailsRoute &&
        (cause instanceof InvalidWordOccurrence ||
          (cause instanceof QuranFoundationRequestError &&
            cause.status === 404))
      )
        return error('Word occurrence not found.', 404)
      return error(
        'Quran content is temporarily unavailable. Please try again.',
        providerStatus(cause),
      )
    }
  }
}
