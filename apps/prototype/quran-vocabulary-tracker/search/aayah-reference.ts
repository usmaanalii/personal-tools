import type { Chapter } from '../../src/features/quran/quran-api'
import { surahNames } from '../../src/features/mushaf/surah-names'

export function getAayahRangeError(
  chapter: number,
  chapters: readonly Chapter[],
) {
  const surah = chapters.find(({ id }) => id === chapter)

  return surah
    ? `Surah ${surah.id} has aayahs 1–${surah.verses}.`
    : `Enter a Surah from 1 to ${surahNames.length} and an aayah, such as 1:3.`
}
