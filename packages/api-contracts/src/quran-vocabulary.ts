import * as z from 'zod'

export const vocabularyLearningFunction = 'prototype-quran-vocabulary-tracker'
export const vocabularyLearnedWordsPath = '/v1/me/learned-words'

export const vocabularyIdentityVersion = 1
export const vocabularyBatchLimit = 200
export const VocabularyOccurrenceSchema = z
  .string()
  .regex(/^[1-9]\d{0,2}:[1-9]\d{0,2}:[1-9]\d{0,2}$/)
  .refine((ref) => {
    const [chapter = 0, verse = 0] = ref.split(':').map(Number)
    return chapter <= 114 && verse <= 286
  })
export const VocabularyBatchRequestSchema = z.strictObject({
  occurrences: z
    .array(VocabularyOccurrenceSchema)
    .min(1)
    .max(vocabularyBatchLimit),
})
export const VocabularyArabicKeySchema = z
  .string()
  .regex(
    /^[ء-غف-يٱ][ء-ي\u064b-\u065f\u0670\u0671\u06df-\u06ed]*(?: [ء-غف-يٱ][ء-ي\u064b-\u065f\u0670\u0671\u06df-\u06ed]*)*$/u,
  )
export const VocabularyBatchResponseSchema = z.object({
  identityVersion: z.literal(vocabularyIdentityVersion),
  results: z
    .array(
      z.discriminatedUnion('status', [
        z.object({
          occurrence: VocabularyOccurrenceSchema,
          status: z.literal('resolved'),
          key: VocabularyArabicKeySchema,
        }),
        z.object({
          occurrence: VocabularyOccurrenceSchema,
          status: z.literal('unresolved'),
        }),
      ]),
    )
    .max(vocabularyBatchLimit),
})
export const VocabularyBatchErrorSchema = z.object({
  error: z.enum([
    'invalid_request',
    'method_not_allowed',
    'temporarily_unavailable',
  ]),
})
export type VocabularyBatchResponse = z.infer<
  typeof VocabularyBatchResponseSchema
>

export const VocabularyStatusRequestSchema =
  VocabularyBatchRequestSchema.extend({
    includePractice: z.boolean().optional(),
  })
const vocabularyStatuses = z
  .array(
    z.object({
      occurrence: VocabularyOccurrenceSchema,
      status: z.enum(['known', 'unknown', 'unresolved']),
      practice: z
        .object({ word: VocabularyOccurrenceSchema })
        .or(z.literal('unavailable'))
        .optional(),
    }),
  )
  .max(vocabularyBatchLimit)
export const VocabularyStatusResponseSchema = z.object({
  items: vocabularyStatuses,
})
export type VocabularyStatusResponse = z.infer<
  typeof VocabularyStatusResponseSchema
>

export const VocabularyLearnedWordSchema = z.object({
  occurrence: VocabularyOccurrenceSchema,
  learnedAt: z.iso.datetime({ offset: true }),
})
export const VocabularyRemovalIdSchema = z.uuid()
export const VocabularyRemovalReceiptSchema = z.object({
  removalId: VocabularyRemovalIdSchema.nullable(),
})
export const VocabularyLearnedWordPathSchema = z.object({
  occurrence: VocabularyOccurrenceSchema,
})
export const VocabularyUndoRemovalPathSchema =
  VocabularyLearnedWordPathSchema.extend({
    removalId: VocabularyRemovalIdSchema,
  })

export const VocabularyLibraryEntrySchema = VocabularyLearnedWordSchema.extend({
  identityKey: VocabularyArabicKeySchema,
  meaning: z.string().min(1).nullable(),
})
export const vocabularyLibraryPageLimit = 100
const vocabularyCursor = z.string().min(1).max(2048)
export const vocabularyLibraryQueryLength = 120
export const vocabularyLibraryRootLength = 12
export const VocabularyLibraryGrammarSchema = z.enum([
  'noun',
  'verb',
  'particle',
])
export const VocabularyLibraryGrammarMatchingSourceSchema = z.enum([
  'quran-com',
  'qul',
])
const libraryChapter = z.number().int().min(1).max(114)
export const VocabularyLibraryQuerySchema = z.strictObject({
  limit: z.number().int().min(1).max(vocabularyLibraryPageLimit).default(50),
  cursor: vocabularyCursor.optional(),
  q: z.string().trim().max(vocabularyLibraryQueryLength).optional(),
  sort: z.enum(['recent', 'oldest', 'arabic']).optional(),
  chapter: libraryChapter.optional(),
  grammar: VocabularyLibraryGrammarSchema.optional(),
  matching: VocabularyLibraryGrammarMatchingSourceSchema.optional(),
  root: z
    .string()
    .trim()
    .max(vocabularyLibraryRootLength)
    .regex(/^(?:(?=\p{Script_Extensions=Arabic})[\p{L}\p{M}])+$/u)
    .refine((root) => /\p{L}/u.test(root))
    .optional(),
  group: z.enum(['chapter', 'root']).optional(),
})
export const VocabularyLibraryPageSchema = z.object({
  items: z.array(VocabularyLibraryEntrySchema).max(vocabularyLibraryPageLimit),
  totalLearned: z.number().int().nonnegative(),
  nextCursor: vocabularyCursor.nullable(),
})
export type VocabularyLibraryEntry = z.infer<
  typeof VocabularyLibraryEntrySchema
>

const libraryGroup = z.object({
  key: z.string().min(1).max(64),
  total: z.number().int().positive(),
})
export const VocabularyLibraryGroupSchema = z.discriminatedUnion('kind', [
  libraryGroup.extend({ kind: z.literal('root'), label: z.string().min(1) }),
  libraryGroup.extend({ kind: z.literal('chapter'), chapter: libraryChapter }),
  libraryGroup.extend({ kind: z.literal('no-root') }),
  libraryGroup.extend({ kind: z.literal('unavailable') }),
])
export const VocabularyLibrarySearchEntrySchema =
  VocabularyLibraryEntrySchema.extend({
    group: VocabularyLibraryGroupSchema.optional(),
  })
export const VocabularyLibrarySearchPageSchema =
  VocabularyLibraryPageSchema.extend({
    items: VocabularyLibrarySearchEntrySchema.array().max(
      vocabularyLibraryPageLimit,
    ),
    chapters: z.array(libraryChapter).max(114),
    hasUnavailableAnnotations: z.boolean(),
  })
export type VocabularyLibraryQuery = z.input<
  typeof VocabularyLibraryQuerySchema
>
export type VocabularyLibrarySearchPage = z.infer<
  typeof VocabularyLibrarySearchPageSchema
>
