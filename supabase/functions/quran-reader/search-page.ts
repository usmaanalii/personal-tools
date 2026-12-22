import type { z } from 'zod'
import {
  type SearchPageQuerySchema,
  SearchPageResponseSchema,
  type SearchQuerySchema,
  type SearchResponse,
} from '../../../packages/api-contracts/src/quran-search.ts'
import { VERSES_PER_PAGE } from '../../../packages/api-contracts/src/quran-reading.ts'
import { readTranslationText } from './translation-text.ts'

export class InvalidSearchCursor extends Error {}

export async function readSearchPage(
  { query, language, cursor }: z.infer<typeof SearchPageQuerySchema>,
  search: (input: z.infer<typeof SearchQuerySchema>) => Promise<SearchResponse>,
) {
  const normalizedQuery = query.normalize('NFC')

  async function cursorFor(page: string) {
    const binding = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(
        JSON.stringify(['search-v1', normalizedQuery, language, page]),
      ),
    )

    return `search-v1.${page}.${Array.from(new Uint8Array(binding), (byte) => byte.toString(16).padStart(2, '0')).join('')}`
  }

  const page = cursor?.split('.')[1] ?? '1'
  if (
    cursor &&
    (!/^[1-9]\d{0,2}$/u.test(page) ||
      page === '1' ||
      cursor !== (await cursorFor(page)))
  )
    throw new InvalidSearchCursor()

  const result = await search({ query: normalizedQuery, language, page })
  if (result.status === 'unavailable') return result

  const { results, nextPage, ...summary } = result

  return SearchPageResponseSchema.parse({
    ...summary,
    items: results.slice(0, VERSES_PER_PAGE).map((hit) => ({
      ...hit,
      translation: readTranslationText(hit.translation),
    })),
    nextCursor: nextPage ? await cursorFor(nextPage) : null,
  })
}
