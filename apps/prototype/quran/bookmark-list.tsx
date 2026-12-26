import { ChapterChoice } from './chapter-list'
import type { Chapter } from '../src/features/quran/quran-api'
import type { SavedVerse } from './use-reader-bookmarks'

export function BookmarkList({
  chapters,
  savedChapters,
  savedVerses,
  onOpenChapter,
  onOpenVerse,
}: {
  chapters: readonly Chapter[]
  savedChapters: readonly Chapter[]
  savedVerses: readonly SavedVerse[]
  onOpenChapter: (id: number) => void
  onOpenVerse: (chapterId: number, verseNumber: number) => void
}) {
  return (
    <>
      {savedChapters.map((chapter) => (
        <ChapterChoice
          key={chapter.id}
          chapter={chapter}
          selected={false}
          onSelect={onOpenChapter}
        />
      ))}

      {savedVerses.map((item) => {
        const chapter = chapters.find(
          (chapter) => chapter.id === item.chapterId,
        )
        if (!chapter) return null
        return (
          <button
            type="button"
            key={`${item.chapterId}:${item.verseNumber}`}
            aria-label={`${chapter.name} ${item.chapterId}:${item.verseNumber}`}
            onClick={() => onOpenVerse(item.chapterId, item.verseNumber)}
            className="block min-h-11 w-full cursor-pointer rounded-ui-control border-0 border-b border-solid border-ui-border bg-transparent p-4 text-left font-ui-body text-ui-foreground hover:bg-ui-background focus-visible:outline-3 focus-visible:outline-solid focus-visible:-outline-offset-3 focus-visible:outline-ui-focus"
          >
            <span className="block text-base font-semibold wrap-anywhere">
              {chapter.name} {item.chapterId}:{item.verseNumber}
            </span>

            <span className="mt-2 block text-sm leading-relaxed wrap-anywhere text-ui-muted">
              {item.translation}
            </span>
          </button>
        )
      })}

      {savedChapters.length === 0 && savedVerses.length === 0 && (
        <p className="m-0 p-6 text-sm leading-relaxed text-ui-muted">
          Your saved verses will find a home here.
        </p>
      )}
    </>
  )
}
