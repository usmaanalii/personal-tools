import * as z from 'zod'

export const VERSES_PER_PAGE = 20

export const ChapterSchema = z.object({
  id: z.number().int().min(1).max(114),
  name: z.string().trim().min(1),
  arabic: z.string().trim().min(1),
  meaning: z.string().trim().min(1),
  verses: z.number().int().min(1).max(286),
  place: z.enum(['Meccan', 'Medinan']),
})
export type Chapter = z.infer<typeof ChapterSchema>

export const ChaptersResponseSchema = z.object({
  chapters: z
    .array(ChapterSchema)
    .min(1)
    .max(114)
    .refine(
      (chapters) =>
        new Set(chapters.map((chapter) => chapter.id)).size === chapters.length,
      'Duplicate chapter IDs',
    ),
})

export const ChapterCatalogueSchema = z.object({
  items: ChaptersResponseSchema.shape.chapters,
})

export const chapterProblems: ReadonlyMap<
  number,
  { readonly title: string; readonly code: string }
> = new Map([
  [400, { title: 'Bad Request', code: 'INVALID_QUERY' }],
  [403, { title: 'Forbidden', code: 'ORIGIN_NOT_ALLOWED' }],
  [405, { title: 'Method Not Allowed', code: 'METHOD_NOT_ALLOWED' }],
  [429, { title: 'Too Many Requests', code: 'RATE_LIMITED' }],
  [502, { title: 'Bad Gateway', code: 'UPSTREAM_UNAVAILABLE' }],
  [503, { title: 'Service Unavailable', code: 'CONTENT_UNAVAILABLE' }],
])

export const VersesRequestSchema = z.object({
  chapter: z.number().int().min(1).max(114),
  page: z.number().int().min(1).max(15).default(1),
})
export type VersesRequest = z.input<typeof VersesRequestSchema>

export const GrammarSegmentSchema = z.object({
  kind: z.enum(['prefix', 'stem', 'suffix']),
  arabic: z.string(),
  partOfSpeech: z.string().min(1),
  root: z.string().nullable(),
  lemma: z.string().nullable(),
  features: z.array(z.string()),
})
export const WordGrammarSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('available'),
    segments: z.array(GrammarSegmentSchema).min(1),
  }),
  z.object({ status: z.literal('unavailable') }),
  z.object({ status: z.literal('temporarily_unavailable') }),
])
export type WordGrammar = z.infer<typeof WordGrammarSchema>

const DictionaryAvailabilitySchema = z.enum([
  'unknown',
  'missing',
  'indexed',
  'multiple',
  'temporarily_unavailable',
])
const WordAvailabilitySchema = z.object({
  corpus: z.enum([
    'lexical',
    'grammar_only',
    'missing',
    'temporarily_unavailable',
  ]),
  lane: DictionaryAvailabilitySchema,
  mufradat: DictionaryAvailabilitySchema,
})

export const WordSchema = z.object({
  chapter: z.number().int().min(1).max(114),
  verse: z.number().int().min(1).max(286),
  position: z.number().int().min(1),
  arabic: z.string().trim().min(1),
  meaning: z.string().trim().min(1).nullable(),
  transliteration: z.string().trim().min(1).nullable(),
  // Grammar failure must not trigger the enclosing words fallback and lose meanings.
  grammar: WordGrammarSchema.optional().catch({
    status: 'temporarily_unavailable',
  }),
  availability: WordAvailabilitySchema.optional().catch(undefined),
})
export type QuranWord = z.infer<typeof WordSchema>

export function occurrenceKey(
  word: Pick<QuranWord, 'chapter' | 'verse' | 'position'>,
) {
  return `${word.chapter}:${word.verse}:${word.position}`
}

export const VerseSchema = z.object({
  number: z.number().int().min(1).max(286),
  arabic: z.string().trim().min(1),
  // Provider markup is untrusted. Consumers must render inert text or sanitize it.
  translationHtml: z.string().trim().min(1),
  // Optional enrichment must never prevent whole-verse reading.
  words: z
    .array(WordSchema)
    .min(1)
    .refine((words) =>
      words.every((word, index) => word.position === index + 1),
    )
    .optional()
    .catch(undefined),
})
export const VersesResponseSchema = z.object({
  verses: z.array(VerseSchema).min(1).max(VERSES_PER_PAGE),
  translationName: z.string().trim().min(1),
  nextPage: z.number().int().min(1).max(15).nullable(),
})
export type VersesResponse = z.infer<typeof VersesResponseSchema>

export const VersePagePathSchema = z.object({
  chapter: z
    .string()
    .regex(/^[1-9]\d{0,2}$/)
    .transform(Number)
    .pipe(VersesRequestSchema.shape.chapter),
})
export const VersePageNumberSchema = z
  .string()
  .regex(/^[1-9]\d?$/)
  .transform(Number)
  .pipe(VersesRequestSchema.shape.page.unwrap())
  .optional()

export function buildWordFieldsQuerySchema<T extends z.ZodType<string, string>>(
  selector: T,
) {
  return z
    .string()
    .transform((value) => value.split(','))
    .pipe(
      z
        .array(selector)
        .min(1)
        .max(4)
        .refine(
          (values) => new Set(values).size === values.length,
          'Duplicate include selectors',
        ),
    )
    .optional()
}

export const VerseWordFieldSchema = z.enum([
  'words',
  'grammar',
  'lane',
  'mufradat',
])
export type VerseWordField = z.infer<typeof VerseWordFieldSchema>

export const VersePageQuerySchema = z.strictObject({
  page: VersePageNumberSchema,
  include: buildWordFieldsQuerySchema(VerseWordFieldSchema),
})

const VersePageWordSchema = WordSchema.omit({ chapter: true, verse: true })
export const VersePageSchema = VersesResponseSchema.omit({
  verses: true,
}).extend({
  chapter: VersesRequestSchema.shape.chapter,
  items: z
    .array(
      VerseSchema.omit({ translationHtml: true, words: true }).extend({
        translation: z.string().trim().min(1),
        words: z
          .array(VersePageWordSchema)
          .min(1)
          .refine((words) =>
            words.every((word, index) => word.position === index + 1),
          )
          .optional()
          .catch(undefined),
      }),
    )
    .min(1)
    .max(VERSES_PER_PAGE)
    .refine(
      (items) =>
        items.every(
          ({ number }, index) => number > (items[index - 1]?.number ?? 0),
        ),
      'Verses must be in canonical order',
    ),
})
export type VersePage = z.infer<typeof VersePageSchema>

export function isSequentialVersePagination(
  page: number,
  nextPage: VersesResponse['nextPage'],
) {
  return nextPage === null || nextPage === page + 1
}
