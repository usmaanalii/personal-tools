import { z } from 'zod'
import { ExactDictionaryRequestSchema } from './quran-dictionary-request.ts'
import {
  LaneMatchSchema,
  LanePageRequestSchema,
  LaneResponseSchema,
} from './quran-lane.ts'
import { MufradatEntrySchema } from './quran-mufradat.ts'
import { WordGrammarSchema, WordSchema } from './quran-reading.ts'

export const VerseIncludeSchema = z.enum([
  'words',
  'grammar',
  'lane',
  'mufradat',
])
export type VerseInclude = z.infer<typeof VerseIncludeSchema>
const WordIncludeSchema = z.enum(['grammar', 'lane', 'mufradat'])
export type WordInclude = z.infer<typeof WordIncludeSchema>

function selectors<T extends z.ZodType<string, string>>(selector: T) {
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
export const VerseIncludesQuerySchema = selectors(VerseIncludeSchema)

export const DictionaryContinuationSchema = z
  .string()
  .max(200)
  .regex(/^[a-f0-9]{64}\.[1-9]\d*\.[a-f0-9]{64}$/)
const index = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,2})$/)
  .transform(Number)
const coordinate = z
  .string()
  .regex(/^[1-9]\d{0,2}$/)
  .transform(Number)
const reference = WordSchema.pick({
  chapter: true,
  verse: true,
  position: true,
})
export type WordReference = z.infer<typeof reference>

export const WordDetailsQuerySchema = z
  .strictObject({
    chapter: coordinate.pipe(reference.shape.chapter),
    verse: coordinate.pipe(reference.shape.verse),
    position: coordinate.pipe(reference.shape.position),
    arabic: z.string().trim().min(1).max(256).optional(),
    include: selectors(WordIncludeSchema),
    laneLookup: index.optional(),
    laneCursor: LanePageRequestSchema.shape.cursor,
    mufradatLookup: index.optional(),
    mufradatCursor: DictionaryContinuationSchema.optional(),
  })
  .refine(
    (query) =>
      (query.include?.includes('lane') ||
        (query.laneLookup === undefined && !query.laneCursor)) &&
      (query.include?.includes('mufradat') ||
        (query.mufradatLookup === undefined && !query.mufradatCursor)),
  )
export type WordDetailsQuery = z.infer<typeof WordDetailsQuerySchema>

const revision = z.string().regex(/^[a-f0-9]{64}$/)
const dictionaryBase = {
  lookups: z.array(ExactDictionaryRequestSchema).max(12),
}
const dictionaryPage = z.object({
  ...dictionaryBase,
  status: z.enum(['available', 'ambiguous', 'temporarily_unavailable']),
  lookup: z.number().int().nonnegative(),
  revision,
  match: LaneMatchSchema,
  total: z.number().int().positive(),
  nextCursor: DictionaryContinuationSchema.nullable(),
})
const dictionaryEmpty = z.object({
  ...dictionaryBase,
  status: z.enum(['missing', 'temporarily_unavailable']),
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
        dictionaryPage.extend({ entries: LaneResponseSchema.shape.entries }),
        dictionaryEmpty,
      ]),
    )
    .optional(),
  mufradat: z
    .object({ source: z.literal('Al-Mufradāt (OpenITI)') })
    .and(
      z.union([
        dictionaryPage.extend({
          entries: z.array(MufradatEntrySchema).max(MUFRADAT_WORD_PAGE_SIZE),
        }),
        dictionaryEmpty,
      ]),
    )
    .optional(),
})
export type WordDetailsResponse = z.infer<typeof WordDetailsResponseSchema>
