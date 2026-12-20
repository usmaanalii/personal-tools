import {
  ChapterBrowser,
  ChapterRequestStatus,
} from '../../quran/chapter-browser'
import { ChapterLink } from '../../quran/chapter-list'
import { getLibraryOrigin } from '../library/library-origin'
import { vocabularyReaderPath } from '../paths'
import { useChapters } from '../../quran/use-reader'
import { prototypeShellClassName } from '../../src/app/prototype-shell'
import { AccountLink, Input } from '@scratch-pages/ui'
import { useId, useState } from 'react'

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export default function Surahs() {
  const { state, retry } = useChapters()
  const [query, setQuery] = useState('')
  const searchId = useId()
  const visibleChapters =
    state.status === 'ready'
      ? state.chapters
          .filter((chapter) =>
            normalizeSearch(
              `${chapter.id} ${chapter.name} ${chapter.arabic}`,
            ).includes(normalizeSearch(query)),
          )
          .sort((first, second) => first.id - second.id)
      : []

  return (
    <main
      className={`${prototypeShellClassName} mx-auto max-w-2xl px-4 py-8 font-ui-body text-ui-foreground`}
    >
      <div className="mb-4">
        <AccountLink href={vocabularyReaderPath} variant="outline">
          Back to reader
        </AccountLink>
      </div>
      {state.status === 'loading' && (
        <ChapterRequestStatus message="Loading chapters…" />
      )}
      {state.status === 'error' && (
        <ChapterRequestStatus message={state.message} failed onRetry={retry} />
      )}
      {state.status === 'ready' && (
        <ChapterBrowser
          total={visibleChapters.length}
          search={
            <label htmlFor={searchId}>
              Search chapters
              <Input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          }
        >
          {visibleChapters.length === 0 && (
            <p role="status">
              No chapters match this search. Try another search.
            </p>
          )}
          {visibleChapters.map((chapter) => {
            const start = `${chapter.id}:1:1`
            const { page } = getLibraryOrigin(start)
            const search = new URLSearchParams({ page: String(page), start })
            return (
              <ChapterLink
                key={chapter.id}
                chapter={chapter}
                href={`${vocabularyReaderPath}?${search}`}
              />
            )
          })}
        </ChapterBrowser>
      )}
    </main>
  )
}
