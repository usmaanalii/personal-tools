import { z } from 'zod'
import {
  SearchQuerySchema,
  SearchResponseSchema,
  VERSES_PER_PAGE,
} from '../../../packages/api-contracts/src/quran.ts'
import { buildApiErrorResponse } from '../../../packages/api-contracts/src/error.ts'
import { englishTranslation, mapChapters } from './provider.ts'

const ProviderNavigationHitSchema = z.object({
  result_type: z.string(),
  key: z.union([z.string(), z.number()]),
  arabic: z.string().optional().catch(undefined),
  name: z.string().optional().catch(undefined),
})
const ProviderSearchSchema = z.object({
  pagination: z.object({
    current_page: z.number().int().positive(),
    next_page: z.number().int().positive().nullable(),
    per_page: z.literal(VERSES_PER_PAGE).optional().catch(undefined),
    total_records: z.number().int().nonnegative().optional().catch(undefined),
  }),
  result: z.object({
    verses: z.array(z.object({ result_type: z.string(), key: z.string() })),
    navigation: z.unknown().optional(),
  }),
})
const ProviderSearchVerseSchema = z.object({
  verse: z.object({
    verse_number: z.number().int(),
    text_uthmani: z.string().trim().min(1),
    translations: z.array(
      z.object({ resource_id: z.number(), text: z.string().trim().min(1) }),
    ),
  }),
})

function findArabicMatches(
  canonical: string,
  providerArabic?: string,
  name?: string,
) {
  if (
    providerArabic !== canonical ||
    !name ||
    !/^[^<>]*(?:<em>[^<>]+<\/em>[^<>]*)+$/u.test(name)
  )
    return undefined
  if (name.replaceAll(/<\/?em>/gu, '') !== canonical) return undefined

  return Array.from(name.matchAll(/<em>([^<>]+)<\/em>/gu), (match, index) => {
    const start = match.index - index * '<em></em>'.length

    return { start, end: start + match[1].length }
  })
}

type ReadProvider = (path: string) => Promise<Response>

async function readJson(request: Promise<Response>): Promise<unknown> {
  const response = await request

  if (!response.ok) throw response

  return response.json()
}

const searchUnavailable =
  'Quran search is temporarily unavailable. Please try again.'

export async function respondToSearch(
  queryParams: URLSearchParams,
  {
    readSearch,
    readContent,
  }: { readSearch: ReadProvider; readContent: ReadProvider },
  headers: HeadersInit,
): Promise<Response> {
  const input = SearchQuerySchema.safeParse(Object.fromEntries(queryParams))

  if (!input.success)
    return buildApiErrorResponse('Invalid search request.', {
      status: 400,
      headers,
    })

  const { query, language, page } = input.data
  const arabicSearch = language === 'arabic'
  const pageNumber = Number(page)
  const pageSize = String(VERSES_PER_PAGE)
  const params = new URLSearchParams({
    query: arabicSearch && query === 'ضيزا' ? 'ضيزى' : query,
    page,
    size: pageSize,
    ...(arabicSearch
      ? {
          mode: 'quick',
          versesResultsNumber: pageSize,
          indexes: 'quran',
          get_text: '1',
          highlight: '1',
        }
      : {
          mode: 'advanced',
          translation_ids: String(englishTranslation.id),
          highlight: '0',
        }),
  })

  try {
    const found = ProviderSearchSchema.parse(
      await readJson(readSearch(`search/api/v1/search?${params}`)),
    )
    const { current_page: currentPage, next_page: nextPage } = found.pagination

    if (
      currentPage !== pageNumber ||
      (nextPage !== null && nextPage !== pageNumber + 1)
    )
      throw new Error('Unexpected search page')

    const { chapters } = mapChapters(
      await readJson(readContent('chapters?language=en')),
    )
    const chaptersById = new Map(
      chapters.map((chapter) => [chapter.id, chapter]),
    )
    const hits: z.infer<typeof ProviderNavigationHitSchema>[] = arabicSearch
      ? z.array(ProviderNavigationHitSchema).parse(found.result.navigation)
      : found.result.verses
    const seenKeys = new Set<string>()
    const matches = hits.flatMap((hit) => {
      if (
        hit.result_type !== 'ayah' ||
        typeof hit.key !== 'string' ||
        !/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(hit.key) ||
        seenKeys.has(hit.key)
      )
        return []

      seenKeys.add(hit.key)
      const [chapterId, verse] = hit.key.split(':').map(Number)
      const chapter = chaptersById.get(chapterId)

      return chapter && verse <= chapter.verses ? [{ hit, chapter, verse }] : []
    })
    const results = await Promise.all(
      matches.map(async ({ hit, chapter, verse }) => {
        const { verse: content } = ProviderSearchVerseSchema.parse(
          await readJson(
            readContent(
              `verses/by_key/${hit.key}?fields=text_uthmani&translations=${englishTranslation.id}`,
            ),
          ),
        )

        if (content.verse_number !== verse)
          throw new Error('Verse identity mismatch')

        const translation = content.translations.find(
          (item) => item.resource_id === englishTranslation.id,
        )?.text

        return {
          chapter: chapter.id,
          verse,
          chapterName: chapter.name,
          arabic: content.text_uthmani,
          arabicMatches: findArabicMatches(
            content.text_uthmani,
            hit.arabic,
            hit.name,
          ),
          translation,
          translationName: englishTranslation.name,
        }
      }),
    )
    const coverage = chapters.length === 114 ? 'complete' : 'limited'
    const { per_page: providerPageSize, total_records: total } =
      found.pagination
    const offset = (pageNumber - 1) * VERSES_PER_PAGE
    const matchingAyahs =
      arabicSearch &&
      coverage === 'complete' &&
      providerPageSize !== undefined &&
      total !== undefined &&
      total >= offset &&
      results.length === hits.length &&
      results.length === Math.min(providerPageSize, total - offset) &&
      (nextPage !== null) === total > offset + providerPageSize
        ? total
        : undefined

    return Response.json(
      SearchResponseSchema.parse({
        status: 'ready',
        results,
        nextPage: nextPage?.toString() ?? null,
        coverage,
        matchingAyahs,
      }),
      { headers },
    )
  } catch (cause) {
    return buildApiErrorResponse(searchUnavailable, {
      status: cause instanceof Response && cause.status === 429 ? 429 : 502,
      headers,
    })
  }
}
