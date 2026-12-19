import { z } from 'zod'
import { ExactDictionaryRequestSchema } from './quran-dictionary-request.ts'
import {
  LaneMatchSchema,
  LanePageRequestSchema,
  LaneResponseSchema,
} from './quran-lane.ts'
import { MufradatEntrySchema } from './quran-mufradat.ts'
import { WordGrammarSchema, WordSchema } from './quran-reading.ts'

export const VerseWordFieldSchema = z.enum([
  'words',
  'grammar',
  'lane',
  'mufradat',
])
export type VerseWordField = z.infer<typeof VerseWordFieldSchema>
const WordDetailsFieldSchema = z.enum(['grammar', 'lane', 'mufradat'])
export type WordDetailsField = z.infer<typeof WordDetailsFieldSchema>

function buildWordFieldsQuerySchema<T extends z.ZodType<string, string>>(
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
export const VerseWordFieldsQuerySchema =
  buildWordFieldsQuerySchema(VerseWordFieldSchema)

export const DictionaryContinuationSchema = z
  .string()
  .max(200)
  .regex(/^[a-f0-9]{64}\.[1-9]\d*\.[a-f0-9]{64}$/)
const lookupIndexSchema = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,2})$/)
  .transform(Number)
const coordinateSchema = z
  .string()
  .regex(/^[1-9]\d{0,2}$/)
  .transform(Number)
const wordReferenceSchema = WordSchema.pick({
  chapter: true,
  verse: true,
  position: true,
})
export type WordReference = z.infer<typeof wordReferenceSchema>

export const WordDetailsQuerySchema = z
  .strictObject({
    chapter: coordinateSchema.pipe(wordReferenceSchema.shape.chapter),
    verse: coordinateSchema.pipe(wordReferenceSchema.shape.verse),
    position: coordinateSchema.pipe(wordReferenceSchema.shape.position),
    arabic: z.string().trim().min(1).max(256).optional(),
    wordFields: buildWordFieldsQuerySchema(WordDetailsFieldSchema),
    include: buildWordFieldsQuerySchema(WordDetailsFieldSchema),
    laneLookup: lookupIndexSchema.optional(),
    laneCursor: LanePageRequestSchema.shape.cursor,
    mufradatLookup: lookupIndexSchema.optional(),
    mufradatCursor: DictionaryContinuationSchema.optional(),
  })
  .refine(
    (query) =>
      !(query.include && query.wordFields) &&
      ((query.wordFields ?? query.include)?.includes('lane') ||
        (query.laneLookup === undefined && !query.laneCursor)) &&
      ((query.wordFields ?? query.include)?.includes('mufradat') ||
        (query.mufradatLookup === undefined && !query.mufradatCursor)),
  )
export type WordDetailsQuery = z.infer<typeof WordDetailsQuerySchema>

const revisionSchema = z.string().regex(/^[a-f0-9]{64}$/)
const dictionaryBase = {
  lookups: z.array(ExactDictionaryRequestSchema).max(12),
}
const dictionaryPageSchema = z.object({
  ...dictionaryBase,
  status: z.enum(['available', 'ambiguous', 'temporarily_unavailable']),
  lookup: z.number().int().nonnegative(),
  revision: revisionSchema,
  match: LaneMatchSchema,
  total: z.number().int().positive(),
  nextCursor: DictionaryContinuationSchema.nullable(),
})
const dictionaryEmptySchema = z.object({
  ...dictionaryBase,
  status: z.enum(['missing', 'unknown', 'temporarily_unavailable']),
  lookup: z.number().int().nonnegative().optional(),
})
export const MUFRADAT_WORD_PAGE_SIZE = 4
export const WordDetailsResponseSchema = z.object({
  word: WordSchema.pick({
    chapter: true,
    verse: true,
    position: true,
    arabic: true,
    transliteration: true,
  }),
  translation: z
    .discriminatedUnion('status', [
      z.object({
        status: z.literal('available'),
        meaning: z.string().trim().min(1).max(4096),
      }),
      z.object({ status: z.literal('missing') }),
    ])
    .and(
      z.object({
        source: z.literal('Quran Foundation'),
        language: z.literal('en'),
      }),
    ),
  grammar: z
    .object({
      source: z.literal('Quranic Arabic Corpus 0.4'),
      result: WordGrammarSchema,
    })
    .optional(),
  lane: z
    .object({ source: z.literal('Lane’s Arabic-English Lexicon') })
    .and(
      z.union([
        dictionaryPageSchema.extend({
          entries: LaneResponseSchema.shape.entries,
        }),
        dictionaryEmptySchema,
      ]),
    )
    .optional(),
  mufradat: z
    .object({ source: z.literal('Al-Mufradāt (OpenITI)') })
    .and(
      z.union([
        dictionaryPageSchema.extend({
          entries: z.array(MufradatEntrySchema).max(MUFRADAT_WORD_PAGE_SIZE),
        }),
        dictionaryEmptySchema,
      ]),
    )
    .optional(),
})
export type WordDetailsResponse = z.infer<typeof WordDetailsResponseSchema>

/** @deprecated Use VerseWordFieldSchema. */
export const VerseIncludeSchema = VerseWordFieldSchema
/** @deprecated Use VerseWordField. */
export type VerseInclude = VerseWordField
/** @deprecated Use VerseWordFieldsQuerySchema. */
export const VerseIncludesQuerySchema = VerseWordFieldsQuerySchema
/** @deprecated Use WordDetailsField. */
export type WordInclude = WordDetailsField
