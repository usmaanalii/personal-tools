import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { Button, Input } from '@scratch-pages/ui'
import { type ReactNode, useId, useRef } from 'react'
import { surahNames } from '../../src/features/mushaf/surah-names'
import type { getWordGrammar } from '../../src/features/quran/quran-api'
import { getLibraryOrigin } from './library-origin'
import {
  getGrammarType,
  getRootGroups,
  getRoots,
  matchesGrammar,
  useLibraryGrammar,
} from './library-grammar'
import {
  getOriginSurah,
  getRootFilter,
  getSearchResults,
  maxQueryLength,
  maxRootLength,
  useLibrarySearch,
} from './library-search'

const libraryViews = [
  { label: 'Recent', group: undefined },
  { label: 'By surah', group: 'surah' },
  { label: 'By root', group: 'root' },
] as const

export function LibraryResults({
  entries,
  pending,
  onRemove,
  readGrammar,
  children,
}: {
  readonly entries: readonly VocabularyLibraryEntry[]
  readonly pending: boolean
  readonly onRemove: (
    entry: VocabularyLibraryEntry,
    button: HTMLButtonElement,
  ) => void
  readonly children?: ReactNode
  readonly readGrammar?: typeof getWordGrammar
}) {
  const { search, updateSearch, clearSearch } = useLibrarySearch()
  const searchInput = useRef<HTMLInputElement>(null)
  const searchId = useId()
  const rootId = useId()
  const rootHelpId = useId()

  const rootGrouping = search.group === 'root'
  const root = getRootFilter(search.root)
  const invalidRoot = Boolean(search.root.trim() && !root)
  const linguisticFilter = Boolean(search.grammar || root)
  const annotationsRequested =
    entries.length > 0 && (linguisticFilter || rootGrouping)
  const grammar = useLibraryGrammar(entries, annotationsRequested, readGrammar)
  const results = getSearchResults(entries, search).filter((entry) => {
    const annotation = grammar?.get(entry.occurrence)

    if (!annotation || annotation.status === 'temporarily_unavailable')
      return true

    return (
      (!search.grammar || matchesGrammar(annotation, search.grammar)) &&
      (!root ||
        getRoots(annotation).some(
          (entryRoot) => getRootFilter(entryRoot) === root,
        ))
    )
  })
  const rootGroups =
    rootGrouping && grammar ? getRootGroups(results, grammar) : []
  const activeFilters =
    search.sort !== 'recent' ||
    search.surah !== undefined ||
    search.group ||
    linguisticFilter
  const canReset = Boolean(search.query || activeFilters || search.root)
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
          <fieldset className="m-0 grid min-w-0 grid-cols-3 gap-1 rounded-ui-control border-0 bg-ui-background p-1">
            <legend className="sr-only">Organise learned words</legend>
            {libraryViews.map(({ label, group }) => (
              <Button
                key={label}
                variant={search.group === group ? 'primary' : 'ghost'}
                size="compact"
                className="min-h-11"
                aria-pressed={search.group === group}
                onClick={() =>
                  updateSearch({
                    ...search,
                    group,
                    sort: group ? search.sort : 'recent',
                  })
                }
              >
                {label}
              </Button>
            ))}
          </fieldset>
          <div className="relative">
            <details className="rounded-ui-control border border-ui-border bg-ui-surface px-3">
              <summary
                className={`min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-3 focus-visible:outline-ui-focus${canReset ? ' pe-20' : ''}`}
              >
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
                <label className="grid min-w-0 gap-1 text-sm font-semibold">
                  Grammatical type
                  <select
                    className={selectClassName}
                    value={search.grammar ?? ''}
                    onChange={({ currentTarget }) =>
                      updateSearch({
                        ...search,
                        grammar: getGrammarType(currentTarget.value),
                      })
                    }
                  >
                    <option value="">All types</option>
                    <option value="noun">Noun</option>
                    <option value="verb">Verb</option>
                    <option value="particle">Particle</option>
                  </select>
                </label>
                <div className="grid min-w-0 gap-1 text-sm">
                  <label htmlFor={rootId} className="font-semibold">
                    Arabic root
                  </label>
                  <Input
                    id={rootId}
                    dir="rtl"
                    lang="ar"
                    placeholder="كتب"
                    aria-invalid={invalidRoot || undefined}
                    aria-describedby={invalidRoot ? rootHelpId : undefined}
                    maxLength={maxRootLength}
                    value={search.root}
                    onChange={({ currentTarget }) =>
                      updateSearch({
                        ...search,
                        root: currentTarget.value,
                      })
                    }
                  />
                  {invalidRoot && (
                    <span
                      id={rootHelpId}
                      role="status"
                      className="font-normal text-ui-muted"
                    >
                      Enter an Arabic root such as{' '}
                      <bdi lang="ar" dir="rtl">
                        كتب
                      </bdi>
                      .
                    </span>
                  )}
                </div>
              </div>
            </details>
            {canReset && (
              <Button
                variant="outline"
                size="compact"
                className="absolute end-1 top-0.5 min-h-11 px-3"
                aria-label="Reset search and filters"
                onClick={() => {
                  searchInput.current?.focus()
                  clearSearch()
                }}
              >
                Reset
              </Button>
            )}
          </div>
          {annotationsRequested && !grammar && (
            <p role="status">Loading linguistic annotations…</p>
          )}
          {linguisticFilter &&
            !rootGrouping &&
            results.some(
              ({ occurrence }) =>
                grammar?.get(occurrence)?.status === 'temporarily_unavailable',
            ) && (
              <p role="status">
                Some annotations are temporarily unavailable. Words with
                unavailable annotations are still shown.
              </p>
            )}
          {results.length === 0 && (
            <p role="status">No words match your search or filters.</p>
          )}
          {results.length > 0 &&
            search.group !== 'surah' &&
            rootGroups.length === 0 && (
              <EntryList
                entries={results}
                pending={pending}
                onRemove={onRemove}
              />
            )}
          {rootGroups.map(({ label, entries, arabic }) => {
            const labelId = `${searchId}-root-${label.replaceAll(' ', '-')}`

            return (
              <section
                key={label}
                aria-labelledby={labelId}
                className="grid gap-2 not-first:mt-2"
              >
                <header
                  dir={arabic ? 'rtl' : undefined}
                  className="flex items-baseline justify-between gap-3"
                >
                  <h2
                    id={labelId}
                    lang={arabic ? 'ar' : undefined}
                    className="m-0 text-xl"
                  >
                    {label}
                  </h2>
                  <span
                    dir="ltr"
                    className="shrink-0 text-sm text-ui-muted tabular-nums"
                  >
                    {entries.length} {entries.length === 1 ? 'word' : 'words'}
                  </span>
                </header>
                <EntryList
                  labelledBy={labelId}
                  entries={entries}
                  pending={pending}
                  onRemove={onRemove}
                />
              </section>
            )
          })}
          {search.group === 'surah' &&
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
                data-learned-occurrence={entry.occurrence}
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
