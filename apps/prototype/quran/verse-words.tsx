import {
  ayahMarkClassName,
  quranWordClassName,
  verseArabicClassName,
} from '../src/features/quran/arabic-presentation'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'
import type { Ayah } from '../src/features/quran/quran-api'
import {
  describeWordAvailability,
  WordAvailabilityCircles,
} from '../src/features/word-availability'

export function VerseWords({
  verse,
  selectedWord,
  onSelectWord,
  className = '',
}: {
  readonly verse: Ayah
  readonly selectedWord: QuranWord | undefined
  readonly onSelectWord: (word: QuranWord) => void
  readonly className?: string
}) {
  return (
    <p
      className={`${verseArabicClassName} ${className}`}
      translate="no"
      lang="ar"
      dir="rtl"
    >
      {verse.words
        ? verse.words.map((item) => {
            const reference = occurrenceKey(item)
            const descriptionId = `reader-word-sources-${reference}`
            return (
              <span key={item.position}>
                <button
                  type="button"
                  className={`${quranWordClassName} cursor-pointer pb-[10px]`}
                  id={`reader-word-${reference}`}
                  aria-label={`${item.arabic} · ${reference}`}
                  aria-describedby={descriptionId}
                  aria-haspopup="dialog"
                  aria-pressed={
                    selectedWord !== undefined &&
                    occurrenceKey(selectedWord) === reference
                  }
                  onClick={() => onSelectWord(item)}
                >
                  {item.arabic}

                  <WordAvailabilityCircles availability={item.availability} />
                </button>{' '}
                <span id={descriptionId} lang="en" hidden>
                  {describeWordAvailability(item.availability)}
                </span>
              </span>
            )
          })
        : verse.arabic}

      <span className={ayahMarkClassName}>۝{verse.number}</span>
    </p>
  )
}
