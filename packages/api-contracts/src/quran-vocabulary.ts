import { z } from 'zod'

export const vocabularyLearningFunction = 'prototype-quran-vocabulary-learning'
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

const vocabularyStatuses = z
  .array(
    z.object({
      occurrence: VocabularyOccurrenceSchema,
      status: z.enum(['known', 'unknown', 'unresolved']),
    }),
  )
  .max(vocabularyBatchLimit)
export const VocabularyPageStatusSchema = z.object({
  results: vocabularyStatuses,
})
export const VocabularyStatusResponseSchema = z.object({
  items: vocabularyStatuses,
})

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
export const VocabularyLibrarySchema = z.object({
  results: z.array(VocabularyLibraryEntrySchema),
})
export const vocabularyLibraryPageLimit = 100
const vocabularyCursor = z.string().min(1).max(2048)
export const VocabularyLibraryQuerySchema = z.strictObject({
  limit: z.number().int().min(1).max(vocabularyLibraryPageLimit).default(50),
  cursor: vocabularyCursor.optional(),
})
export const VocabularyLibraryPageSchema = z.object({
  items: z.array(VocabularyLibraryEntrySchema).max(vocabularyLibraryPageLimit),
  totalLearned: z.number().int().nonnegative(),
  nextCursor: vocabularyCursor.nullable(),
})
export type VocabularyLibraryEntry = z.infer<
  typeof VocabularyLibraryEntrySchema
>
