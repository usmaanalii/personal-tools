import * as z from 'zod'

export const ExactDictionaryRequestSchema = z
  .object({
    root: z.string().min(1).max(16).optional(),
    lemma: z.string().min(1).max(80).optional(),
  })
  .strict()
  .refine((query) => query.root || query.lemma, 'A root or lemma is required')
export type ExactDictionaryRequest = z.infer<
  typeof ExactDictionaryRequestSchema
>

export const DictionaryContinuationSchema = z
  .string()
  .max(200)
  .regex(/^[a-f0-9]{64}\.[1-9]\d*\.[a-f0-9]{64}$/)
