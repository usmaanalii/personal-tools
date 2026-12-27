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

export const DetailQuerySchema = TranslationQuerySchema.extend({
  view: z.enum(['verse', 'layouts', 'intro-en', 'intro-ar']),
})
export type DetailQuery = z.infer<typeof DetailQuerySchema>

const positive = z.number().int().positive()
const script = z.string().min(1)
const english = z.object({
  language_name: z.literal('english'),
  text: z.string().nullable(),
})
export const ExplorerWordSchema = z.object({
  position: positive,
  char_type_name: z.literal('word'),
  text_uthmani: script,
  text_qpc_hafs: script,
  line_number: positive,
  page_number: positive,
  translation: english.nullish(),
  transliteration: english.nullish(),
})
export const ExplorerVerseSchema = z.object({
  verse_key: ayahKey,
  text_uthmani: script,
  text_imlaei: script,
  text_indopak: script,
  text_uthmani_simple: script,
  text_imlaei_simple: script,
  page_number: positive,
  juz_number: positive,
  hizb_number: positive,
  rub_el_hizb_number: positive,
  ruku_number: positive,
  manzil_number: positive,
  sajdah_number: positive.nullable(),
  words: z.array(ExplorerWordSchema),
})
const layout = z.object({
  id: positive,
  name: script,
  font: script,
  pages_count: positive,
  lines_per_page: positive,
  mushaf_type: script,
  qirat: z.object({ id: positive, name: script }),
})
export const introductionIds = { 'intro-en': 1030, 'intro-ar': 1028 } as const

export const IntroductionSchema = z.object({
  chapter_id: positive,
  resource_id: z.union([z.literal(1030), z.literal(1028)]),
  source: script,
  text: script,
})
export const DetailSchema = z.object({
  environment: z.enum(['production', 'prelive']),
  ayah: ayahKey,
  path: z.string().min(1),
  data: z.union([
    z.object({ verse: ExplorerVerseSchema }),
    z.object({ mushafs: z.array(layout).min(1) }),
    z.object({ chapter_info: IntroductionSchema }),
  ]),
})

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
