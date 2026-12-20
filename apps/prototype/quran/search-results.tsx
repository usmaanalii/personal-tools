import { verseArabicClassName } from '../src/features/quran/arabic-presentation'
import { Fragment, useRef } from 'react'
import { Button } from '@scratch-pages/ui'
import type {
  SearchResponse,
  SearchResult,
} from '@scratch-pages/api-contracts/quran-search'
import { readTranslationText } from '../src/features/quran/translation-text'

function renderArabic({ arabic, arabicMatches }: SearchResult) {
  if (!arabicMatches?.length) return arabic

  return (
    <>
      {arabicMatches.map(({ start, end }, index) => (
        <Fragment key={start}>
          {arabic.slice(arabicMatches[index - 1]?.end ?? 0, start)}
          <mark className="bg-ui-primary/20 text-inherit">
            {arabic.slice(start, end)}
          </mark>
        </Fragment>
      ))}
      {arabic.slice(arabicMatches.at(-1)?.end)}
    </>
  )
}

type ResultsState =
  | { status: 'loading' }
  | { status: 'error' }
  | Extract<SearchResponse, { status: 'ready' }>

function getStatus(state: ResultsState) {
  if (state.status === 'loading') return 'Searching…'
  if (state.status === 'error') return ''

  const total = state.coverage === 'complete' ? state.matchingAyahs : undefined
  const coverage =
    state.coverage === 'unknown' ? 'Search coverage could not be verified.' : ''

  if (total === 0 && state.results.length === 0 && !state.nextPage)
    return 'No matching ayat.'
  if (total !== undefined && total > 0)
    return `${total} matching ${total === 1 ? 'aayah' : 'ayat'}`
  if (state.results.length > 0) return coverage

  return [
    'No matches on this page.',
    coverage,
    state.nextPage ? 'Continue to the next page.' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export function SearchResults({
  state,
  onSelect,
  onRetry,
  onNextPage,
  getVerseHref,
}: {
  state: ResultsState
  onSelect: (chapter: number, verse: number) => void
  onRetry: () => void
  onNextPage: (page: string) => void
  getVerseHref?:
    | ((chapter: number, verse: number) => string | undefined)
    | undefined
}) {
  const results = useRef<HTMLElement>(null)
  const status = getStatus(state)
  const nextPage = state.status === 'ready' ? state.nextPage : null

  return (
    <section
      ref={results}
      tabIndex={-1}
      aria-label="Search results"
      className="mt-4 space-y-3 focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus"
    >
      <p role="status" className={status ? undefined : 'sr-only'}>
        {status}
      </p>
      {state.status === 'error' && (
        <>
          <p role="alert">Search is temporarily unavailable.</p>
          <Button onClick={onRetry}>Retry search</Button>
        </>
      )}
      {state.status === 'ready' &&
        state.results.map((result) => {
          const content = (
            <>
              <span className="block font-semibold">
                {result.chapterName} {result.chapter}:{result.verse}
              </span>
              <span
                className={`${verseArabicClassName} block wrap-anywhere`}
                lang="ar"
                dir="rtl"
                translate="no"
              >
                {renderArabic(result)}
              </span>
              <span className="block wrap-anywhere">
                {readTranslationText(result.translation)}
              </span>
              <span className="mt-2 block text-sm text-ui-muted">
                {result.translationName}
              </span>
            </>
          )
          const className =
            'block min-h-11 w-full rounded-ui-control border border-solid border-ui-border bg-ui-surface p-4 text-left text-ui-foreground no-underline hover:border-ui-primary focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus'
          const href = getVerseHref?.(result.chapter, result.verse)
          if (href)
            return (
              <a
                key={`${result.chapter}:${result.verse}`}
                className={className}
                href={href}
              >
                {content}
              </a>
            )
          return (
            <button
              className={className}
              type="button"
              key={`${result.chapter}:${result.verse}`}
              onClick={() => onSelect(result.chapter, result.verse)}
            >
              {content}
            </button>
          )
        })}
      {nextPage && (
        <Button
          onClick={() => {
            results.current?.focus({ preventScroll: true })
            results.current?.scrollIntoView({ block: 'start' })
            onNextPage(nextPage)
          }}
        >
          Next results
        </Button>
      )}
    </section>
  )
}
