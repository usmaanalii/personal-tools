import { IconButton } from '@scratch-pages/ui'
import type { Ref } from 'react'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import type { Ayah, Chapter } from '../src/features/quran/quran-api'
import { StudyQuestions } from '../src/features/study/study-questions'
import { VerseWords } from './verse-words'

type VerseViewProps = {
  readonly verse: Ayah
  readonly chapter: Pick<Chapter, 'id' | 'name'>
  readonly active: boolean
  readonly saved: boolean
  readonly onBookmark: () => void
  readonly bookmarkRef?: Ref<HTMLButtonElement> | undefined
  readonly verseRef?: Ref<HTMLElement> | undefined
  readonly onActivate: () => void
  readonly selectedWord: QuranWord | undefined
  readonly onSelectWord: (word: QuranWord) => void
  readonly layout?: 'stacked' | 'parallel'
}

export function VerseView({
  verse,
  chapter,
  active,
  saved,
  onBookmark,
  bookmarkRef,
  verseRef,
  onActivate,
  selectedWord,
  onSelectWord,
  layout = 'stacked',
}: VerseViewProps) {
  const parallel = layout === 'parallel'
  return (
    <article
      ref={verseRef}
      tabIndex={-1}
      className={`scroll-mt-6 rounded-ui-control border-0 border-b border-solid border-ui-border p-3 transition-colors duration-(--theme-motion-fast) ${active ? 'bg-ui-background' : ''} ${parallel ? 'md:grid md:grid-cols-2 md:items-start md:gap-x-8' : ''}`}
    >
      <div
        className={`verse-toolbar flex flex-wrap items-center justify-between gap-2 ${parallel ? 'md:col-span-2' : ''}`}
      >
        <span className="font-ui-body text-sm font-semibold text-ui-muted">
          <span aria-hidden="true">۞ </span>
          {chapter.id}:{verse.number}
        </span>

        <div className="flex gap-2">
          <IconButton icon="play" label="Audio coming soon" disabled />

          <IconButton
            icon="bookmark"
            label={`Bookmark verse ${verse.number}`}
            ref={bookmarkRef}
            aria-pressed={saved}
            onClick={(event) => {
              event.stopPropagation()
              onBookmark()
              onActivate()
            }}
          />

          <StudyQuestions surah={chapter.id} aayah={verse.number} />

          <IconButton
            icon="more"
            label="More verse actions"
            onClick={(event) => {
              event.stopPropagation()
              onActivate()
            }}
          />
        </div>
      </div>

      <VerseWords
        verse={verse}
        selectedWord={selectedWord}
        onSelectWord={onSelectWord}
        className={parallel ? 'md:col-start-2 md:row-start-2' : ''}
      />

      <p
        className={`translation m-0 font-ui-body text-base leading-[1.7] text-ui-muted wrap-anywhere ${parallel ? 'md:col-start-1 md:row-start-2' : ''}`}
      >
        {verse.translation}
      </p>
    </article>
  )
}
