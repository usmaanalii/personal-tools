import {
  ChaptersResponseSchema,
  isSequentialVersePagination,
  VersesRequestSchema,
  VersesResponseSchema,
  type Chapter,
  type VersesResponse,
} from '@scratch-pages/api-contracts/quran-reading'
import {
  LaneRequestSchema,
  LanePageResponseSchema,
  type LanePageResponse,
  type LaneRequest,
} from '@scratch-pages/api-contracts/quran-lane'
import {
  MufradatRequestSchema,
  MufradatCompleteResponseSchema,
  type MufradatRequest,
} from '@scratch-pages/api-contracts/quran-mufradat'
import {
  CoverageLookupResponseSchema,
  type CoverageLookupRequest,
} from '@scratch-pages/api-contracts/quran-coverage'
import {
  SearchRequestSchema,
  SearchResponseSchema,
  type SearchRequest,
  type SearchResponse,
} from '@scratch-pages/api-contracts/quran-search'
import { getSupabaseConfig } from '../../app/supabase-config'
import {
  WordDetailsResponseSchema,
  type WordReference,
} from '@scratch-pages/api-contracts/quran-word-details'
import { readTranslationText } from './translation-text'

export type { Chapter }
export type Ayah = Pick<
  VersesResponse['verses'][number],
  'number' | 'arabic' | 'words'
> & {
  translation: string
}
export type VersePage = Omit<VersesResponse, 'verses'> & { verses: Ayah[] }

const formatError = 'Quran content has an unexpected format.'

async function getContent(
  path: string,
  signal: AbortSignal,
  config = getSupabaseConfig(),
): Promise<unknown> {
  if (!config) throw new Error('The Quran reader is not configured yet.')

  const response = await fetch(
    `${config.supabaseUrl}/functions/v1/quran-reader/v2/${path}`,
    {
      signal,
      headers: {
        apikey: config.supabasePublishableKey,
        Accept: 'application/json',
      },
    },
  )
  if (!response.ok)
    throw new Error(
      response.status === 503
        ? 'Quran content is not configured yet.'
        : 'Quran content is temporarily unavailable. Please try again.',
    )
  return response.json()
}

export async function getChapters(
  signal: AbortSignal,
): Promise<[Chapter, ...Chapter[]]> {
  const result = ChaptersResponseSchema.safeParse(
    await getContent('chapters', signal),
  )
  if (!result.success) throw new Error(formatError)
  const [first, ...rest] = result.data.chapters
  if (!first) throw new Error('No chapters are available.')
  return [first, ...rest]
}

export async function getWordGrammar(
  { chapter, verse, position }: WordReference,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({
    chapter: String(chapter),
    verse: String(verse),
    position: String(position),
    wordFields: 'grammar',
  })
  const { word, grammar } = WordDetailsResponseSchema.parse(
    await getContent(`word-details?${params}`, signal),
  )

  if (
    word.chapter !== chapter ||
    word.verse !== verse ||
    word.position !== position ||
    !grammar
  )
    throw new Error(formatError)

  return grammar.result
}

export async function getSearchResults(
  request: SearchRequest,
  signal: AbortSignal,
): Promise<SearchResponse> {
  const config = getSupabaseConfig()

  if (!config) return { status: 'unavailable' }

  const { query, language, page } = SearchRequestSchema.parse(request)
  const params = new URLSearchParams({ query, language })

  if (page) params.set('page', page)

  return SearchResponseSchema.parse(
    await getContent(`search?${params}`, signal, config),
  )
}

export async function lookupCoverage(
  { mode, query, cursor }: CoverageLookupRequest,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ mode, query })
  if (cursor) params.set('cursor', cursor)
  const result = CoverageLookupResponseSchema.parse(
    await getContent(`coverage/lookup?${params}`, signal),
  )
  if (result.mode !== mode) throw new Error(formatError)
  return result
}

export async function getLaneEntries(query: LaneRequest, signal: AbortSignal) {
  const input = LaneRequestSchema.parse(query)
  const params = new URLSearchParams(Object.entries(input))
  async function page(
    cursor?: string,
    previous?: LanePageResponse,
  ): Promise<LanePageResponse['entries']> {
    const query = new URLSearchParams(params)
    if (cursor) query.set('cursor', cursor)
    const result = LanePageResponseSchema.parse(
      await getContent(`dictionary/entries?${query}`, signal),
    )
    if (previous && result.revision !== previous.revision)
      throw new Error(formatError)
    if (cursor && result.nextCursor === cursor) throw new Error(formatError)
    if (!result.nextCursor) return result.entries
    const remaining = await page(result.nextCursor, result).catch(() => {
      signal.throwIfAborted()
      return result.entryIds
        .filter((id) => !result.entries.some((item) => item.id === id))
        .map((id) => ({ id, entry: null }))
    })
    return [...result.entries, ...remaining]
  }
  return { entries: await page() }
}

export async function getMufradatEntry(
  query: MufradatRequest,
  signal: AbortSignal,
) {
  const input = MufradatRequestSchema.parse(query)
  const params = new URLSearchParams(Object.entries(input))
  return MufradatCompleteResponseSchema.parse(
    await getContent(`mufradat/entries?${params}`, signal),
  )
}

export async function getVerses(
  chapter: number,
  page: number,
  signal: AbortSignal,
): Promise<VersePage> {
  const input = VersesRequestSchema.parse({ chapter, page })
  const query = new URLSearchParams({
    chapter: String(input.chapter),
    page: String(input.page),
  })
  const result = VersesResponseSchema.safeParse(
    await getContent(`verses?${query}`, signal),
  )
  if (!result.success) throw new Error(formatError)
  const { nextPage, translationName } = result.data
  if (!isSequentialVersePagination(page, nextPage))
    throw new Error('Quran pagination has an unexpected format.')
  const verses = result.data.verses.map((verse): Ayah => {
    const translation = readTranslationText(verse.translationHtml)
    if (!translation) throw new Error('The translation is unavailable.')
    const words = verse.words?.every(
      (word) => word.chapter === chapter && word.verse === verse.number,
    )
      ? verse.words
      : undefined
    return {
      number: verse.number,
      arabic: verse.arabic,
      translation,
      ...(words ? { words } : {}),
    }
  })
  return { verses, nextPage, translationName }
}
