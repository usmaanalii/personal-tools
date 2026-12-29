import {
  type VocabularyLibraryEntry,
  type VocabularyLibrarySearchPage,
  vocabularyLibraryQueryLength as maxQueryLength,
  vocabularyLibraryRootLength as maxRootLength,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { Button, Input } from '@scratch-pages/ui'
import { type ReactNode, useId, useRef } from 'react'
import { surahNames } from '../../src/features/mushaf/surah-names'
import { StudyQuestions } from '../../src/features/study/study-questions'
import { ReviewPick } from '../review/library-review'
import { LibraryLoading } from './library-feedback'
import { getLibraryOrigin } from './library-origin'
import { useReadingEdition } from '../../src/app/reading-settings'
import {
  getGrammarMatchingSource,
  getGrammarType,
  getRootFilter,
  type useLibrarySearch,
} from './library-search'

const libraryViews = [
  { label: 'Recent', group: undefined },
  { label: 'By surah', group: 'surah' },
  { label: 'By root', group: 'root' },
] as const

export function LibraryResults({
  items,
  page,
  searchControls,
  pending,
  loading,
  onRemove,
  children,
}: {
  readonly items:
    | readonly VocabularyLibrarySearchPage['items'][number][]
    | undefined
  readonly page: VocabularyLibrarySearchPage | undefined
  readonly loading?: boolean
  readonly searchControls: ReturnType<typeof useLibrarySearch>
  readonly pending: boolean
  readonly onRemove: (
    entry: VocabularyLibraryEntry,
    button: HTMLButtonElement,
  ) => void
  readonly children?: ReactNode
}) {
  const { search, updateSearch, clearSearch } = searchControls
  const searchInput = useRef<HTMLInputElement>(null)
  const searchId = useId()
  const rootId = useId()
  const rootHelpId = useId()

  const { totalLearned, chapters = [], hasUnavailableAnnotations } = page ?? {}
  const root = getRootFilter(search.root)
  const invalidRoot = Boolean(search.root.trim() && !root)
  const linguisticFilter = Boolean(search.grammar || root)
  const activeFilters =
    search.sort !== 'recent' ||
    search.surah !== undefined ||
    search.group ||
    search.grammarMatchingSource === 'qul' ||
    linguisticFilter
  const canReset = Boolean(search.query || activeFilters || search.root)
  const resetSpacing = canReset ? ' pe-20' : ''
  const filterLabel = activeFilters
    ? 'Sort and filter (active)'
    : 'Sort and filter'
  const rootDescription = invalidRoot ? rootHelpId : undefined
  const surahs = [
    ...new Set(search.surah ? [...chapters, search.surah] : chapters),
  ].sort((first, second) => first - second)
  const groups = getGroups(items ?? [])

  return (
    <div className="grid w-full gap-4">
      {totalLearned !== undefined && (
        <p role="status" className="m-0 text-sm text-ui-muted">
          {totalLearned} learned {totalLearned === 1 ? 'word' : 'words'}
        </p>
      )}

      {children}

      {totalLearned === 0 ? (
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
                className={`min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-3 focus-visible:outline-ui-focus${resetSpacing}`}
              >
                {filterLabel}
              </summary>

              <div className="grid gap-3 pb-3 sm:grid-cols-2">
                <label className="grid min-w-0 gap-1 text-sm font-semibold">
                  Sort by
                  <select
                    className="ui-field w-full"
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
                    className="ui-field w-full"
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
                    className="ui-field w-full"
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
                    aria-describedby={rootDescription}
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

                <label className="grid min-w-0 gap-1 text-sm font-semibold">
                  Grammar matching
                  <select
                    className="ui-field w-full"
                    value={search.grammarMatchingSource}
                    onChange={({ currentTarget }) =>
                      updateSearch({
                        ...search,
                        grammarMatchingSource: getGrammarMatchingSource(
                          currentTarget.value,
                        ),
                      })
                    }
                  >
                    <option value="quran-com">Quran.com spelling</option>

                    <option value="qul">Printed spelling</option>
                  </select>
                </label>
              </div>
            </details>

            {canReset && (
              <Button
                variant="ghost"
                size="compact"
                icon="reset"
                className="absolute end-1 top-0.5"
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

          {items &&
            linguisticFilter &&
            search.group !== 'root' &&
            hasUnavailableAnnotations && (
              <p role="status">
                Some annotations are temporarily unavailable. Words with
                unavailable annotations are still shown.
              </p>
            )}

          {loading && <LibraryLoading />}

          {items?.length === 0 && (
            <p role="status">No words match your search or filters.</p>
          )}

          {items && items.length > 0 && groups.length === 0 && (
            <EntryList entries={items} pending={pending} onRemove={onRemove} />
          )}

          {groups.map(({ group, entries }) => {
            const labelId = `${searchId}-${group.key}`
            const arabic = group.kind === 'root' || group.kind === 'chapter'
            const label = getGroupLabel(group)

            return (
              <section
                key={group.key}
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

                  {group.kind !== 'chapter' && (
                    <span
                      dir="ltr"
                      className="shrink-0 text-sm text-ui-muted tabular-nums"
                    >
                      {group.total} {group.total === 1 ? 'word' : 'words'}
                    </span>
                  )}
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
        </>
      )}
    </div>
  )
}

type SearchEntry = VocabularyLibrarySearchPage['items'][number]
type LibraryGroup = NonNullable<SearchEntry['group']>

function getGroups(items: readonly SearchEntry[]) {
  const groups = new Map<
    string,
    { group: LibraryGroup; entries: SearchEntry[] }
  >()

  for (const entry of items) {
    if (!entry.group) continue

    const membership = groups.get(entry.group.key)
    if (membership) membership.entries.push(entry)
    else groups.set(entry.group.key, { group: entry.group, entries: [entry] })
  }

  return [...groups.values()]
}

function getGroupLabel(group: LibraryGroup) {
  switch (group.kind) {
    case 'chapter':
      return surahNames[group.chapter - 1]
    case 'root':
      return group.label
    case 'no-root':
      return 'No verified root'
    case 'unavailable':
      return 'Annotations temporarily unavailable'
  }
}

function EntryList({
  entries,
  labelledBy,
  pending,
  onRemove,
}: {
  readonly entries: readonly SearchEntry[]
  readonly labelledBy?: string
  readonly pending: boolean
  readonly onRemove: (
    entry: VocabularyLibraryEntry,
    button: HTMLButtonElement,
  ) => void
}) {
  const edition = useReadingEdition()

  return (
    <ul
      // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics when list-style is none.
      role="list"
      aria-labelledby={labelledBy}
      className="m-0 list-none divide-y divide-ui-border border-y border-ui-border p-0"
    >
      {entries.map((entry) => {
        const origin = getLibraryOrigin(entry.occurrence, edition)

        return (
          <li
            key={entry.identityKey}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-2"
          >
            <span
              lang="en"
              dir="ltr"
              className="min-w-0 wrap-anywhere font-semibold"
            >
              {entry.meaning ?? 'Meaning unavailable'}
            </span>

            <bdi
              lang="ar"
              dir="rtl"
              className="text-end text-2xl leading-relaxed"
            >
              {entry.identityKey}
            </bdi>

            <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-3">
              <a
                href={origin.href}
                data-learned-origin={entry.occurrence}
                data-learned-group={entry.group?.key}
                aria-label={`Original word at ${origin.verse}, page ${origin.page}`}
                className="inline-flex min-h-11 items-center text-sm text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
              >
                <bdi>
                  {origin.verse}, page {origin.page}
                </bdi>
              </a>

              <ReviewPick entry={entry} />

              <StudyQuestions occurrence={entry.occurrence} />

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
