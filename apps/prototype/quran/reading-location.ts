import { VERSES_PER_PAGE } from '@scratch-pages/api-contracts/quran-reading'

export function getVersePage(verseNumber: number) {
  return Math.ceil(verseNumber / VERSES_PER_PAGE)
}
