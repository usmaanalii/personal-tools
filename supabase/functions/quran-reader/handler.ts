import {
  VersePageQuerySchema,
  VerseWordFieldsQuerySchema,
  WordDetailsQuerySchema,
  WordOccurrencePathSchema,
  WordOccurrenceQuerySchema,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import { InvalidWordOccurrence } from './provider.ts'
import {
  createWordReader,
  InvalidWordContinuation,
} from './word-composition.ts'
import {
  ChapterCatalogueSchema,
  VersePagePathSchema,
  VersesRequestSchema,
} from '../../../packages/api-contracts/src/quran-reading.ts'
import {
  CoverageLookupRequestSchema,
  CoveragePageResponseSchema,
  CoverageLookupResponseSchema,
} from '../../../packages/api-contracts/src/quran-coverage.ts'
import {
  SearchPageQuerySchema,
  SearchQuerySchema,
} from '../../../packages/api-contracts/src/quran-search.ts'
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
  type DictionaryReaders,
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
  readerReadPaths,
  readerV3Paths,
  searchPagePath,
  versePageRoute,
  wordOccurrenceRoute,
} from './routes.ts'

type Config = DictionaryReaders & {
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
    const chapterCatalogue = pathRoute === chapterCataloguePath
    const versePage = versePageRoute.exec(pathRoute)
    const versioned = pathRoute.startsWith('v3/')
    const serverChapterRead =
      origin === null &&
      request.method === readerReadMethod &&
      (chapterCatalogue || pathRoute === 'v2/chapters')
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

    const ownedContract = chapterCatalogue || pathRoute.startsWith('v2/')
    const route = ownedContract ? pathRoute.slice(3) : pathRoute
    const chapter = url.searchParams.get('chapter') ?? ''
    const page = url.searchParams.get('page') ?? '1'
    const dictionary = getDictionaryRoute(pathRoute)
    const versionedCoverage = pathRoute === coveragePath
    const coverage =
      versionedCoverage || (ownedContract && route === 'coverage/lookup')
    const versionedSearch = pathRoute === searchPagePath
    const search = ownedContract && route === 'search'
    const occurrence = wordOccurrenceRoute.exec(pathRoute)
    const isWordDetailsRoute =
      occurrence !== null || (ownedContract && route === 'word-details')
    const allowed: readonly string[] =
      search || versionedSearch
        ? Object.keys(
            versionedSearch
              ? SearchPageQuerySchema.shape
              : SearchQuerySchema.shape,
          )
        : coverage
          ? ['mode', 'query', 'cursor']
          : isWordDetailsRoute
            ? Object.keys(
                occurrence
                  ? WordOccurrenceQuerySchema.shape
                  : WordDetailsQuerySchema.shape,
              )
            : (dictionary?.queryKeys ??
              (route === 'chapters'
                ? []
                : ownedContract
                  ? ['chapter', 'page', 'wordFields', 'include']
                  : ['chapter', 'page']))
    if (
      !versePage &&
      ((!occurrence &&
        !readerReadPaths.includes(pathRoute) &&
        !readerV3Paths.includes(pathRoute)) ||
        [...url.searchParams.keys()].some(
          (key) =>
            !allowed.includes(key) || url.searchParams.getAll(key).length !== 1,
        ))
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
    const wordQuery =
      isWordDetailsRoute && !occurrence
        ? WordDetailsQuerySchema.safeParse(Object.fromEntries(url.searchParams))
        : undefined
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

    if (
      (wordQuery && !wordQuery.success) ||
      (occurrence && (!occurrencePath?.success || !occurrenceQuery?.success))
    )
      return error('Invalid word request.', 400)

    if (
      !coverage &&
      !dictionary &&
      !versionedSearch &&
      !foundation.isConfigured
    )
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
      })
    if (versionedSearch) {
      const query = SearchPageQuerySchema.safeParse(
        Object.fromEntries(url.searchParams),
      )

      if (!query.success) return error('Invalid search request.', 400)
      if (!foundation.isConfigured)
        return Response.json({ status: 'unavailable' }, { headers })

      try {
        return Response.json(
          await readSearchPage(query.data, foundation.search),
          { headers },
        )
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
        const result = await config.lookupCoverage(query.data, signal)
        const body = versionedCoverage
          ? CoveragePageResponseSchema.parse(
              result.mode === 'word'
                ? { ...result, items: result.occurrences }
                : result,
            )
          : CoverageLookupResponseSchema.parse(result)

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

      if (wordQuery?.success)
        return Response.json(await readWord(wordQuery.data, request.signal), {
          headers,
        })

      if (verseCoordinates?.success && verseQuery?.success) {
        const { chapter } = verseCoordinates.data
        const { page = 1, include } = verseQuery.data
        const content = include
          ? await readVersePage(chapter, page, request.signal, include)
          : await foundation.readVersePage(
              chapter,
              page,
              AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
              false,
            )

        return Response.json(buildVersePage(chapter, content, include), {
          headers,
        })
      }

      if (chapterCatalogue) {
        const { chapters } = await foundation.readChapters()

        return Response.json(
          ChapterCatalogueSchema.parse({ items: chapters }),
          {
            headers,
          },
        )
      }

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
        return error(
          'Invalid or expired word continuation.',
          400,
          headers,
          'INVALID_CURSOR',
        )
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
