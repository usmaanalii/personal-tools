import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { Button, Input } from '@scratch-pages/ui'
import { type ReactNode, useId, useRef } from 'react'
import { surahNames } from '../../src/features/mushaf/surah-names'
import { getLibraryOrigin } from './library-origin'
import {
  getOriginSurah,
  getSearchResults,
  maxQueryLength,
  useLibrarySearch,
} from './library-search'

export function LibraryResults({
  entries,
  pending,
  onRemove,
  children,
}: {
  readonly entries: readonly VocabularyLibraryEntry[]
  readonly pending: boolean
  readonly onRemove: (
    entry: VocabularyLibraryEntry,
    button: HTMLButtonElement,
  ) => void
  readonly children?: ReactNode
}) {
  const { search, updateSearch, clearSearch } = useLibrarySearch()
  const searchInput = useRef<HTMLInputElement>(null)
  const searchId = useId()

  const results = getSearchResults(entries, search)
  const activeFilters =
    search.sort !== 'recent' || search.surah !== undefined || search.group
  const originSurahs = entries.map(getOriginSurah)
  const surahs = [
    ...new Set(search.surah ? [...originSurahs, search.surah] : originSurahs),
  ].sort((first, second) => first - second)

  return (
    <div className="grid w-full gap-4">
      <p role="status" className="m-0 text-sm text-ui-muted">
        {entries.length} learned {entries.length === 1 ? 'word' : 'words'}
      </p>
      {children}
      {entries.length === 0 ? (
        <p className="m-0">
          No learned words yet. In the reader, open a word and choose Mark as
          known.
        </p>
      ) : (
        <>
          <label
            htmlFor={searchId}
            className="grid gap-1 text-sm font-semibold"
          >
            Search learned words
            <Input
              id={searchId}
              ref={searchInput}
              type="search"
              dir="auto"
              maxLength={maxQueryLength}
              value={search.query}
              onChange={(event) =>
                updateSearch({ ...search, query: event.currentTarget.value })
              }
            />
          </label>
          <details className="rounded-ui-control border border-ui-border bg-ui-surface px-3">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-3 focus-visible:outline-ui-focus">
              Sort and filter{activeFilters ? ' (active)' : ''}
            </summary>
            <div className="grid gap-3 pb-3 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                Sort by
                <select
                  className={selectClassName}
                  value={search.sort}
                  onChange={({ currentTarget }) => {
                    const sort = currentTarget.value
                    if (
                      sort === 'recent' ||
                      sort === 'oldest' ||
                      sort === 'arabic'
                    )
                      updateSearch({ ...search, sort })
                  }}
                >
                  <option value="recent">Most recent</option>
                  <option value="oldest">Oldest first</option>
                  <option value="arabic">Arabic alphabetical</option>
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                Original Surah
                <select
                  className={selectClassName}
                  value={search.surah ?? ''}
                  onChange={({ currentTarget }) =>
                    updateSearch({
                      ...search,
                      surah: Number(currentTarget.value) || undefined,
                    })
                  }
                >
                  <option value="">All Surahs</option>
                  {surahs.map((surah) => (
                    <option key={surah} value={surah} lang="ar" dir="rtl">
                      {surahNames[surah - 1]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-ui-primary focus-visible:outline-3 focus-visible:outline-ui-focus"
                  checked={search.group}
                  onChange={({ currentTarget }) =>
                    updateSearch({ ...search, group: currentTarget.checked })
                  }
                />
                Group by original Surah
              </label>
            </div>
          </details>
          {(search.query || activeFilters) && (
            <Button
              variant="outline"
              className="justify-self-start"
              onClick={() => {
                searchInput.current?.focus()
                clearSearch()
              }}
            >
              Clear search and filters
            </Button>
          )}
          {results.length === 0 && (
            <p role="status">No words match your search or filters.</p>
          )}
          {results.length > 0 && !search.group && (
            <EntryList
              entries={results}
              pending={pending}
              onRemove={onRemove}
            />
          )}
          {search.group &&
            surahs.map((surah) => {
              const group = results.filter(
                (entry) => getOriginSurah(entry) === surah,
              )

              if (group.length === 0) return null

              const labelId = `library-surah-${surah}`

              return (
                <section key={surah} className="grid gap-1">
                  <h2
                    id={labelId}
                    lang="ar"
                    dir="rtl"
                    className="m-0 justify-self-start text-xl"
                  >
                    {surahNames[surah - 1]}
                  </h2>
                  <EntryList
                    labelledBy={labelId}
                    entries={group}
                    pending={pending}
                    onRemove={onRemove}
                  />
                </section>
              )
            })}
        </>
      )}
    </div>
  )
}

const selectClassName =
  'min-h-11 w-full rounded-ui-control border border-ui-border bg-ui-surface px-2 text-ui-foreground focus-visible:outline-3 focus-visible:outline-ui-focus'

export function getRemoveButtonId(occurrence: string) {
  return `remove-learned-${occurrence}`
}

function EntryList({
  entries,
  labelledBy,
  pending,
  onRemove,
}: {
  readonly entries: readonly VocabularyLibraryEntry[]
  readonly labelledBy?: string
  readonly pending: boolean
  readonly onRemove: (
    entry: VocabularyLibraryEntry,
    button: HTMLButtonElement,
  ) => void
}) {
  return (
    <ul
      // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics when list-style is none.
      role="list"
      aria-labelledby={labelledBy}
      className="m-0 list-none divide-y divide-ui-border border-y border-ui-border p-0"
    >
      {entries.map((entry) => {
        const origin = getLibraryOrigin(entry.occurrence)

        return (
          <li
            key={entry.identityKey}
            className="grid gap-x-4 gap-y-1 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
              <bdi lang="ar" dir="rtl" className="text-2xl leading-relaxed">
                {entry.identityKey}
              </bdi>
              <span lang="en" dir="ltr" className="wrap-anywhere">
                {entry.meaning ?? 'Meaning unavailable'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <a
                href={origin.href}
                aria-label={`Original word at ${origin.verse}, page ${origin.page}`}
                className="inline-flex min-h-11 items-center text-sm text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
              >
                <bdi>
                  {origin.verse}, page {origin.page}
                </bdi>
              </a>
              <Button
                id={getRemoveButtonId(entry.occurrence)}
                variant="ghost"
                size="compact"
                className="motion-reduce:transition-none"
                aria-label={`Remove from known words: ${entry.meaning ?? entry.identityKey}, ${entry.occurrence}`}
                aria-disabled={pending}
                onClick={(event) => onRemove(entry, event.currentTarget)}
              >
                Remove
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
