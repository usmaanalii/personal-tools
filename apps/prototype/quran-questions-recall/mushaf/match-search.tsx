import { Button, IconButton, Input } from '@scratch-pages/ui'
import { SearchQuerySchema } from '@scratch-pages/api-contracts/quran-search'
import { readableArabic } from '@prototype/src/features/mushaf/mushaf-source'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { arabicFontClassName } from '@prototype/src/features/quran/arabic-presentation'
import {
  firstSuggestedSurah,
  focusSuggestion,
  type SearchScope,
  suggestionLimit,
} from '../study-similar-passages'
import type { getWordMatches } from '../study-passage-index'

export type WordMatch = ReturnType<typeof getWordMatches>[number]
const initialLimits = { all: suggestionLimit, focused: suggestionLimit }

function revealActions(element: HTMLDivElement | null) {
  element?.scrollIntoView?.({ block: 'nearest' })
}

export function MatchSearch({
  initialQuery,
  initialMatches,
  search,
  visible,
  renderActions,
}: {
  readonly initialQuery: string
  readonly initialMatches: readonly WordMatch[]
  readonly search: (query: string) => readonly WordMatch[]
  readonly visible: boolean
  readonly renderActions: (match: WordMatch) => ReactNode
}) {
  const [query, setQuery] = useState(initialQuery)
  const [invalid, setInvalid] = useState(false)
  const [results, setResults] = useState<readonly WordMatch[] | undefined>(
    initialMatches,
  )
  const [selected, setSelected] = useState<WordMatch>()
  const [filters, setFilters] = useState(false)
  const [scope, setScope] = useState<SearchScope>('all')
  const [limits, setLimits] = useState(initialLimits)
  const [focusIndex, setFocusIndex] = useState<number>()
  const more = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const resultButton = useRef<HTMLButtonElement>(null)
  const id = useId()
  const matches = results?.filter(
    ({ passage }) => scope === 'all' || passage.surah >= firstSuggestedSurah,
  )
  const limit = limits[scope]

  useLayoutEffect(() => {
    if (visible) resultButton.current?.focus({ preventScroll: true })
  }, [visible])

  function changeQuery(value: string) {
    setQuery(value)
    setInvalid(false)
    setSelected(undefined)
    setResults(undefined)
    setLimits(initialLimits)
    setFocusIndex(undefined)
  }

  function resetSearch() {
    changeQuery('')
    setScope('all')
    setFilters(false)
    input.current?.focus()
  }

  return (
    <div
      hidden={!visible}
      className={visible ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
    >
      <form
        className="flex items-center gap-2 border-0 border-b border-solid border-ui-primary"
        onSubmit={(event) => {
          event.preventDefault()
          changeQuery(query)
          const phrase = SearchQuerySchema.shape.query.safeParse(query)

          if (!phrase.success || !readableArabic.test(phrase.data)) {
            setInvalid(true)
            input.current?.focus()
            return
          }

          setResults(search(phrase.data))
        }}
      >
        <IconButton
          icon="search"
          label="Search"
          type="submit"
          className="text-ui-primary!"
        />

        <Input
          ref={input}
          type="search"
          aria-label="Arabic phrase"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? id : undefined}
          dir="rtl"
          lang="ar"
          value={query}
          className="border-0! text-2xl! focus-visible:-outline-offset-2!"
          onChange={(event) => changeQuery(event.currentTarget.value)}
        />
      </form>

      {invalid && (
        <p id={id} role="alert">
          Enter an Arabic phrase.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm text-ui-muted">
        <Button
          icon="filter"
          size="compact"
          variant="ghost"
          className="text-ui-primary!"
          aria-expanded={filters}
          onClick={() => setFilters(!filters)}
        >
          Filters
        </Button>

        {(query || scope !== 'all') && (
          <Button
            variant="ghost"
            size="compact"
            className="text-ui-primary!"
            onClick={resetSearch}
          >
            Reset
          </Button>
        )}

        <span>
          {scope === 'all' ? 'Whole Qur’an' : 'Al-Isrāʾ through An-Nās'}
        </span>
      </div>

      {filters && (
        <Button
          variant="outline"
          onClick={() => {
            setScope(scope === 'all' ? 'focused' : 'all')
            setSelected(undefined)
            setFocusIndex(undefined)
          }}
        >
          {scope === 'all'
            ? 'Limit search to Al-Isrāʾ through An-Nās'
            : 'Search the whole Qur’an'}
        </Button>
      )}

      {matches && (
        <p role="status" className="my-1 text-sm text-ui-muted">
          {matches.length
            ? `Showing ${Math.min(limit, matches.length)} of ${matches.length} matches`
            : 'No other matches in this range.'}
        </p>
      )}

      {matches && matches.length > 0 && (
        <ul
          key={scope}
          aria-label="All matches"
          className="m-0 list-none overflow-auto p-0"
        >
          {matches.slice(0, limit).map((item, position) => {
            const { words, offset, end, label } = item
            const nextResult =
              focusIndex === position ? focusSuggestion : undefined
            const expanded = selected === item

            return (
              <li key={label}>
                <Button
                  ref={expanded ? resultButton : nextResult}
                  aria-label={label}
                  aria-describedby={`${id}-${position}`}
                  variant="ghost"
                  className="w-full flex-col items-end! rounded-none! px-2! text-ui-primary! focus-visible:-outline-offset-3!"
                  aria-expanded={expanded}
                  onClick={() => {
                    setFocusIndex(undefined)
                    setSelected(expanded ? undefined : item)
                  }}
                >
                  <span
                    id={`${id}-${position}`}
                    lang="ar"
                    dir="rtl"
                    className={`${arabicFontClassName} text-right text-2xl leading-loose text-ui-foreground`}
                  >
                    {words.slice(Math.max(0, offset - 3), offset).join(' ')}{' '}
                    <mark className="bg-orange-200/60 text-ui-foreground underline decoration-ui-primary underline-offset-8">
                      {words.slice(offset, end).join(' ')}
                    </mark>{' '}
                    {words.slice(end, end + 3).join(' ')}
                  </span>

                  <bdi className="font-serif text-sm tabular-nums">{label}</bdi>
                </Button>

                {expanded && (
                  <div
                    ref={revealActions}
                    className="flex min-h-12 items-center justify-end"
                  >
                    {renderActions(item)}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {matches && matches.length > limit && (
        <Button
          variant="ghost"
          icon="more"
          ref={more}
          className="text-ui-primary!"
          onClick={() => {
            setFocusIndex(
              document.activeElement === more.current ? limit : undefined,
            )
            setLimits({ ...limits, [scope]: limit + suggestionLimit })
          }}
        >
          Show more passages
        </Button>
      )}
    </div>
  )
}
