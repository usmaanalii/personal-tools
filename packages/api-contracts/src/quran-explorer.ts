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
export const ayahReciters = {
  '1': 'AbdulBaset AbdulSamad · Mujawwad',
  '2': 'AbdulBaset AbdulSamad · Murattal',
  '3': 'Abdur-Rahman as-Sudais',
  '4': 'Abu Bakr al-Shatri',
  '5': 'Hani ar-Rifai',
  '6': 'Mahmoud Khalil Al-Husary',
  '7': 'Mishari Rashid al-`Afasy',
  '8': 'Mohamed Siddiq al-Minshawi · Mujawwad',
  '9': 'Mohamed Siddiq al-Minshawi · Murattal',
  '10': 'Sa`ud ash-Shuraym',
  '11': 'Mohamed al-Tablawi',
  '12': 'Mahmoud Khalil Al-Husary · Muallim',
}
export const chapterReciters = {
  '1': 'Abdul Basit Abdul Samad · Mujawwad',
  '2': 'Abdul Basit Abdul Samad · Murattal',
  '3': ayahReciters[3],
  '4': ayahReciters[4],
  '5': ayahReciters[5],
  '6': 'Mahmoud Khaleel Al-Husary · Murattal',
  '7': ayahReciters[7],
  '9': 'Muhammad Siddiq al-Minshawi · Murattal',
  '10': ayahReciters[10],
  '12': ayahReciters[12],
  '13': 'Saad al-Ghamdi',
  '19': 'Ahmed ibn Ali al-Ajmy',
  '158': 'Abdullah Ali Jabir',
  '159': 'Maher al-Muaiqly',
  '160': 'Bandar Baleela',
  '161': 'Khalifah Al Tunaiji',
  '168': 'Muhammad Siddiq al-Minshawi · Kids repeat',
  '173': 'Mishari Rashid al-`Afasy · Streaming',
  '174': 'Yasser ad-Dussary',
  '175': 'Abdullah Hamad Abu Sharida',
  '176': 'Ahmed Abdelhamid Tahoun · Beta',
}
export const AudioQuerySchema = TranslationQuerySchema.extend({
  mode: z.enum(['ayah', 'chapter', 'word']),
  id: z.string().regex(/^[1-9]\d{0,2}$/),
}).refine(
  ({ mode, id }) =>
    mode === 'word' ||
    Object.hasOwn(mode === 'ayah' ? ayahReciters : chapterReciters, id),
)
export type AudioQuery = z.infer<typeof AudioQuerySchema>
const milliseconds = z.number().int().nonnegative()
export const AudioSchema = AudioQuerySchema.safeExtend({
  text: script.optional(),
  start: milliseconds.optional(),
  end: milliseconds.optional(),
  environment: z.enum(['production', 'prelive']),
  path: script,
  url: z
    .string()
    .regex(
      /^https:\/\/(?:audio\.qurancdn\.com|(?:download|mirrors)\.quranicaudio\.com)\/[A-Za-z0-9_/-]+\.mp3$/,
    ),
  segments: z.array(
    z.object({
      position: positive,
      through: positive.optional(),
      start: milliseconds,
      end: milliseconds,
    }),
  ),
})

export const tafsirs = {
  '169': 'Ibn Kathir (Abridged)',
  '168': "Ma'arif al-Qur'an",
  '817': 'Tazkirul Quran',
  '14': 'ابن كثير',
  '15': 'الطبري',
  '16': 'المیسر',
  '90': 'Arabic Qurtubi Tafseer',
  '91': 'Arabic Saddi Tafseer',
  '93': 'Arabic Waseet Tafseer',
  '94': 'Arabic Baghawy Tafseer',
  '925': 'Arabic Tanweer Tafseer',
  '926': 'Arabic Jalalayn Tafseer',
}
export const englishWorks = {
  '19': 'M. Pickthall',
  '20': 'Saheeh International',
  '22': 'A. Yusuf Ali',
  '84': 'T. Usmani',
  '85': 'M.A.S. Abdel Haleem',
  '95': 'A. Maududi (Tafhim commentary)',
  '203': 'Al-Hilali & Khan',
  '57': 'Transliteration',
}
export const studyTools = {
  media: 'Verse media',
  'answers-en': 'Answers · English',
  'answers-ar': 'Answers · Arabic',
  'hadith-en': 'Hadith · English',
  'hadith-ar': 'Hadith · Arabic',
  related: 'Related aayaat',
}
const studyView = z.enum([
  ...Object.keys(tafsirs),
  ...Object.keys(englishWorks),
  ...Object.keys(studyTools),
])
export const StudyQuerySchema = TranslationQuerySchema.extend({
  view: studyView,
})
export type StudyQuery = z.infer<typeof StudyQuerySchema>
export const StudySchema = StudyQuerySchema.extend({
  path: script,
  environment: z.enum(['production', 'prelive']),
  items: z.array(
    z.object({
      id: script,
      title: script,
      lang: z.enum(['en', 'ar']),
      text: script,
      from: ayahKey.optional(),
      to: ayahKey.optional(),
      notes: z
        .array(z.object({ id: positive, text: script.nullable() }))
        .optional(),
    }),
  ),
})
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
