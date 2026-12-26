import { z } from 'zod'
import type {
  WordReference,
  WordOccurrenceQuerySchema,
} from '../../../packages/api-contracts/src/quran-word-details.ts'
import {
  ChaptersResponseSchema,
  isSequentialVersePagination,
  VERSES_PER_PAGE,
  VersesResponseSchema,
} from '../../../packages/api-contracts/src/quran-reading.ts'

export const englishTranslation = {
  id: 85,
  name: 'M.A.S. Abdel Haleem',
} as const

const ProviderChaptersSchema = z.object({
  chapters: z.array(
    z.object({
      id: z.number(),
      name_simple: z.string(),
      name_arabic: z.string(),
      translated_name: z.object({ name: z.string() }),
      verses_count: z.number(),
      revelation_place: z.enum(['makkah', 'madinah']),
    }),
  ),
})

export function mapChapters(payload: unknown) {
  const provider = ProviderChaptersSchema.parse(payload)
  return ChaptersResponseSchema.parse({
    chapters: provider.chapters.map((chapter) => ({
      id: chapter.id,
      name: chapter.name_simple,
      arabic: chapter.name_arabic,
      meaning: chapter.translated_name.name,
      verses: chapter.verses_count,
      place: chapter.revelation_place === 'makkah' ? 'Meccan' : 'Medinan',
    })),
  })
}

const ProviderVersesSchema = z.object({
  verses: z.array(
    z.object({
      verse_key: z.string().optional(),
      verse_number: z.number(),
      text_uthmani: z.string(),
      translations: z.array(
        z.object({ resource_id: z.number(), text: z.string() }),
      ),
      words: z.unknown().optional(),
    }),
  ),
  pagination: z.object({
    current_page: z.number().int().optional(),
    next_page: z.number().nullable(),
  }),
})

const ProviderWordTranslationSchema = z
  .object({
    text: z.string(),
    language_name: z.string(),
  })
  .nullish()

const ProviderWordSchema = z.object({
  position: z.number().int().positive(),
  text_uthmani: z.string().trim().min(1),
  char_type_name: z.enum(['word', 'end']),
  translation: ProviderWordTranslationSchema.catch(null),
  transliteration: z.object({ text: z.string() }).nullish().catch(null),
})
const ProviderWordsSchema = z.array(ProviderWordSchema).min(1)
const DirectProviderWordsSchema = z
  .array(
    ProviderWordSchema.extend({ translation: ProviderWordTranslationSchema }),
  )
  .min(1)
  .max(999)

function mapWords(
  payload: unknown,
  chapter: number,
  verse: number,
  direct = false,
) {
  const parsed = (
    direct ? DirectProviderWordsSchema : ProviderWordsSchema
  ).safeParse(payload)
  if (!parsed.success) return undefined
  const records = parsed.data.sort((a, b) => a.position - b.position)
  if (
    !records.every(
      (word, index) =>
        word.position === index + 1 &&
        (word.char_type_name !== 'end' || index === records.length - 1),
    )
  )
    return undefined
  return records
    .filter((word) => word.char_type_name === 'word')
    .map((word) => ({
      chapter,
      verse,
      position: word.position,
      arabic: word.text_uthmani,
      meaning:
        word.translation?.language_name.toLowerCase() === 'english'
          ? word.translation.text.trim() || null
          : null,
      transliteration: word.transliteration?.text.trim() || null,
    }))
}

export function mapVerses(payload: unknown, page: number, chapter: number) {
  const provider = ProviderVersesSchema.parse(payload)
  const { current_page, next_page } = provider.pagination

  if (
    provider.verses.some(
      ({ verse_key, verse_number }) =>
        Math.ceil(verse_number / VERSES_PER_PAGE) !== page ||
        (verse_key !== undefined && verse_key !== `${chapter}:${verse_number}`),
    )
  )
    throw new Error('Verse identity mismatch')

  if (
    (current_page !== undefined && current_page !== page) ||
    !isSequentialVersePagination(page, next_page)
  ) {
    throw new Error('Unexpected provider pagination')
  }

  return VersesResponseSchema.parse({
    verses: provider.verses.map((verse) => ({
      number: verse.verse_number,
      arabic: verse.text_uthmani,
      translationHtml: verse.translations.find(
        (translation) => translation.resource_id === englishTranslation.id,
      )?.text,
      words: mapWords(verse.words, chapter, verse.verse_number),
    })),
    translationName: englishTranslation.name,
    nextPage: next_page,
  })
}

const ProviderWordVerseSchema = z.object({
  verse: z.object({
    verse_key: z.string(),
    verse_number: z.number().int(),
    words: z.unknown(),
  }),
})

export class InvalidWordOccurrence extends Error {}

export function mapWordDetails(
  payload: unknown,
  reference: WordReference &
    Pick<z.output<typeof WordOccurrenceQuerySchema>, 'arabic'>,
) {
  const { chapter, verse, position, arabic } = reference
  const record = ProviderWordVerseSchema.parse(payload).verse
  if (
    record.verse_key !== `${chapter}:${verse}` ||
    record.verse_number !== verse
  )
    throw new InvalidWordOccurrence()
  const words = mapWords(record.words, chapter, verse, true)
  if (!words?.length) throw new Error('Invalid provider word sequence')
  const word = words[position - 1]
  if (
    !word ||
    (arabic !== undefined &&
      arabic.normalize('NFC') !== word.arabic.normalize('NFC'))
  )
    throw new InvalidWordOccurrence()
  return word
}
