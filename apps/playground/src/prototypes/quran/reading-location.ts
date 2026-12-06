import {
  VERSES_PER_PAGE,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran'

export function getVersePage(verseNumber: number) {
  return Math.ceil(verseNumber / VERSES_PER_PAGE)
}

export function occurrenceKey(
  word: Pick<QuranWord, 'chapter' | 'verse' | 'position'>,
) {
  return `${word.chapter}:${word.verse}:${word.position}`
}
