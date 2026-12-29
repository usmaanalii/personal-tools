import * as z from 'zod'
import {
  DictionaryContinuationSchema,
  ExactDictionaryRequestSchema,
} from './quran-dictionary-request.ts'

export const MufradatRequestSchema = ExactDictionaryRequestSchema
export type MufradatRequest = z.infer<typeof MufradatRequestSchema>
export const MufradatEntryIdSchema = z.string().regex(/^jk-l[1-9]\d*$/)
export const MufradatEntrySchema = z.object({
  id: MufradatEntryIdSchema,
  headword: z.string().min(1),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
  sourceUrl: z
    .string()
    .regex(
      /^https:\/\/github\.com\/OpenITI\/0525AH\/blob\/[a-f0-9]{40}\/data\/0502RaghibIsbahani\/0502RaghibIsbahani.Mufradat\/0502RaghibIsbahani.Mufradat.JK001150-ara1#L\d+-L\d+$/,
    ),
  raw: z.string().min(1),
  mentions: z
    .array(
      z.object({
        lemma: z.string().min(1),
        root: z.string().nullable(),
        partOfSpeech: z.string().min(1),
        paragraph: z.number().int().nonnegative(),
        offset: z.number().int().nonnegative(),
        word: z.string().min(1),
        kind: z.enum(['lemma', 'related']),
      }),
    )
    .optional(),
  quotes: z
    .array(
      z.object({
        text: z.string().min(1),
        positions: z.array(z.string().regex(/^\d+:\d+:\d+$/)).min(3),
      }),
    )
    .optional(),
  pages: z.array(z.string().regex(/^PageV\d+P\d+$/)),
  paragraphs: z.array(z.string().min(1)).min(1),
})
export type MufradatEntry = z.infer<typeof MufradatEntrySchema>
export const MUFRADAT_WORD_PAGE_SIZE = 4
export const MufradatArticleSchema = MufradatEntrySchema.omit({
  raw: true,
  startLine: true,
  endLine: true,
})
export type MufradatArticle = z.infer<typeof MufradatArticleSchema>
export const MufradatPageRequestSchema = MufradatRequestSchema.safeExtend({
  cursor: DictionaryContinuationSchema.optional(),
})
export const MufradatCollectionSchema = z.object({
  status: z.enum([
    'available',
    'ambiguous',
    'missing',
    'temporarily_unavailable',
  ]),
  items: z.array(MufradatArticleSchema).max(MUFRADAT_WORD_PAGE_SIZE),
  nextCursor: DictionaryContinuationSchema.nullable(),
})
