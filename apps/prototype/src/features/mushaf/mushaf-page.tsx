import { Button, Skeleton } from '@scratch-pages/ui'
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { linePaddingCqi, wordGapCqi } from './mushaf-fit'
import { createQulSource } from './mushaf-pages'
import { acquirePage, type FittedPage } from './mushaf-resources'
import type { MushafLine, MushafSource, WordReference } from './mushaf-source'

const pageSpacing: CSSProperties & Record<`--mushaf-${string}`, string> = {
  '--mushaf-line-padding': `${linePaddingCqi}cqi`,
  '--mushaf-word-gap': `${wordGapCqi}cqi`,
}

function getPageTypography(
  page: FittedPage,
): CSSProperties & Record<'--mushaf-glyph-size', string> {
  return {
    fontFamily: page.font.family,
    '--mushaf-glyph-size': `${page.fontSize}cqi`,
  }
}

const linesClassName =
  'box-border pointer-events-none py-[7cqi] px-(--mushaf-line-padding) group-data-[opening=true]/qul:py-[5cqi] group-data-[opening=true]/qul:px-[3cqi] group-data-[opening=true]/foundation:p-0 group-data-[layout=second]/foundation:pt-[24cqi]!'

const lineClassName =
  'flex flex-nowrap items-baseline justify-between data-[centered=true]:justify-center h-[11.2cqi] gap-(--mushaf-word-gap) group-data-[opening=true]/qul:h-[8cqi] group-data-[opening=true]/foundation:items-center group-data-[opening=true]/foundation:h-[10.2cqi] group-data-[opening=true]/foundation:gap-[0.25cqi] group-data-[layout=opening]/foundation:first:h-[22cqi] group-data-[layout=opening]/foundation:first:mb-[13cqi]'

const glyphClassName =
  'flex-none font-[family-name:inherit] text-[length:var(--mushaf-glyph-size,5.6cqi)] leading-[1.35] [text-rendering:geometricPrecision] [unicode-bidi:isolate-override] group-data-layout/foundation:whitespace-pre group-data-[opening=true]/foundation:text-[6.2cqi] group-data-[opening=true]/foundation:leading-none'

export { pageCount, validPage } from './mushaf-pages'
export type { MushafSource, WordReference } from './mushaf-source'

const layouts = {
  'qul-1421h': {
    sheet:
      'group/qul data-[opening=true]:[--mushaf-width-limit:calc(var(--mushaf-available-height)*1.21951)] data-[opening=true]:aspect-100/74',
    openingPageNumber: true,
  },
  'foundation-1441h': {
    sheet:
      'group/foundation data-[opening=true]:[--mushaf-width-limit:calc(var(--mushaf-available-height)*443/624)] data-[opening=true]:aspect-443/624',
    openingPageNumber: false,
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
  readonly highlightedAyah?: string | undefined
  readonly concealedWord?: WordReference | undefined
  readonly knownWords?: ReadonlySet<WordReference> | undefined
  readonly showKnownHighlights?: boolean | undefined
  readonly arrowKeyNavigation?: boolean
  readonly onWordActivate?: ((word: MushafWordActivation) => void) | undefined
  readonly onWordElement?:
    | ((ref: WordReference, element: HTMLButtonElement | null) => void)
    | undefined
  /** Reports a reading swipe, with no destination at the page boundary. */
  readonly onPageSwipe?: ((page: number | undefined) => void) | undefined
  /** Optional content layered under the canonical lines, such as a background control. */
  readonly children?: ReactNode
  /** Optional focus restoration for a consumer that owns a stable heading. */
  readonly onRetry?: (() => void) | undefined
  readonly onPageReady?: ((page: FittedPage) => void) | undefined
  readonly recoveryActions?: ReactNode
}

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | ({ status: 'ready' } & FittedPage)

function getPageLayout(number: number) {
  if (number > 2) return 'ordinary'

  return number === 2 ? 'second' : 'opening'
}

function getWordStep(key: string) {
  if (key === 'ArrowLeft' || key === 'ArrowDown') return 1
  if (key === 'ArrowRight' || key === 'ArrowUp') return -1

  return 0
}

export function MushafPage({
  number,
  assetBaseUrl,
  source,
  onRetry,
  onPageReady,
  recoveryActions,
  children,
  highlightedWords,
  highlightedAyah,
  concealedWord,
  knownWords,
  showKnownHighlights,
  onWordActivate,
  onWordElement,
  onPageSwipe,
  arrowKeyNavigation = false,
}: MushafPageProps) {
  const knownDescriptionId = useId()
  const selected = useMemo(
    () => source ?? createQulSource(assetBaseUrl),
    [source, assetBaseUrl],
  )
  const layout = layouts[selected.edition]
  const touchStart = useRef<{ x: number; y: number; page: number } | null>(null)
  const ignoreSwipeClick = useRef(false)

  return (
    <div
      className={`mushaf-sheet @container relative aspect-100/183 [--mushaf-width-limit:calc(var(--mushaf-available-height)*100/183)] w-[min(100%,var(--mushaf-width-limit,100%))] landscape:w-[min(100%,44rem)] landscape:shrink-0 bg-ui-surface text-ui-foreground ${layout.sheet} ${onPageSwipe ? '[touch-action:pan-y_pinch-zoom]' : ''}`}
      data-layout={getPageLayout(number)}
      data-opening={number <= 2}
      onPointerDown={() => {
        ignoreSwipeClick.current = false
      }}
      onClickCapture={(event) => {
        if (!ignoreSwipeClick.current || event.detail === 0) return

        ignoreSwipeClick.current = false
        event.preventDefault()
        event.stopPropagation()
      }}
      onTouchStart={
        onPageSwipe
          ? (event) => {
              ignoreSwipeClick.current = false
              const touch =
                event.touches.length === 1 ? event.touches[0] : undefined

              touchStart.current = touch
                ? { x: touch.clientX, y: touch.clientY, page: number }
                : null
            }
          : undefined
      }
      onTouchCancel={() => {
        touchStart.current = null
      }}
      onTouchEnd={
        onPageSwipe
          ? (event) => {
              const start = touchStart.current

              touchStart.current = null

              const touch = event.changedTouches[0]

              if (
                !start ||
                start.page !== number ||
                !touch ||
                event.touches.length !== 0
              )
                return

              const horizontal = touch.clientX - start.x
              const vertical = touch.clientY - start.y

              if (
                Math.abs(horizontal) < 60 ||
                Math.abs(horizontal) <= Math.abs(vertical) * 1.5
              )
                return

              ignoreSwipeClick.current = true
              const selection = document.getSelection()
              if (
                selection &&
                !selection.isCollapsed &&
                event.currentTarget.contains(selection.anchorNode)
              )
                return

              event.preventDefault()
              const nextPage = number + (horizontal > 0 ? 1 : -1)

              onPageSwipe(
                nextPage >= 1 && nextPage <= selected.pageCount
                  ? nextPage
                  : undefined,
              )
            }
          : undefined
      }
      style={pageSpacing}
    >
      {children}
      {knownWords?.size ? (
        <span id={knownDescriptionId} hidden lang="en" dir="ltr">
          Known
        </span>
      ) : null}
      <PageContent
        key={JSON.stringify([selected.id, number])}
        number={number}
        source={selected}
        onRetry={onRetry}
        onPageReady={onPageReady}
        recoveryActions={recoveryActions}
        highlightedWords={highlightedWords}
        highlightedAyah={highlightedAyah}
        concealedWord={concealedWord}
        knownWords={knownWords}
        knownDescriptionId={knownDescriptionId}
        showKnownHighlights={showKnownHighlights}
        arrowKeyNavigation={arrowKeyNavigation}
        onWordActivate={onWordActivate}
        onWordElement={onWordElement}
      />
      {(number > 2 || layout.openingPageNumber) && (
        <span
          className={`pointer-events-none absolute left-[5%] ${number > 2 ? 'bottom-[1.5cqi] text-[length:min(0.875rem,4cqi)] leading-tight' : 'bottom-[6%] text-sm'}`}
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
  onPageReady,
  recoveryActions,
  highlightedWords,
  highlightedAyah,
  concealedWord,
  knownWords,
  knownDescriptionId,
  showKnownHighlights,
  arrowKeyNavigation,
  onWordActivate,
  onWordElement,
}: Pick<
  MushafPageProps,
  | 'number'
  | 'highlightedWords'
  | 'highlightedAyah'
  | 'concealedWord'
  | 'knownWords'
  | 'showKnownHighlights'
  | 'arrowKeyNavigation'
  | 'onWordActivate'
  | 'onWordElement'
  | 'onRetry'
  | 'onPageReady'
  | 'recoveryActions'
> & {
  readonly source: MushafSource
  readonly knownDescriptionId: string
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [focusedWord, setFocusedWord] = useState<WordReference>()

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

  useEffect(() => {
    if (state.status === 'ready') onPageReady?.(state)
  }, [state, onPageReady])

  const words =
    state.status === 'ready'
      ? state.lines.flatMap((line) => (line.type === 'ayah' ? line.tokens : []))
      : []
  const tabStop =
    words.find(({ ref }) => ref && ref === focusedWord)?.ref ??
    words.find(({ ref }) => ref && highlightedWords?.includes(ref))?.ref ??
    words.find(({ ref }) => ref)?.ref ??
    undefined

  return (
    <>
      {state.status === 'loading' && (
        <div className={linesClassName} role="status">
          <span className="sr-only">Loading Mushaf page {number}…</span>
          {Array.from({ length: number <= 2 ? 8 : 15 }, (_, index) => (
            <div
              className={lineClassName}
              aria-hidden="true"
              // biome-ignore lint/suspicious/noArrayIndexKey: Placeholder lines have fixed positions.
              key={index}
            >
              <Skeleton className="h-[3cqi] w-full" />
            </div>
          ))}
        </div>
      )}
      {state.status === 'failed' && (
        <div className="relative p-4">
          <p role="alert">Mushaf page {number} could not be loaded.</p>
          <Button
            icon="retry"
            size="compact"
            variant="ghost"
            onClick={() => {
              onRetry?.()
              setState({ status: 'loading' })
              setAttempt((previous) => previous + 1)
            }}
          >
            Retry
          </Button>
          {recoveryActions}
        </div>
      )}
      {state.status === 'ready' && (
        <section
          className={`${linesClassName} relative`}
          aria-label={`Mushaf page ${number}`}
          onKeyDown={
            arrowKeyNavigation
              ? (event) => {
                  const direction = getWordStep(event.key)

                  if (
                    !direction ||
                    !(event.target instanceof HTMLButtonElement)
                  )
                    return

                  const words = Array.from(
                    event.currentTarget.querySelectorAll('button'),
                  )
                  const next = words[words.indexOf(event.target) + direction]
                  if (!next) return

                  event.preventDefault()
                  next.focus()
                }
              : undefined
          }
          style={getPageTypography(state)}
          lang="ar"
          dir="rtl"
          translate="no"
        >
          {state.lines.map((line, lineIndex) => (
            <div
              key={line.number}
              className={lineClassName}
              data-centered={line.centered}
            >
              <MushafLineContent
                line={line}
                highlightedWords={highlightedWords}
                highlightedAyah={highlightedAyah}
                concealedWord={concealedWord}
                previousWord={
                  state.lines
                    .slice(0, lineIndex)
                    .flatMap((previous) =>
                      previous.type === 'ayah' ? previous.tokens : [],
                    )
                    .reverse()
                    .find((token) => token.ref !== null)?.ref
                }
                knownWords={knownWords}
                knownDescriptionId={knownDescriptionId}
                showKnownHighlights={showKnownHighlights}
                tabStop={arrowKeyNavigation ? tabStop : undefined}
                onWordFocus={arrowKeyNavigation ? setFocusedWord : undefined}
                onWordActivate={onWordActivate}
                onWordElement={onWordElement}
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
  highlightedAyah,
  concealedWord,
  previousWord,
  knownWords,
  knownDescriptionId,
  showKnownHighlights,
  tabStop,
  onWordFocus,
  onWordActivate,
  onWordElement,
}: {
  readonly line: MushafLine
  readonly highlightedWords: readonly WordReference[] | undefined
  readonly highlightedAyah: string | undefined
  readonly concealedWord: WordReference | undefined
  readonly previousWord: WordReference | null | undefined
  readonly knownWords: MushafPageProps['knownWords']
  readonly knownDescriptionId: string
  readonly showKnownHighlights: MushafPageProps['showKnownHighlights']
  readonly tabStop: WordReference | undefined
  readonly onWordFocus: ((ref: WordReference) => void) | undefined
  readonly onWordActivate: MushafPageProps['onWordActivate']
  readonly onWordElement: MushafPageProps['onWordElement']
}) {
  if (line.type === 'surah_name') {
    return (
      <h2 className="m-0 font-[family-name:serif] text-[5cqi]">{line.text}</h2>
    )
  }

  if (line.type === 'basmallah') {
    return (
      <p className="m-0 font-[family-name:serif] text-[5cqi]">
        بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
      </p>
    )
  }

  return line.tokens.map(({ glyph, text, ref }, index) => {
    if (ref === null) {
      const previous =
        line.tokens
          .slice(0, index)
          .reverse()
          .find((token) => token.ref !== null)?.ref ?? previousWord
      const selected =
        highlightedAyah && previous?.startsWith(`${highlightedAyah}:`)
      return (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: A marker's ordinal within its source line is fixed.
          key={index}
          className={`${glyphClassName} data-[selected=true]:rounded-full data-[selected=true]:bg-ui-primary/20`}
          data-selected={Boolean(selected)}
          role="img"
          aria-label={
            (selected && `Search result: ${highlightedAyah}`) || undefined
          }
          aria-hidden={!selected || undefined}
        >
          {glyph}
        </span>
      )
    }

    const concealed = ref === concealedWord
    const highlighted = highlightedWords?.includes(ref) ?? false
    const known = knownWords?.has(ref)
    const content = (
      <>
        {concealed ? (
          <span className="sr-only" lang="en" dir="ltr">
            Missing word
          </span>
        ) : (
          <span className="sr-only">{text}</span>
        )}
        <span
          className={
            concealed
              ? 'before:content-[attr(data-glyph)] invisible'
              : 'before:content-[attr(data-glyph)]'
          }
          aria-hidden="true"
          data-glyph={glyph}
        />
      </>
    )

    if (concealed || !onWordActivate) {
      return (
        <span
          key={ref}
          className={`${glyphClassName} data-[concealed=true]:rounded-sm data-[concealed=true]:bg-ui-border data-[highlighted=true]:bg-ui-primary data-[highlighted=true]:text-ui-on-primary`}
          data-concealed={concealed}
          data-highlighted={highlighted && !concealed}
        >
          {content}
        </span>
      )
    }

    return (
      <button
        key={ref}
        ref={(element) => onWordElement?.(ref, element)}
        type="button"
        className={`${glyphClassName} pointer-events-auto cursor-pointer select-none border-0 bg-transparent p-0 text-inherit hover:bg-ui-border data-[known-highlight=true]:bg-ui-primary/15 aria-pressed:bg-ui-primary aria-pressed:text-ui-on-primary aria-pressed:hover:bg-ui-primary-hover focus-visible:relative focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ui-focus`}
        data-known-highlight={known && showKnownHighlights}
        aria-describedby={known ? knownDescriptionId : undefined}
        aria-pressed={highlighted}
        tabIndex={onWordFocus && ref !== tabStop ? -1 : undefined}
        onFocus={onWordFocus ? () => onWordFocus(ref) : undefined}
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
