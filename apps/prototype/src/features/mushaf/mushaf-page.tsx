import { Button, Skeleton } from '@scratch-pages/ui'
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { linePadding, wordGap } from './mushaf-fit'
import { createQulSource } from './mushaf-pages'
import { acquirePage, type FittedPage } from './mushaf-resources'
import type { MushafLine, MushafSource, WordReference } from './mushaf-source'
import './mushaf.css'
import './quran-foundation-layout.css'

export { pageCount, validPage } from './mushaf-pages'
export type { MushafSource, WordReference } from './mushaf-source'

const layouts = {
  'qul-1421h': {
    sheet: '',
    placeholders: true,
    openingPageNumber: true,
    failureButton: undefined,
  },
  'foundation-1441h': {
    sheet:
      'foundation-mushaf-sheet data-[opening=true]:rounded-ui-card data-[opening=true]:border data-[opening=true]:border-ui-border',
    placeholders: false,
    openingPageNumber: false,
    failureButton: 'outline',
  },
} as const

export type MushafWordActivation = {
  readonly text: string
  readonly ref: WordReference
  readonly trigger: HTMLButtonElement
  readonly keyboard: boolean
}

export type MushafPageProps = {
  /** One-based page number supported by the selected source. */
  readonly number: number
  /** Verified page source. Defaults to the QUL 1421H edition. */
  readonly source?: MushafSource | undefined
  /** Optional QUL asset directory URL with a trailing slash. Defaults to Prototype’s QUL assets. */
  readonly assetBaseUrl?: string | undefined
  /** Canonical word references painted with the highlight colors. */
  readonly highlightedWords?: readonly WordReference[] | undefined
  /** Enables word activation and receives readable Arabic and the canonical reference. */
  readonly onWordActivate?: ((word: MushafWordActivation) => void) | undefined
  /** Optional content layered under the canonical lines, such as a background control. */
  readonly children?: ReactNode
  /** Optional focus restoration for a consumer that owns a stable heading. */
  readonly onRetry?: (() => void) | undefined
}

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | ({ status: 'ready' } & FittedPage)

export function MushafPage({
  number,
  assetBaseUrl,
  source,
  onRetry,
  children,
  highlightedWords,
  onWordActivate,
}: MushafPageProps) {
  const selected = useMemo(
    () => source ?? createQulSource(assetBaseUrl),
    [source, assetBaseUrl],
  )
  const layout = layouts[selected.edition]

  return (
    <div
      className={`mushaf-sheet relative bg-ui-surface text-ui-foreground ${layout.sheet}`}
      data-layout={
        number > 2 ? 'ordinary' : number === 2 ? 'second' : 'opening'
      }
      data-opening={number <= 2}
      style={
        {
          '--mushaf-line-padding': `${linePadding}cqi`,
          '--mushaf-word-gap': `${wordGap}cqi`,
        } as CSSProperties
      }
    >
      {children}
      <PageContent
        key={JSON.stringify([selected.id, number])}
        number={number}
        source={selected}
        onRetry={onRetry}
        highlightedWords={highlightedWords}
        onWordActivate={onWordActivate}
      />
      {(number > 2 || layout.openingPageNumber) && (
        <span
          className="mushaf-page-number pointer-events-none absolute bottom-[6%] left-[5%] text-sm"
          aria-hidden="true"
        >
          {number}
        </span>
      )}
    </div>
  )
}

function PageContent({
  number,
  source,
  onRetry,
  highlightedWords,
  onWordActivate,
}: Pick<
  MushafPageProps,
  'number' | 'highlightedWords' | 'onWordActivate' | 'onRetry'
> & {
  readonly source: MushafSource
}) {
  const layout = layouts[source.edition]
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    const lease = acquirePage(number, source, attempt > 0)

    void lease.ready
      .then((page) => {
        if (current && page) setState({ status: 'ready', ...page })
      })
      .catch(() => {
        if (current) setState({ status: 'failed' })
      })

    return () => {
      current = false
      lease.release()
    }
  }, [number, source, attempt])

  return (
    <>
      {state.status === 'loading' &&
        (layout.placeholders ? (
          <div className="mushaf-lines pointer-events-none" role="status">
            <span className="sr-only">Loading Mushaf page {number}…</span>
            {Array.from({ length: number <= 2 ? 8 : 15 }, (_, index) => (
              <div
                className="mushaf-line"
                aria-hidden="true"
                // biome-ignore lint/suspicious/noArrayIndexKey: Placeholder lines have fixed positions.
                key={index}
              >
                <Skeleton className="h-[3cqi] w-full" />
              </div>
            ))}
          </div>
        ) : (
          <p className="p-4" role="status">
            Loading Mushaf page {number}…
          </p>
        ))}
      {state.status === 'failed' && (
        <div className="relative p-4">
          <p className="mushaf-load-error" role="alert">
            Mushaf page {number} could not be loaded.
          </p>
          <Button
            variant={layout.failureButton}
            onClick={() => {
              onRetry?.()
              setState({ status: 'loading' })
              setAttempt((previous) => previous + 1)
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {state.status === 'ready' && (
        <section
          className="mushaf-lines pointer-events-none relative"
          aria-label={`Mushaf page ${number}`}
          style={
            {
              fontFamily: state.font.family,
              '--mushaf-glyph-size': `${state.fontSize}cqi`,
            } as CSSProperties
          }
          lang="ar"
          dir="rtl"
          translate="no"
        >
          {state.lines.map((line) => (
            <div
              key={line.number}
              className="mushaf-line"
              data-centered={line.centered}
            >
              <MushafLineContent
                line={line}
                highlightedWords={highlightedWords}
                onWordActivate={onWordActivate}
              />
            </div>
          ))}
        </section>
      )}
    </>
  )
}

function MushafLineContent({
  line,
  highlightedWords,
  onWordActivate,
}: {
  readonly line: MushafLine
  readonly highlightedWords: readonly WordReference[] | undefined
  readonly onWordActivate: MushafPageProps['onWordActivate']
}) {
  if (line.type === 'surah_name') {
    return <h2 className="mushaf-heading">{line.text}</h2>
  }

  if (line.type === 'basmallah') {
    return <p className="mushaf-heading">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
  }

  return line.tokens.map(({ glyph, text, ref }, index) => {
    if (ref === null) {
      return (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: A marker's ordinal within its source line is fixed.
          key={index}
          className="mushaf-glyph"
          aria-hidden="true"
        >
          {glyph}
        </span>
      )
    }

    const highlighted = highlightedWords?.includes(ref) ?? false
    const content = (
      <>
        <span className="sr-only">{text}</span>
        <span
          className="mushaf-word-shape"
          aria-hidden="true"
          data-glyph={glyph}
        />
      </>
    )

    if (!onWordActivate) {
      return (
        <span
          key={ref}
          className="mushaf-glyph data-[highlighted=true]:bg-ui-primary data-[highlighted=true]:text-ui-on-primary"
          data-highlighted={highlighted}
        >
          {content}
        </span>
      )
    }

    return (
      <button
        key={ref}
        type="button"
        className="mushaf-glyph pointer-events-auto cursor-pointer select-none border-0 bg-transparent p-0 text-inherit hover:bg-ui-border aria-pressed:bg-ui-primary aria-pressed:text-ui-on-primary aria-pressed:hover:bg-ui-primary-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ui-focus"
        aria-pressed={highlighted}
        onClick={(event) =>
          onWordActivate({
            ref,
            text,
            trigger: event.currentTarget,
            keyboard: event.detail === 0,
          })
        }
      >
        {content}
      </button>
    )
  })
}
