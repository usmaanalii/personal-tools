import * as z from 'zod'

const ayahKey = z
  .string()
  .regex(/^(?:[1-9]\d?|10\d|11[0-4]):(?:[1-9]\d?|1\d\d|2[0-7]\d|28[0-6])$/)

export const ExplorerSourcesSchema = z
  .array(
    z.object({
      group: z.string().min(1),
      language: z.enum(['Arabic', 'English']),
      id: z.number().int().positive(),
      name: z.string().trim().min(1),
      detail: z.string().optional(),
    }),
  )
  .min(1)

export const TranslationQuerySchema = z.strictObject({ ayah: ayahKey })

export const TranslationFieldsSchema = z.object({
  translations: z
    .array(
      z.object({
        id: z.number().int().positive(),
        verse_key: ayahKey,
        resource_id: z.literal(20),
        resource_name: z.literal('Saheeh International'),
        text: z.string().trim().min(1),
      }),
    )
    .length(1),
})

export const TranslationSchema = TranslationFieldsSchema.extend({
  environment: z.enum(['prelive', 'production']),
})
