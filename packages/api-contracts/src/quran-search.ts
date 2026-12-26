import * as z from 'zod'
import { VERSES_PER_PAGE } from './quran-reading.ts'

export const SearchRequestSchema = z.object({
  query: z.string().trim().min(1),
  language: z.enum(['arabic', 'english']),
  page: z.string().min(1).nullable(),
})
export const SearchQuerySchema = SearchRequestSchema.extend({
  query: SearchRequestSchema.shape.query.max(100),
  page: z
    .string()
    .regex(/^[1-9]\d{0,2}$/u)
    .default('1'),
})
export type SearchRequest = z.infer<typeof SearchRequestSchema>
export const SearchResultSchema = z
  .object({
    chapter: z.number().int().min(1).max(114),
    verse: z.number().int().min(1).max(286),
    chapterName: z.string().trim().min(1),
    arabic: z.string().trim().min(1),
    arabicMatches: z
      .array(
        z.object({
          start: z.number().int().nonnegative(),
          end: z.number().int().positive(),
        }),
      )
      .optional()
      .catch(undefined),
    translation: z.string().trim().min(1),
    translationName: z.string().trim().min(1),
  })
  .transform((result) => {
    const { arabic, arabicMatches } = result
    // Keep connected letters and combining marks in the same text run.
    const areArabicMatchesValid = arabicMatches?.every(
      ({ start, end }, index, ranges) =>
        start >= (ranges[index - 1]?.end ?? 0) &&
        start < end &&
        end <= arabic.length &&
        (start === 0 || /\s/u.test(arabic.charAt(start - 1))) &&
        (end === arabic.length || /\s/u.test(arabic.charAt(end))) &&
        /\S/u.test(arabic.slice(start, end)),
    )

    return areArabicMatchesValid === false
      ? { ...result, arabicMatches: undefined }
      : result
  })
export type SearchResult = z.infer<typeof SearchResultSchema>
export const SearchResponseSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('unavailable') }),
  z.object({
    status: z.literal('ready'),
    results: z.array(SearchResultSchema),
    nextPage: z.string().min(1).nullable(),
    coverage: z.enum(['complete', 'limited', 'unknown']),
    matchingAyahs: z.number().int().nonnegative().optional(),
  }),
])
export type SearchResponse = z.infer<typeof SearchResponseSchema>

const SearchCursorSchema = z.string().min(1).max(160)
export const SearchPageQuerySchema = SearchQuerySchema.omit({
  page: true,
}).extend({
  cursor: SearchCursorSchema.optional(),
})
export const SearchPageResponseSchema = z.discriminatedUnion('status', [
  SearchResponseSchema.options[0],
  SearchResponseSchema.options[1]
    .omit({ results: true, nextPage: true })
    .extend({
      items: z.array(SearchResultSchema).max(VERSES_PER_PAGE),
      nextCursor: SearchCursorSchema.nullable(),
    }),
])

export type SearchPageResponse = z.infer<typeof SearchPageResponseSchema>
