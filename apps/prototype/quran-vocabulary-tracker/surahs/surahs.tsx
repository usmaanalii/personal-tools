import { vocabularyTypeClassName } from '../vocabulary-type'
import { PrototypeTitleRow } from '../../src/app/prototype-layout'
import {
  ChapterBrowser,
  ChapterRequestStatus,
} from '@prototype/src/components/chapter-browser'
import { ChapterIndexLink } from './chapter-index-link'
import { getLibraryOrigin } from '../library/library-origin'
import { useReadingEdition } from '../../src/app/reading-settings'
import { vocabularyReaderPath } from '../paths'
import { useChapters } from '@prototype/src/features/quran/use-chapters'
import { prototypeShellClassName } from '../../src/app/prototype-shell'
import { AccountLink, Input } from '@scratch-pages/ui'
import { useId, useState } from 'react'

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export default function Surahs() {
  const chapters = useChapters()

  return (
    <main
      className={`${prototypeShellClassName} ${vocabularyTypeClassName} mx-auto max-w-2xl px-4 py-8 text-ui-foreground`}
    >
      <div className="mb-4">
        <PrototypeTitleRow>
          <AccountLink href={vocabularyReaderPath} variant="outline">
            Back to reader
          </AccountLink>
        </PrototypeTitleRow>
      </div>

      <ChapterIndex {...chapters} />
    </main>
  )
}

export function ChapterIndex({ state, retry }: ReturnType<typeof useChapters>) {
  const edition = useReadingEdition()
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
    <>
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
                dir="auto"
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
            const { page } = getLibraryOrigin(start, edition)
            const search = new URLSearchParams({ page: String(page), start })
            return (
              <ChapterIndexLink
                key={chapter.id}
                chapter={chapter}
                page={page}
                href={`${vocabularyReaderPath}?${search}`}
              />
            )
          })}
        </ChapterBrowser>
      )}
    </>
  )
}
