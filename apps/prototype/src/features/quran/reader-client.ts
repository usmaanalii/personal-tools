import {
  AudioQuerySchema,
  AudioSchema,
  type AudioQuery,
  StudyQuerySchema,
  type StudyQuery,
  StudySchema,
  introductionIds,
  DetailSchema,
  DetailQuerySchema,
  type DetailQuery,
  ExplorerSourcesSchema,
  TranslationSchema,
  TranslationQuerySchema,
} from '@scratch-pages/api-contracts/quran-explorer'
import { ProblemDetailsSchema } from '@scratch-pages/api-contracts/error'
import type { z } from 'zod'
import {
  ChapterCatalogueSchema,
  isSequentialVersePagination,
  VersesRequestSchema,
  VersePageQuerySchema,
  VersePageSchema,
  type VerseWordField,
  type Chapter,
  type WordGrammar,
} from '@scratch-pages/api-contracts/quran-reading'
import {
  LaneRequestSchema,
  LaneCollectionSchema,
  type LaneResponse,
  type LaneRequest,
} from '@scratch-pages/api-contracts/quran-lane'
import {
  MufradatRequestSchema,
  MufradatCollectionSchema,
  type MufradatArticle,
  type MufradatRequest,
} from '@scratch-pages/api-contracts/quran-mufradat'
import {
  CoveragePageResponseSchema,
  type CoverageLookupRequest,
} from '@scratch-pages/api-contracts/quran-coverage'
import {
  SearchRequestSchema,
  SearchPageResponseSchema,
  type SearchRequest,
  type SearchResponse,
} from '@scratch-pages/api-contracts/quran-search'
import type { SupabaseConfig } from '../../app/supabase-config'
import {
  WordOccurrenceQuerySchema,
  WordOccurrenceResponseSchema,
  type WordReference,
} from '@scratch-pages/api-contracts/quran-word-details'
import { normalizeArabic } from './normalize-arabic'
import { ChapterFailure, type ChapterProgress } from './chapter-failure'
import { startDiagnostic } from '../../app/diagnostics'

export class InvalidQuranCursor extends Error {}

const formatError = 'Quran content has an unexpected format.'
const missingConfig = 'The Quran reader is not configured yet.'
const unavailable =
  'Quran content is temporarily unavailable. Please try again.'

async function readProblem(response: Response) {
  if (
    !response.headers
      .get('content-type')
      ?.startsWith('application/problem+json')
  )
    return undefined

  const body: unknown = await response.json().catch(() => null)

  return ProblemDetailsSchema.safeParse(body).data
}

export function createReaderClient(config: SupabaseConfig) {
  return bindReader(() => config)
}

export function bindReader(getConfig: () => SupabaseConfig) {
  async function fetchContent(
    path: string,
    signal: AbortSignal,
    config: SupabaseConfig,
  ) {
    if (!config) throw new Error(missingConfig)

    return fetch(`${config.supabaseUrl}/functions/v1/quran-reader/${path}`, {
      signal,
      headers: {
        apikey: config.supabasePublishableKey,
        Accept: 'application/json',
      },
    })
  }

  async function getContent(
    path: string,
    signal: AbortSignal,
    config = getConfig(),
  ): Promise<unknown> {
    const response = await fetchContent(path, signal, config)
    const problem =
      response.status === 400 ? await readProblem(response) : undefined

    signal.throwIfAborted()

    if (problem?.code === 'INVALID_CURSOR')
      throw new InvalidQuranCursor(problem.detail)

    if (response.status === 503)
      throw new Error('Quran content is not configured yet.')

    if (!response.ok) throw new Error(unavailable)

    return response.json().catch((error: unknown) => {
      signal.throwIfAborted()

      throw new Error(formatError, { cause: error })
    })
  }

  async function getChapters(
    signal = new AbortController().signal,
    context = startDiagnostic(),
  ): Promise<[Chapter, ...Chapter[]]> {
    const config = getConfig()

    function checkCancellation(progress: ChapterProgress = {}) {
      if (
        signal.reason instanceof DOMException &&
        signal.reason.name === 'TimeoutError'
      )
        throw new ChapterFailure(context, unavailable, {
          reason: 'timeout',
          ...progress,
        })

      signal.throwIfAborted()
    }

    checkCancellation({ beforeRequest: true })

    if (!config)
      throw new ChapterFailure(context, missingConfig, {
        reason: 'client-configuration',
      })

    const response = await fetchContent('v3/chapters', signal, config).catch(
      (cause: unknown) => {
        checkCancellation()

        throw new ChapterFailure(
          context,
          unavailable,
          {
            reason: 'no-response',
          },
          cause,
        )
      },
    )

    if (!response.ok) {
      const problem = await readProblem(response)

      checkCancellation({ response })

      const message = 'Chapters are temporarily unavailable. Please try again.'

      throw new ChapterFailure(context, message, {
        reason: 'http',
        response,
        problem,
      })
    }

    const body: unknown = await response.json().catch((cause: unknown) => {
      checkCancellation({ response })

      throw new ChapterFailure(
        context,
        formatError,
        {
          reason: 'json',
          response,
        },
        cause,
      )
    })

    checkCancellation({ response })

    const result = ChapterCatalogueSchema.safeParse(body)

    if (!result.success) {
      const empty = result.error.issues.some(
        (issue) =>
          issue.code === 'too_small' &&
          issue.path.length === 1 &&
          issue.path[0] === 'items',
      )

      throw new ChapterFailure(
        context,
        formatError,
        {
          reason: empty ? 'empty' : 'schema',
          response,
        },
        result.error,
      )
    }

    const [first, ...rest] = result.data.items

    if (!first)
      throw new ChapterFailure(context, formatError, {
        reason: 'empty',
        response,
      })

    return [first, ...rest]
  }

  async function getWordOccurrence(
    { chapter, verse, position }: WordReference,
    signal: AbortSignal,
    options: z.output<typeof WordOccurrenceQuerySchema> = {},
  ) {
    const params = new URLSearchParams()

    Object.entries(options).forEach(([key, value]) => {
      if (value !== undefined) params.set(key, String(value))
    })

    const { include } = WordOccurrenceQuerySchema.parse(
      Object.fromEntries(params),
    )

    const details = WordOccurrenceResponseSchema.parse(
      await getContent(
        `v3/chapters/${chapter}/verses/${verse}/words/${position}${params.size ? `?${params}` : ''}`,
        signal,
      ),
    )
    const { word } = details

    if (
      word.chapter !== chapter ||
      word.verse !== verse ||
      word.position !== position ||
      include?.some((source) => !details[source])
    )
      throw new Error(formatError)

    return details
  }

  async function getWordGrammar(
    reference: WordReference,
    signal: AbortSignal,
    expectedSpelling?: string,
  ): Promise<WordGrammar> {
    const { word, grammar } = await getWordOccurrence(reference, signal, {
      include: ['grammar'],
    })

    if (!grammar) throw new Error(formatError)

    if (
      expectedSpelling !== undefined &&
      normalizeArabic(word.arabic) !== normalizeArabic(expectedSpelling)
    )
      return { status: 'unavailable' }

    return grammar.result
  }

  async function getSearchPage(request: SearchRequest, signal: AbortSignal) {
    const config = getConfig()

    const { query, language, page } = SearchRequestSchema.parse(request)
    const params = new URLSearchParams({ query, language })

    if (page) params.set('cursor', page)

    const path = `v3/search?${params}`
    const response = SearchPageResponseSchema.parse(
      config
        ? await getContent(path, signal, config)
        : { status: 'unavailable' },
    )

    return { path, response }
  }

  async function getSearchResults(
    request: SearchRequest,
    signal: AbortSignal,
  ): Promise<SearchResponse> {
    const { response } = await getSearchPage(request, signal)

    if (response.status === 'unavailable') return response

    const { items, nextCursor, ...summary } = response

    return { ...summary, results: items, nextPage: nextCursor }
  }

  async function lookupCoverage(
    { mode, query, cursor }: CoverageLookupRequest,
    signal: AbortSignal,
  ) {
    const params = new URLSearchParams({ mode, query })
    if (cursor) params.set('cursor', cursor)
    const result = CoveragePageResponseSchema.parse(
      await getContent(`v3/word-root-coverage?${params}`, signal),
    )

    if (result.mode !== mode) throw new Error(formatError)
    if (result.mode === 'root' && result.root !== query.normalize('NFC'))
      throw new Error(formatError)

    return result
  }

  function getDictionaryParams({ root, lemma }: LaneRequest | MufradatRequest) {
    const params = new URLSearchParams()

    if (root) params.set('root', root)
    if (lemma) params.set('lemma', lemma)

    return params
  }

  async function getLaneEntries(query: LaneRequest, signal: AbortSignal) {
    const input = LaneRequestSchema.parse(query)
    const params = getDictionaryParams(input)

    async function page(
      cursors: readonly string[],
      previousRevision?: string,
      loaded: LaneResponse['entries'] = [],
    ): Promise<LaneResponse['entries']> {
      const query = new URLSearchParams(params)
      const cursor = cursors.at(-1)

      if (cursor) query.set('cursor', cursor)

      const result = LaneCollectionSchema.parse(
        await getContent(`v3/dictionaries/lane/entries?${query}`, signal),
      )

      if (previousRevision && result.revision !== previousRevision)
        throw new Error(formatError)

      if (result.nextCursor && cursors.includes(result.nextCursor))
        throw new Error(formatError)

      const entries = [
        ...loaded,
        ...result.items.map((item) =>
          'headword' in item
            ? { id: item.id, entry: item, match: item.match }
            : { id: item.id, entry: null, match: item.match },
        ),
      ]

      if (!result.nextCursor) return entries

      return page(
        [...cursors, result.nextCursor],
        result.revision,
        entries,
      ).catch(() => {
        signal.throwIfAborted()
        const missing = result.entryIds
          .filter((id) => !entries.some((item) => item.id === id))
          .map((id) => ({ id, entry: null }))

        return [...entries, ...missing]
      })
    }

    return { entries: await page([]) }
  }

  async function getMufradatEntries(
    query: MufradatRequest,
    signal: AbortSignal,
  ) {
    const input = MufradatRequestSchema.parse(query)
    const params = getDictionaryParams(input)
    const cursors = new Set<string>()
    const articles = new Map<string, MufradatArticle>()

    for (;;) {
      const { status, items, nextCursor } = MufradatCollectionSchema.parse(
        await getContent(`v3/dictionaries/mufradat/entries?${params}`, signal),
      )

      if (status === 'temporarily_unavailable')
        throw new Error('Mufradāt temporarily unavailable.')

      items.forEach((article) => {
        articles.set(article.id, article)
      })

      if (!nextCursor) return { status, items: [...articles.values()] }
      if (cursors.has(nextCursor)) throw new Error(formatError)

      cursors.add(nextCursor)
      params.set('cursor', nextCursor)
    }
  }

  async function verses(
    chapterNumber: number,
    pageNumber = 1,
    {
      include,
      signal = new AbortController().signal,
    }: {
      readonly include?: readonly VerseWordField[]
      readonly signal?: AbortSignal
    } = {},
  ) {
    const { chapter, page } = VersesRequestSchema.parse({
      chapter: chapterNumber,
      page: pageNumber,
    })
    const query = new URLSearchParams({ page: String(page) })

    if (include?.length) query.set('include', include.join(','))

    VersePageQuerySchema.parse(Object.fromEntries(query))

    const result = VersePageSchema.safeParse(
      await getContent(`v3/chapters/${chapter}/verses?${query}`, signal),
    )

    if (!result.success || result.data.chapter !== chapter)
      throw new Error(formatError)

    if (!isSequentialVersePagination(page, result.data.nextPage))
      throw new Error('Quran pagination has an unexpected format.')

    return result.data
  }

  return {
    async getExplorerAudio(input: AudioQuery, signal: AbortSignal) {
      const params = new URLSearchParams(AudioQuerySchema.parse(input))
      const result = AudioSchema.parse(
        await getContent(
          `v3/quran-com-content-explorer/audio?${params}`,
          signal,
        ),
      )

      if (
        result.ayah !== input.ayah ||
        result.mode !== input.mode ||
        result.id !== input.id
      )
        throw new Error('Unexpected audio source')

      return result
    },
    async getStudy(input: StudyQuery, signal: AbortSignal) {
      const params = new URLSearchParams(StudyQuerySchema.parse(input))
      const response = StudySchema.parse(
        await getContent(
          `v3/quran-com-content-explorer/study?${params}`,
          signal,
        ),
      )

      if (response.view !== input.view || response.ayah !== input.ayah)
        throw new Error('Unexpected study result')

      return response
    },
    async getExplorerDetails(input: DetailQuery, signal: AbortSignal) {
      const params = new URLSearchParams(DetailQuerySchema.parse(input))
      const result = DetailSchema.parse(
        await getContent(
          `v3/quran-com-content-explorer/details?${params}`,
          signal,
        ),
      )

      if (result.ayah !== input.ayah) throw new Error(formatError)
      const { data } = result

      if (input.view === 'layouts' && 'mushafs' in data) return result
      if (
        input.view === 'verse' &&
        'verse' in data &&
        data.verse.verse_key === input.ayah
      )
        return result
      if (
        input.view === 'layouts' ||
        input.view === 'verse' ||
        !('chapter_info' in data)
      )
        throw new Error(formatError)

      const info = data.chapter_info

      if (
        info.chapter_id !== Number(input.ayah.split(':')[0]) ||
        info.resource_id !== introductionIds[input.view]
      )
        throw new Error(formatError)

      return result
    },
    async getExplorerTranslation(ayah: string, signal: AbortSignal) {
      const params = new URLSearchParams(TranslationQuerySchema.parse({ ayah }))
      const result = TranslationSchema.parse(
        await getContent(
          `v3/quran-com-content-explorer/translation?${params}`,
          signal,
        ),
      )

      if (result.translations[0]?.verse_key !== ayah)
        throw new Error(formatError)

      return result
    },
    async getExplorerSources(signal: AbortSignal) {
      return ExplorerSourcesSchema.parse(
        await getContent('v3/quran-com-content-explorer/sources', signal),
      )
    },
    verses,
    getChapters,
    getWordOccurrence,
    getWordGrammar,
    getSearchResults,
    getSearchPage,
    lookupCoverage,
    getLaneEntries,
    getMufradatEntries,
  }
}
