import {
  VersePageQuerySchema,
  WordOccurrencePathSchema,
  WordOccurrenceQuerySchema,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import { InvalidWordOccurrence } from './provider.ts'
import { readerTimeoutMs } from './wait-for-source.ts'
import {
  createWordReader,
  InvalidWordContinuation,
} from './word-composition.ts'
import {
  ChapterCatalogueSchema,
  VersePagePathSchema,
} from '../../../packages/api-contracts/src/quran-reading.ts'
import {
  CoverageLookupRequestSchema,
  CoveragePageResponseSchema,
} from '../../../packages/api-contracts/src/quran-coverage.ts'
import { SearchPageQuerySchema } from '../../../packages/api-contracts/src/quran-search.ts'
import {
  buildApiErrorResponse,
  buildProblemResponse,
} from '../../../packages/api-contracts/src/error.ts'
import {
  createQuranFoundation,
  QuranFoundationRequestError,
} from './quran-foundation.ts'
import type { MorphologyReader } from './morphology.ts'
import {
  createDictionaryHandler,
  getDictionaryRoute,
} from './dictionary-http.ts'
import { InvalidSearchCursor, readSearchPage } from './search-page.ts'
import { readWordOccurrence } from './word-occurrence.ts'
import { buildVersePage } from './verse-page.ts'
import { createVerseReader } from './verse-composition.ts'
import { InvalidCoverageCursor, type createCoverageLookup } from './coverage.ts'
import {
  chapterCataloguePath,
  coveragePath,
  readerReadMethod,
  readerV3Paths,
  searchPagePath,
  versePageRoute,
  wordOccurrenceRoute,
} from './routes.ts'

import type { DictionarySource } from './word-availability.ts'
import type { DictionaryPages } from './dictionary-pages.ts'

type Config = DictionaryPages & {
  lane?: DictionarySource
  mufradat?: DictionarySource
  clientId: string
  clientSecret: string
  environment: string
  origins: readonly string[]
  timeoutMs?: number
  readMorphology?: MorphologyReader
  lookupCoverage?: ReturnType<typeof createCoverageLookup>
}

const readerProblems = new Map([
  [400, { title: 'Bad Request', code: 'INVALID_QUERY' }],
  [403, { title: 'Forbidden', code: 'ORIGIN_NOT_ALLOWED' }],
  [404, { title: 'Not Found', code: 'OCCURRENCE_NOT_FOUND' }],
  [405, { title: 'Method Not Allowed', code: 'METHOD_NOT_ALLOWED' }],
  [429, { title: 'Too Many Requests', code: 'RATE_LIMITED' }],
  [502, { title: 'Bad Gateway', code: 'UPSTREAM_UNAVAILABLE' }],
  [503, { title: 'Service Unavailable', code: 'CONTENT_UNAVAILABLE' }],
])

function providerStatus(cause: unknown) {
  return cause instanceof QuranFoundationRequestError && cause.status === 429
    ? 429
    : 502
}

export function createQuranHandler(config: Config) {
  const { clientId, clientSecret, environment, lane, mufradat } = config
  const timeoutMs = config.timeoutMs ?? readerTimeoutMs
  const foundation = createQuranFoundation({
    clientId,
    clientSecret,
    environment,
    timeoutMs,
  })
  const dictionaries = {
    ...(lane && { lane }),
    ...(mufradat && { mufradat }),
    timeoutMs,
  }
  const sources = {
    ...dictionaries,
    ...(config.readMorphology && { readMorphology: config.readMorphology }),
  }
  const readVersePage = createVerseReader({
    ...sources,
    readRequiredPage: foundation.readVersePage,
  })
  const readWord = createWordReader({
    ...sources,
    readWord: foundation.readWord,
  })
  const handleDictionary = createDictionaryHandler(dictionaries)
  let windowStartMs = Date.now()
  let requestCount = 0

  return async (request: Request): Promise<Response> => {
    const getReadSignal = () =>
      AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)])

    const origin = request.headers.get('origin')
    const url = new URL(request.url)
    const pathRoute =
      /^\/(?:functions\/v1\/)?quran-reader\/(.*)$/.exec(url.pathname)?.[1] ?? ''
    const chapterCatalogue = pathRoute === chapterCataloguePath
    const versePage = versePageRoute.exec(pathRoute)
    const occurrence = wordOccurrenceRoute.exec(pathRoute)
    const versioned = pathRoute.startsWith('v3/')
    const serverChapterRead =
      origin === null && request.method === readerReadMethod && chapterCatalogue
    const originRejected =
      !serverChapterRead &&
      (origin === null || !config.origins.includes(origin))

    const headers = {
      ...(!originRejected &&
        origin !== null && {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'apikey, content-type',
          'Access-Control-Allow-Methods': `${readerReadMethod}, OPTIONS`,
        }),
      Vary: 'Origin',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }
    const error = (
      detail: string,
      status: number,
      responseHeaders: HeadersInit = headers,
      code?: string,
    ) => {
      const problem = versioned && readerProblems.get(status)

      return problem
        ? buildProblemResponse(
            { ...problem, status, detail, code: code ?? problem.code },
            responseHeaders,
          )
        : buildApiErrorResponse(detail, { status, headers: responseHeaders })
    }

    if (originRejected)
      return versioned
        ? error('The request origin is not allowed.', 403)
        : new Response(null, { status: 403 })

    if (!versePage && !occurrence && !readerV3Paths.includes(pathRoute))
      return error('Invalid content request.', 400)

    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers })
    if (request.method !== readerReadMethod)
      return error(
        'Method not allowed.',
        405,
        versioned
          ? { ...headers, Allow: `${readerReadMethod}, OPTIONS` }
          : headers,
      )
    if (chapterCatalogue && url.searchParams.size)
      return error('The chapter catalogue accepts no query parameters.', 400)

    const verseCoordinates = versePage
      ? VersePagePathSchema.safeParse({ chapter: versePage[1] })
      : undefined
    const verseQuery = versePage
      ? VersePageQuerySchema.safeParse(Object.fromEntries(url.searchParams))
      : undefined

    if (
      versePage &&
      (!verseCoordinates?.success ||
        !verseQuery?.success ||
        [...url.searchParams.keys()].some(
          (key) => url.searchParams.getAll(key).length !== 1,
        ))
    )
      return error('Invalid chapter, page or include.', 400)

    const dictionary = getDictionaryRoute(pathRoute)
    const coverage = pathRoute === coveragePath
    const search = pathRoute === searchPagePath
    const allowed: readonly string[] = search
      ? Object.keys(SearchPageQuerySchema.shape)
      : coverage
        ? ['mode', 'query', 'cursor']
        : occurrence
          ? Object.keys(WordOccurrenceQuerySchema.shape)
          : (dictionary?.queryKeys ?? [])
    if (
      !versePage &&
      [...url.searchParams.keys()].some(
        (key) =>
          !allowed.includes(key) || url.searchParams.getAll(key).length !== 1,
      )
    )
      return error('Invalid content request.', 400)
    const occurrencePath = occurrence
      ? WordOccurrencePathSchema.safeParse({
          chapter: occurrence[1],
          verse: occurrence[2],
          position: occurrence[3],
        })
      : undefined
    const occurrenceQuery = occurrence
      ? WordOccurrenceQuerySchema.safeParse(
          Object.fromEntries(url.searchParams),
        )
      : undefined

    if (occurrence && (!occurrencePath?.success || !occurrenceQuery?.success))
      return error('Invalid word request.', 400)

    if (!coverage && !dictionary && !search && !foundation.isConfigured)
      return error('Quran content is not configured yet.', 503)
    if (Date.now() - windowStartMs >= 60_000) {
      windowStartMs = Date.now()
      requestCount = 0
    }
    // A bounded per-isolate budget, not a global or per-user rate limiter.
    if (++requestCount > 60)
      return error('Too many requests. Please try again shortly.', 429, {
        ...headers,
        'Retry-After': '60',
        ...(origin && { 'Access-Control-Expose-Headers': 'Retry-After' }),
      })
    if (search) {
      const query = SearchPageQuerySchema.safeParse(
        Object.fromEntries(url.searchParams),
      )

      if (!query.success) return error('Invalid search request.', 400)
      if (!foundation.isConfigured)
        return Response.json({ status: 'unavailable' }, { headers })

      try {
        const signal = getReadSignal()
        const result = await readSearchPage(query.data, (input) =>
          foundation.search(input, signal),
        )

        return Response.json(result, { headers })
      } catch (cause) {
        if (cause instanceof InvalidSearchCursor)
          return error(
            'Restart the search to see current results.',
            400,
            headers,
            'INVALID_CURSOR',
          )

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
        const result = await config.lookupCoverage(query.data, getReadSignal())
        const body = CoveragePageResponseSchema.parse(
          result.mode === 'word'
            ? { ...result, items: result.occurrences }
            : result,
        )

        return Response.json(body, { headers })
      } catch (cause) {
        if (cause instanceof InvalidCoverageCursor)
          return error(
            'Restart the lookup to see current results.',
            400,
            headers,
            'INVALID_CURSOR',
          )
        return error('Coverage lookup temporarily unavailable.', 503)
      }
    }
    if (dictionary)
      return handleDictionary(
        dictionary.path,
        url.searchParams,
        request.signal,
        headers,
        error,
      )

    try {
      if (occurrencePath?.success && occurrenceQuery?.success)
        return Response.json(
          await readWordOccurrence(
            occurrencePath.data,
            occurrenceQuery.data,
            readWord,
            request.signal,
          ),
          { headers },
        )

      if (verseCoordinates?.success && verseQuery?.success) {
        const { chapter } = verseCoordinates.data
        const { page = 1, include } = verseQuery.data
        const content = include
          ? await readVersePage(chapter, page, request.signal, include)
          : await foundation.readVersePage(
              chapter,
              page,
              getReadSignal(),
              false,
            )

        return Response.json(buildVersePage(chapter, content, include), {
          headers,
        })
      }

      if (chapterCatalogue) {
        const { chapters } = await foundation.readChapters(getReadSignal())

        return Response.json(
          ChapterCatalogueSchema.parse({ items: chapters }),
          {
            headers,
          },
        )
      }

      return error('Invalid content request.', 400)
    } catch (cause) {
      if (cause instanceof InvalidWordContinuation)
        return error(
          'Invalid or expired word continuation.',
          400,
          headers,
          'INVALID_CURSOR',
        )
      if (
        occurrence &&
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
