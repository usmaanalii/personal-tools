import { ZodError } from 'zod'
import {
  AudioQuerySchema,
  StudyQuerySchema,
  DetailQuerySchema,
  TranslationQuerySchema,
} from '../../../packages/api-contracts/src/quran-explorer.ts'
import {
  WordOccurrencePathSchema,
  WordOccurrenceQuerySchema,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import {
  type ReaderContent,
  ReaderContentNotFound,
  ReaderHttpError,
  ReaderRateLimited,
} from './reader-content.ts'
import { readerTimeoutMs } from './wait-for-source.ts'
import {
  createWordReader,
  InvalidWordContinuation,
} from './word-composition.ts'
import {
  ChapterCatalogueSchema,
  chapterProblems,
  VersePagePathSchema,
  VersePageQuerySchema,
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
  acceptsRequestWithoutOrigin,
  chapterCataloguePath,
  coveragePath,
  readerReadMethod,
  readerV3Paths,
  searchPagePath,
  audioPath,
  studyPath,
  detailsPath,
  sourcesPath,
  translationPath,
  versePageRoute,
  wordOccurrenceRoute,
} from './routes.ts'

import type { DictionarySource } from './word-availability.ts'
import type { DictionaryPages } from './dictionary-pages.ts'

export { ReaderContentNotFound, ReaderRateLimited }

type DictionaryReader<Pages> =
  | Required<DictionarySource>
  | (Pages & DictionarySource)

export type ReaderOptions = {
  readonly deploymentId?: string | undefined
  readonly lane?: DictionaryReader<DictionaryPages['lane']>
  readonly mufradat?: DictionaryReader<DictionaryPages['mufradat']>
  readonly origins: readonly string[]
  readonly timeoutMs?: number
  readonly readMorphology?: MorphologyReader
  readonly lookupCoverage?: ReturnType<typeof createCoverageLookup>
}

const readerProblems = new Map([
  ...chapterProblems,
  [404, { title: 'Not Found', code: 'OCCURRENCE_NOT_FOUND' }],
])

function providerStatus(cause: unknown) {
  return cause instanceof ReaderRateLimited ? 429 : 502
}

function getChapterCause(error: unknown) {
  if (error instanceof DOMException && error.name === 'TimeoutError')
    return 'deadline'
  if (error instanceof ReaderRateLimited) return 'rate-limit'
  if (error instanceof SyntaxError || error instanceof ZodError) return 'schema'
  if (!(error instanceof ReaderHttpError)) return 'http'
  if (error.status === 429) return 'rate-limit'
  if (error.status === 401 || error.status === 403)
    return 'provider-credentials'

  return 'http'
}

export function createReaderHandler(config: ReaderOptions & ReaderContent) {
  const version = Number(
    /^[a-z0-9]+_[a-f0-9-]+_([1-9]\d*)$/i.exec(config.deploymentId ?? '')?.[1],
  )
  const functionVersion = Number.isSafeInteger(version) ? version : null
  const {
    lane,
    mufradat,
    readChapters,
    readVersePage,
    search: searchVerses,
  } = config
  const timeoutMs = config.timeoutMs ?? readerTimeoutMs
  const pages = {
    ...(lane && 'page' in lane && { lane }),
    ...(mufradat && 'page' in mufradat && { mufradat }),
  }
  const sources = {
    timeoutMs,
    ...(config.readMorphology && { readMorphology: config.readMorphology }),
  }
  const readPage =
    readVersePage &&
    createVerseReader({
      ...sources,
      ...(lane && { lane }),
      ...(mufradat && { mufradat }),
      readRequiredPage: readVersePage,
    })
  const readWord =
    config.readWord &&
    createWordReader({
      ...sources,
      ...pages,
      readWord: config.readWord,
    })
  const handleDictionary = createDictionaryHandler({ ...pages, timeoutMs })
  const attemptLimit = 60
  const readingReserve = readChapters || readPage ? 2 : 0
  const otherLimit = attemptLimit - readingReserve
  let windowStartMs = Date.now()
  let requestCount = 0
  let otherCount = 0
  let explorerResume = 0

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
    const originRejected =
      origin === null
        ? !acceptsRequestWithoutOrigin(request.method, pathRoute)
        : !config.origins.includes(origin)

    const requestId =
      chapterCatalogue && !originRejected && request.method !== 'OPTIONS'
        ? crypto.randomUUID()
        : undefined
    const started = performance.now()

    function reportFailure(
      cause: 'server-configuration' | ReturnType<typeof getChapterCause>,
    ) {
      if (!requestId || request.signal.aborted) return

      try {
        console.error(
          JSON.stringify({
            requestId,
            operation: 'load-chapters',
            cause,
            elapsedMs: Math.round(performance.now() - started),
            functionVersion,
          }),
        )
      } catch {
        // Logging must never replace the original response.
        return
      }
    }

    const headers = {
      ...(requestId && { 'X-Request-Id': requestId }),
      ...(!originRejected &&
        origin !== null && {
          ...(requestId && { 'Access-Control-Expose-Headers': 'X-Request-Id' }),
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
    const audio = pathRoute === audioPath
    const audioQuery = audio
      ? AudioQuerySchema.safeParse(Object.fromEntries(url.searchParams))
      : undefined

    if (audio && (!audioQuery?.success || url.searchParams.size !== 3))
      return error('Invalid audio request.', 400)
    if (audio && !config.readAudio) return error('Audio unavailable.', 503)

    const study = pathRoute === studyPath
    const studyQuery = study
      ? StudyQuerySchema.safeParse(Object.fromEntries(url.searchParams))
      : undefined

    if (study && (!studyQuery?.success || url.searchParams.size !== 2))
      return error('Invalid study request.', 400)
    if (study && !config.readStudy) return error('Study unavailable.', 503)

    const details = pathRoute === detailsPath
    const detailQuery = details
      ? DetailQuerySchema.safeParse(Object.fromEntries(url.searchParams))
      : undefined

    if (details && (!detailQuery?.success || url.searchParams.size !== 2))
      return error('Invalid details request.', 400)
    if (details && !config.readDetails)
      return error('Details unavailable.', 503)

    const translation = pathRoute === translationPath
    const query = translation
      ? TranslationQuerySchema.safeParse(Object.fromEntries(url.searchParams))
      : undefined

    if (translation && (!query?.success || url.searchParams.size !== 1))
      return error('Invalid aayah.', 400)
    if (translation && !config.readTranslation)
      return error('Translation unavailable.', 503)

    const allowed: readonly string[] = search
      ? Object.keys(SearchPageQuerySchema.shape)
      : coverage
        ? ['mode', 'query', 'cursor']
        : occurrence
          ? Object.keys(WordOccurrenceQuerySchema.shape)
          : (dictionary?.queryKeys ?? [])
    if (
      !versePage &&
      !translation &&
      !audio &&
      !study &&
      !details &&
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

    if (
      (pathRoute === sourcesPath && !config.readSources) ||
      (chapterCatalogue && !readChapters) ||
      (versePage && !readPage) ||
      (occurrence && !readWord)
    ) {
      reportFailure('server-configuration')

      return error('Quran content is not configured yet.', 503)
    }

    if (Date.now() - windowStartMs >= 60_000) {
      windowStartMs = Date.now()
      requestCount = 0
      otherCount = 0
    }

    const reading = chapterCatalogue || versePage !== null
    const explorer =
      audio || study || details || translation || pathRoute === sourcesPath
    const retryLater = (seconds: number) =>
      error('Too many requests. Please try again shortly.', 429, {
        ...headers,
        'Retry-After': String(seconds),
        ...(origin && {
          'Access-Control-Expose-Headers': requestId
            ? 'Retry-After, X-Request-Id'
            : 'Retry-After',
        }),
      })
    const remaining = Math.ceil((explorerResume - Date.now()) / 1000)

    if (explorer && remaining > 0) return retryLater(remaining)

    if (
      requestCount >= attemptLimit ||
      (!reading && otherCount >= otherLimit)
    ) {
      reportFailure('rate-limit')

      return retryLater(60)
    }

    requestCount++
    if (!reading) otherCount++

    if (search) {
      const query = SearchPageQuerySchema.safeParse(
        Object.fromEntries(url.searchParams),
      )

      if (!query.success) return error('Invalid search request.', 400)
      if (!searchVerses)
        return Response.json({ status: 'unavailable' }, { headers })

      try {
        const signal = getReadSignal()
        const result = await readSearchPage(query.data, (input) =>
          searchVerses(input, signal),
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
      if (audioQuery?.success && config.readAudio)
        return Response.json(
          await config.readAudio(audioQuery.data, getReadSignal()),
          { headers },
        )

      if (studyQuery?.success && config.readStudy)
        return Response.json(
          await config.readStudy(studyQuery.data, getReadSignal()),
          { headers },
        )

      if (detailQuery?.success && config.readDetails)
        return Response.json(
          await config.readDetails(detailQuery.data, getReadSignal()),
          { headers },
        )

      if (pathRoute === sourcesPath && config.readSources)
        return Response.json(await config.readSources(getReadSignal()), {
          headers,
        })

      if (query?.success && config.readTranslation)
        return Response.json(
          await config.readTranslation(query.data.ayah, getReadSignal()),
          { headers },
        )

      if (occurrencePath?.success && occurrenceQuery?.success && readWord)
        return Response.json(
          await readWordOccurrence(
            occurrencePath.data,
            occurrenceQuery.data,
            readWord,
            request.signal,
          ),
          { headers },
        )

      if (verseCoordinates?.success && verseQuery?.success && readPage) {
        const { chapter } = verseCoordinates.data
        const { page = 1, include } = verseQuery.data
        const content = await readPage(chapter, page, request.signal, include)

        return Response.json(buildVersePage(chapter, content, include), {
          headers,
        })
      }

      if (chapterCatalogue && readChapters) {
        const chapters = await readChapters(getReadSignal())

        return Response.json(
          ChapterCatalogueSchema.parse({ items: chapters }),
          {
            headers,
          },
        )
      }

      return error('Invalid content request.', 400)
    } catch (cause) {
      if (chapterCatalogue) reportFailure(getChapterCause(cause))

      if (cause instanceof InvalidWordContinuation)
        return error(
          'Invalid or expired word continuation.',
          400,
          headers,
          'INVALID_CURSOR',
        )
      if (explorer && cause instanceof ReaderRateLimited) {
        explorerResume = Math.max(
          explorerResume,
          Date.now() + cause.seconds * 1000,
        )

        return retryLater(cause.seconds)
      }

      if (translation && cause instanceof ZodError)
        return error(
          'The selected translation could not be verified.',
          502,
          headers,
          'INVALID_TRANSLATION',
        )
      if (translation && cause instanceof ReaderContentNotFound)
        return error(
          'Translation not found.',
          404,
          headers,
          'TRANSLATION_NOT_FOUND',
        )
      if (occurrence && cause instanceof ReaderContentNotFound)
        return error('Word occurrence not found.', 404)
      return error(
        'Quran content is temporarily unavailable. Please try again.',
        providerStatus(cause),
      )
    }
  }
}
