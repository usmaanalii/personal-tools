import { useState } from 'react'
import type { Ayah, Chapter } from '../src/features/quran/quran-api'

export type SavedVerse = {
  readonly chapterId: number
  readonly verseNumber: number
  readonly translation: string
}

export function useReaderBookmarks(
  chapters: readonly Chapter[],
  selectedChapterId: number,
) {
  const [savedChapterIds, setSavedChapterIds] = useState<readonly number[]>([])
  const [savedVerses, setSavedVerses] = useState<readonly SavedVerse[]>([])
  const matchesVerse = (bookmark: SavedVerse, verseNumber: number) =>
    bookmark.chapterId === selectedChapterId &&
    bookmark.verseNumber === verseNumber
  const isVerseSaved = (verseNumber: number) =>
    savedVerses.some((bookmark) => matchesVerse(bookmark, verseNumber))

  const toggleSavedVerse = (verse: Ayah) => {
    const { number: verseNumber, translation } = verse

    setSavedVerses((bookmarks) =>
      bookmarks.some((bookmark) => matchesVerse(bookmark, verseNumber))
        ? bookmarks.filter((bookmark) => !matchesVerse(bookmark, verseNumber))
        : [
            ...bookmarks,
            { chapterId: selectedChapterId, verseNumber, translation },
          ],
    )
  }

  return {
    bookmarked: savedChapterIds.includes(selectedChapterId),
    savedChapters: chapters.filter((item) => savedChapterIds.includes(item.id)),
    savedVerses,
    isVerseSaved,
    count: savedVerses.length + savedChapterIds.length,
    toggleSavedVerse,
    toggleChapterBookmark: () =>
      setSavedChapterIds((ids) =>
        ids.includes(selectedChapterId)
          ? ids.filter((id) => id !== selectedChapterId)
          : [...ids, selectedChapterId],
      ),
  }
}
