import { verseArabicClassName } from '../arabic-presentation'
import { Fragment, useRef, type ReactNode } from 'react'
import { Button, IconButton } from '@scratch-pages/ui'
import type {
  SearchResponse,
  SearchResult,
} from '@scratch-pages/api-contracts/quran-search'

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
  if (total === 1) return '1 matching aayah'
  if (total !== undefined && total > 0) return `${total} matching ayat`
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
  getResultPage,
  onRetryPartial,
  loadingPlaceholder,
  renderResult,
}: {
  loadingPlaceholder?: ReactNode
  renderResult?: (result: SearchResult) => ReactNode
  state: ResultsState
  onSelect: (chapter: number, verse: number, trigger: HTMLButtonElement) => void
  onRetry: () => void
  onNextPage: (page: string) => void
  getResultPage?: ((chapter: number, verse: number) => number) | undefined
  onRetryPartial?: (() => void) | undefined
  getVerseHref?:
    | ((chapter: number, verse: number) => string | undefined)
    | undefined
}) {
  const results = useRef<HTMLElement>(null)
  const status = getStatus(state)
  const loading = state.status === 'loading'
  const nextPage = state.status === 'ready' ? state.nextPage : null

  function retrySearch(retry: () => void) {
    results.current?.focus()
    retry()
  }

  return (
    <section
      ref={results}
      tabIndex={-1}
      aria-label="Search results"
      aria-busy={loadingPlaceholder ? loading : undefined}
      className="mt-4 space-y-3 focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus"
    >
      <p
        role="status"
        className={
          !status || (loading && loadingPlaceholder) ? 'sr-only' : undefined
        }
      >
        {status}
      </p>

      {loading && loadingPlaceholder}

      {state.status === 'ready' && state.coverage === 'limited' && (
        <div
          className={
            onRetryPartial
              ? 'grid justify-items-start gap-2 rounded-ui-control bg-[#f1edda] p-3 text-[#494222]'
              : undefined
          }
        >
          <p className="m-0">
            Search is limited to chapters available in the reader.
          </p>

          {onRetryPartial && (
            <Button
              icon="retry"
              variant="ghost"
              size="compact"
              onClick={() => retrySearch(onRetryPartial)}
            >
              Retry search for complete results
            </Button>
          )}
        </div>
      )}

      {getResultPage &&
        state.status === 'ready' &&
        !state.results.length &&
        !state.nextPage && (
          <p className="m-0 text-sm text-ui-muted">
            Try a different spelling, an English term or a reference such as
            1:3.
          </p>
        )}

      {state.status === 'error' && (
        <>
          <p role="alert">Search is temporarily unavailable.</p>

          <Button
            icon="retry"
            size="compact"
            variant="ghost"
            onClick={() => retrySearch(onRetry)}
          >
            Retry search
          </Button>
        </>
      )}

      {state.status === 'ready' &&
        state.results.map((result) => {
          if (renderResult)
            return (
              <Fragment key={`${result.chapter}:${result.verse}`}>
                {renderResult(result)}
              </Fragment>
            )

          const content = (
            <>
              <span
                className={
                  getResultPage
                    ? 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1'
                    : 'block'
                }
              >
                <span className="block font-semibold">
                  {result.chapterName} {result.chapter}:{result.verse}
                </span>

                {getResultPage && (
                  <span className="text-sm font-semibold text-ui-primary">
                    Open aayah
                  </span>
                )}
              </span>

              {getResultPage && (
                <span className="block text-sm text-ui-muted">
                  Page {getResultPage(result.chapter, result.verse)}
                </span>
              )}

              <span
                className={
                  getResultPage
                    ? 'mt-2 mb-2 block wrap-anywhere text-right text-xl leading-relaxed'
                    : `${verseArabicClassName} block wrap-anywhere`
                }
                lang="ar"
                dir="rtl"
                translate="no"
              >
                {renderArabic(result)}
              </span>

              <span className="block wrap-anywhere">{result.translation}</span>

              <span className="mt-2 block text-sm text-ui-muted">
                {result.translationName}
              </span>
            </>
          )
          const className = `block min-h-11 w-full text-left text-ui-foreground no-underline hover:border-ui-primary focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus ${getResultPage ? 'border-0 border-t border-solid border-ui-border bg-transparent px-0 py-3 text-base' : 'rounded-ui-control border border-solid border-ui-border bg-ui-surface p-4'}`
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
              onClick={(event) =>
                onSelect(result.chapter, result.verse, event.currentTarget)
              }
            >
              {content}
            </button>
          )
        })}

      {nextPage && (
        <IconButton
          icon="next"
          label="Next results"
          onClick={() => {
            results.current?.focus({ preventScroll: true })
            results.current?.scrollIntoView({ block: 'start' })
            onNextPage(nextPage)
          }}
        />
      )}
    </section>
  )
}
