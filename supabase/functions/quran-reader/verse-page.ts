import {
  VersePageSchema,
  type VersesResponse,
} from '../../../packages/api-contracts/src/quran-reading.ts'
import type { VerseWordField } from '../../../packages/api-contracts/src/quran-word-details.ts'
import { readTranslationText } from './translation-text.ts'

export function buildVersePage(
  chapter: number,
  { verses, translationName, nextPage }: VersesResponse,
  include: readonly VerseWordField[] | undefined,
) {
  return VersePageSchema.parse({
    chapter,
    items: verses.map(({ number, arabic, translationHtml, words }) => ({
      number,
      arabic,
      translation: readTranslationText(translationHtml),
      ...(include && words && { words }),
    })),
    translationName,
    nextPage,
  })
}
