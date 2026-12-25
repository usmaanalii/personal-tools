import { studyLinksClassName, studyControlClassName } from './study-styles'
import { useId, useRef, useState } from 'react'
import { normalizeArabic } from '../src/features/quran/normalize-arabic'
import { StudyButton } from './study-button'
import type { StudyEntry } from './study-fixtures'

export function StudyIndex({
  entries,
  onOpen,
  onCapture,
  onImport,
}: {
  readonly entries: readonly StudyEntry[]
  readonly onOpen: (entry: StudyEntry, button: HTMLButtonElement) => void
  readonly onCapture: () => void
  readonly onImport: () => void
}) {
  const searchId = useId()
  const searchInput = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const searchWords = normalizeArabic(query.toLowerCase()).split(/\s+/)
  const results = entries.filter((entry) => {
    const searchableText = normalizeArabic(
      [entry.title, entry.occurrence?.passage, ...(entry.searchTerms ?? [])]
        .join(' ')
        .toLowerCase(),
    )

    return searchWords.every((word) => searchableText.includes(word))
  })

  return (
    <>
      <label
        className="grid w-[min(100%,32rem)] gap-2 [&_span]:font-[650]"
        htmlFor={searchId}
      >
        <span>Search learning</span>
        <input
          className={`${studyControlClassName} w-full`}
          ref={searchInput}
          id={searchId}
          type="search"
          dir="auto"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {query && (
        <StudyButton
          icon="reset"
          variant="ghost"
          onClick={() => {
            searchInput.current?.focus()
            setQuery('')
          }}
        >
          Reset search
        </StudyButton>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <StudyButton icon="add" variant="ghost" onClick={onCapture}>
          New question
        </StudyButton>
        <StudyButton icon="add" variant="ghost" onClick={onImport}>
          Import a structured answer
        </StudyButton>
      </div>
      {results.length === 0 && <p role="status">No matching learning</p>}
      <ul className={studyLinksClassName}>
        {results.map((entry) => (
          <li key={entry.id}>
            <StudyButton
              variant="outline"
              onClick={(event) => onOpen(entry, event.currentTarget)}
            >
              <bdi lang="ar" dir="auto">
                {entry.title}
              </bdi>
            </StudyButton>
            <small>
              <bdi>{entry.occurrence?.passage ?? 'Unlinked'}</bdi>
            </small>
          </li>
        ))}
      </ul>
    </>
  )
}
