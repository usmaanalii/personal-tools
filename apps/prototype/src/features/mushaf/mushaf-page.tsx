import { usePageSwipe } from './use-page-swipe'
import { usePinchZoom } from './use-pinch-zoom'
import type { ReadingControls } from './reading-controls'
import { getReadingBlocks } from './reading-blocks'
import { useWordDescriptions } from './use-word-descriptions'
import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  IconButton,
} from '@scratch-pages/ui'
import { MushafSkeleton } from './mushaf-skeleton'
import { surahNames } from './surah-names'
import { SurahHeading } from './surah-heading'
import {
  type ReactNode,
  type RefCallback,
  type CSSProperties,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createQulSource } from './mushaf-pages'
import {
  acquirePage,
  type FittedPage,
  preloadAdjacentPages,
} from './mushaf-resources'
import type { MushafLine, MushafSource, WordReference } from './mushaf-source'
import {
  getPageLayout,
  getPageTypography,
  glyphClassName,
  layouts,
  lineClassName,
  linesClassName,
  pageSpacing,
} from './mushaf-layout'

export { pageCount, validPage } from './mushaf-pages'
export type { MushafSource, WordReference } from './mushaf-source'

export type MushafWordActivation = {
  readonly text: string
  readonly ref: WordReference
  readonly trigger: HTMLButtonElement
  readonly keyboard: boolean
}

export type MushafAyahActivation = Omit<MushafWordActivation, 'ref'> & {
  readonly ayah: string
}

export type MushafPageProps = {
  readonly renderHighlightedWord?:
    | ((ref: WordReference, text: string, content: ReactNode) => ReactNode)
    | undefined
  readonly renderAdaptiveWord?:
    | ((ref: WordReference, text: string) => ReactNode)
    | undefined
  readonly reading?: ReadingControls | undefined
  /** Enable the built-in aayah dialog when no activation handler is supplied. */
  readonly showAyahDetails?: boolean
  readonly onAyahTap?: ((marker: MushafAyahActivation) => void) | undefined
  readonly getMarkerAction?:
    | ((ayah: string) =>
        | {
            readonly label: string
            readonly onSelect: (trigger: HTMLButtonElement) => void
          }
        | undefined)
    | undefined
  readonly onAyahActivate?:
    | ((selection: MushafAyahActivation) => void)
    | undefined
  /** One-based page number supported by the selected source. */
  readonly number: number
  /** Verified page source. Defaults to the QUL 1405H edition. */
  readonly source?: MushafSource | undefined
  /** Optional QUL asset directory URL with a trailing slash. Defaults to Prototype’s QUL assets. */
  readonly assetBaseUrl?: string | undefined
  /** Canonical word references painted with the highlight colors. */
  readonly highlightedWords?: readonly WordReference[] | undefined
  readonly highlightedAyah?: string | undefined
  readonly concealedWords?: readonly WordReference[] | undefined
  readonly recall?:
    | {
        readonly visible: ReadonlySet<WordReference>
        readonly hidePlaceholders?: boolean
        readonly renderWord?: (
          ref: WordReference,
          text: string,
          content: ReactNode,
          tabIndex: number | undefined,
        ) => ReactNode
        readonly showSurahOpenings?: boolean
        readonly current?: WordReference | undefined
        readonly hint?: WordReference | undefined
      }
    | undefined
  readonly knownWords?: ReadonlySet<WordReference> | undefined
  readonly practiceWords?: ReadonlySet<WordReference> | undefined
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
  readonly showLoadingSkeleton?: boolean
  readonly recoveryActions?: ReactNode
}

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | ({ status: 'ready' } & FittedPage)

function getWordStep(key: string) {
  if (key === 'ArrowLeft' || key === 'ArrowDown') return 1
  if (key === 'ArrowRight' || key === 'ArrowUp') return -1

  return 0
}

export function MushafPage({
  renderHighlightedWord,
  renderAdaptiveWord,
  reading,
  showLoadingSkeleton = reading?.layout !== 'adaptive' ||
    !reading.adaptiveReady,
  number,
  assetBaseUrl,
  source,
  onRetry,
  onPageReady,
  recoveryActions,
  children,
  highlightedWords,
  highlightedAyah,
  concealedWords,
  recall,
  knownWords,
  practiceWords,
  showKnownHighlights,
  showAyahDetails = true,
  getMarkerAction,
  onAyahTap,
  onAyahActivate,
  onWordActivate,
  onWordElement,
  onPageSwipe,
  arrowKeyNavigation = false,
}: MushafPageProps) {
  const { descriptions, getWordProps } = useWordDescriptions(
    knownWords,
    practiceWords,
  )
  const selected = useMemo(
    () => source ?? createQulSource(assetBaseUrl),
    [source, assetBaseUrl],
  )
  const layout = layouts[selected.edition]
  const adaptive = reading?.layout === 'adaptive'
  const pinch = usePinchZoom(reading?.zoom ?? 100, reading?.setZoom)
  const swipeHandlers = usePageSwipe(number, selected.pageCount, onPageSwipe)
  const observePage = useCallback(
    (element: HTMLElement | null) => {
      if (!element || typeof IntersectionObserver === 'undefined') return

      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return

        observer.disconnect()
        preloadAdjacentPages(number, selected)
      })

      observer.observe(element)

      return () => observer.disconnect()
    },
    [number, selected],
  )

  return (
    <div
      className={`mushaf-sheet @container relative aspect-100/183 [--mushaf-width-limit:calc(var(--mushaf-available-height)*100/183)] w-[min(100%,var(--mushaf-width-limit,100%))] landscape:w-[min(100%,44rem)] landscape:shrink-0 bg-ui-surface text-ui-foreground ${layout.sheet} touch-pan-y`}
      data-layout={getPageLayout(number)}
      data-opening={number <= 2}
      {...swipeHandlers}
      {...(adaptive && pinch)}
      style={
        adaptive
          ? { ...pageSpacing, width: '100%', aspectRatio: 'auto' }
          : pageSpacing
      }
    >
      {children}

      {reading?.unavailable && (
        <p
          className="pointer-events-none fixed inset-x-3 bottom-4 z-10 mx-auto w-fit rounded-ui-control bg-ui-surface p-2 text-sm shadow-ui-card"
          role="alert"
        >
          Adaptive text is unavailable. Showing Strict Mushaf.
        </p>
      )}

      {descriptions}

      <PageContent
        ref={onPageSwipe ? observePage : undefined}
        renderHighlightedWord={renderHighlightedWord}
        renderAdaptiveWord={renderAdaptiveWord}
        reading={reading}
        showLoadingSkeleton={showLoadingSkeleton}
        key={JSON.stringify([selected.id, number])}
        number={number}
        source={selected}
        onRetry={onRetry}
        onPageReady={onPageReady}
        recoveryActions={recoveryActions}
        highlightedWords={highlightedWords}
        highlightedAyah={highlightedAyah}
        concealedWords={concealedWords}
        recall={recall}
        knownWords={knownWords}
        getWordProps={getWordProps}
        showKnownHighlights={showKnownHighlights}
        arrowKeyNavigation={arrowKeyNavigation}
        showAyahDetails={showAyahDetails}
        getMarkerAction={getMarkerAction}
        onAyahTap={onAyahTap}
        onAyahActivate={onAyahActivate}
        onWordActivate={onWordActivate}
        onWordElement={onWordElement}
      />

      {!recall && (number > 2 || layout.openingPageNumber) && (
        <span
          className={`mushaf-page-number pointer-events-none absolute left-[5%] ${number > 2 ? 'bottom-[1.5cqi] text-[length:min(0.875rem,4cqi)] leading-tight' : 'bottom-[6%] text-sm'}`}
          aria-hidden="true"
        >
          {number}
        </span>
      )}
    </div>
  )
}

function Unavailable({
  onUnavailable,
}: {
  readonly onUnavailable?: (failed: boolean) => void
}) {
  useEffect(() => onUnavailable?.(true), [onUnavailable])

  return <></>
}

const AdaptiveText = lazy(() =>
  import('./adaptive-passage').catch(() => ({ default: Unavailable })),
)

function PageContent({
  ref,
  renderHighlightedWord,
  renderAdaptiveWord,
  reading,
  showLoadingSkeleton,
  number,
  source,
  onRetry,
  onPageReady,
  recoveryActions,
  highlightedWords,
  highlightedAyah,
  concealedWords,
  recall,
  knownWords,
  getWordProps,
  showKnownHighlights,
  arrowKeyNavigation,
  showAyahDetails,
  getMarkerAction,
  onAyahTap,
  onAyahActivate,
  onWordActivate,
  onWordElement,
}: Pick<
  MushafPageProps,
  | 'reading'
  | 'showLoadingSkeleton'
  | 'renderAdaptiveWord'
  | 'renderHighlightedWord'
  | 'number'
  | 'highlightedWords'
  | 'highlightedAyah'
  | 'concealedWords'
  | 'recall'
  | 'knownWords'
  | 'showKnownHighlights'
  | 'arrowKeyNavigation'
  | 'showAyahDetails'
  | 'getMarkerAction'
  | 'onAyahTap'
  | 'onAyahActivate'
  | 'onWordActivate'
  | 'onWordElement'
  | 'onRetry'
  | 'onPageReady'
  | 'recoveryActions'
> & {
  readonly source: MushafSource
  readonly ref?: RefCallback<HTMLElement> | undefined
  readonly getWordProps: ReturnType<typeof useWordDescriptions>['getWordProps']
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [focusedWord, setFocusedWord] = useState<WordReference>()
  const [details, setSelection] = useState<MushafAyahActivation>()
  const selection = showAyahDetails && !onAyahActivate ? details : undefined
  const activateAyah =
    onAyahActivate ?? (showAyahDetails ? setSelection : undefined)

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

  const adaptive = reading?.layout === 'adaptive'
  const adaptivePageClassName =
    'relative pointer-events-none px-2 pb-8 has-[button[aria-pressed=true]]:pb-28'
  const blocks = useMemo(
    () =>
      adaptive && state.status === 'ready'
        ? getReadingBlocks(state.lines)
        : undefined,
    [adaptive, state],
  )
  const words =
    state.status === 'ready'
      ? state.lines.flatMap((line) => (line.type === 'ayah' ? line.tokens : []))
      : []
  const tabStop =
    words.find(({ ref }) => ref && ref === focusedWord)?.ref ??
    words.find(
      ({ ref }) =>
        ref &&
        highlightedWords?.includes(ref) &&
        !concealedWords?.includes(ref),
    )?.ref ??
    words.find(
      ({ ref }) =>
        ref &&
        (recall ? recall.visible.has(ref) : !concealedWords?.includes(ref)),
    )?.ref ??
    undefined

  return (
    <>
      {state.status === 'loading' && (
        <div className={adaptive ? adaptivePageClassName : 'contents'}>
          <MushafSkeleton number={number} statusOnly={!showLoadingSkeleton} />
        </div>
      )}

      {state.status === 'failed' && (
        <div className="relative p-4">
          <p role="alert">Page {number} could not be loaded.</p>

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
          ref={ref}
          className={
            adaptive ? adaptivePageClassName : `${linesClassName} relative`
          }
          aria-label={`Page ${number}`}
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
          style={adaptive ? undefined : getPageTypography(state)}
          lang="ar"
          dir="rtl"
          translate="no"
        >
          {blocks && reading ? (
            <Suspense
              fallback={
                <MushafSkeleton
                  number={number}
                  label="Loading adaptive text…"
                />
              }
            >
              <AdaptiveText
                number={number}
                adaptiveReady={reading.adaptiveReady}
                recall={recall}
                onAdaptiveReady={reading.onAdaptiveReady}
                concealedWords={concealedWords}
                renderAdaptiveWord={renderAdaptiveWord}
                blocks={blocks}
                zoom={reading.zoom}
                highlightedWords={highlightedWords}
                onWordActivate={onWordActivate}
                onWordElement={onWordElement}
                tabStop={arrowKeyNavigation ? tabStop : undefined}
                onWordFocus={arrowKeyNavigation ? setFocusedWord : undefined}
                knownWords={knownWords}
                getWordProps={getWordProps}
                showKnownHighlights={showKnownHighlights}
                onUnavailable={reading.setUnavailable}
                renderMarker={(key, previous, text, style) => {
                  const ayah = getMarkerAyah(previous, text)

                  if (!ayah)
                    return (
                      <span key={key} className="sr-only">
                        {text}
                      </span>
                    )

                  return (
                    <AayahMarker
                      key={key}
                      action={getMarkerAction?.(ayah)}
                      style={style}
                      arrowKeyNavigation={Boolean(arrowKeyNavigation)}
                      ayah={ayah}
                      text={text}
                      glyph=""
                      selected={ayah === (selection?.ayah ?? highlightedAyah)}
                      onAyahTap={onAyahTap}
                      activate={activateAyah}
                    />
                  )
                }}
              />
            </Suspense>
          ) : (
            state.lines.map((line, lineIndex) => (
              <div
                key={line.number}
                className={lineClassName}
                data-centered={line.centered}
              >
                <MushafLineContent
                  getMarkerAction={getMarkerAction}
                  renderHighlightedWord={renderHighlightedWord}
                  edition={source.edition}
                  line={line}
                  highlightedWords={highlightedWords}
                  highlightedAyah={selection?.ayah ?? highlightedAyah}
                  concealedWords={concealedWords}
                  recall={recall}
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
                  getWordProps={getWordProps}
                  showKnownHighlights={showKnownHighlights}
                  tabStop={arrowKeyNavigation ? tabStop : undefined}
                  onWordFocus={arrowKeyNavigation ? setFocusedWord : undefined}
                  onAyahTap={onAyahTap}
                  onAyahActivate={activateAyah}
                  onWordActivate={onWordActivate}
                  onWordElement={onWordElement}
                />
              </div>
            ))
          )}
        </section>
      )}

      {selection && (
        <DialogRoot
          defaultOpen
          onOpenChange={(open) => {
            if (!open) setSelection(undefined)
          }}
        >
          <DialogContent
            className="flex items-center justify-between gap-4 p-4"
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              selection.trigger.focus()
            }}
          >
            <DialogTitle className="m-0 text-lg">
              Aayah {selection.ayah}
            </DialogTitle>

            <span lang="ar" dir="rtl" className="text-xl">
              {surahNames[Number(selection.ayah.split(':')[0]) - 1]}
            </span>

            <DialogClose asChild>
              <IconButton icon="close" label="Close aayah details" />
            </DialogClose>
          </DialogContent>
        </DialogRoot>
      )}
    </>
  )
}

const wordClassName = `${glyphClassName} group-data-[layout=opening]/qul:min-w-[8.5cqi] group-data-[layout=opening]/qul:leading-[8.5cqi] group-data-[layout=opening]/foundation:min-w-[8.5cqi] group-data-[layout=opening]/foundation:min-h-[8.5cqi] text-center`

function getMarkerAyah(
  previous: WordReference | null | undefined,
  text: string,
) {
  const ayah = previous?.split(':').slice(0, 2).join(':')
  const number = text.replace(/[٠-٩]/gu, (digit) =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)),
  )

  return ayah?.split(':')[1] === number ? ayah : undefined
}

function AayahMarker({
  action,
  style,
  onAyahTap,
  arrowKeyNavigation,
  ayah,
  text,
  glyph,
  selected,
  activate,
}: {
  readonly arrowKeyNavigation: boolean
  readonly action: ReturnType<NonNullable<MushafPageProps['getMarkerAction']>>
  readonly ayah: string
  readonly text: string
  readonly glyph: string
  readonly style?: CSSProperties
  readonly selected: boolean
  readonly onAyahTap: MushafPageProps['onAyahTap']
  readonly activate: MushafPageProps['onAyahActivate']
}) {
  const press = useRef<{ x: number; y: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const cancelHold = useCallback(function cancelHold() {
    document.removeEventListener('pointerdown', cancelHold, true)
    window.clearTimeout(timer.current)
    timer.current = undefined
  }, [])

  useEffect(() => cancelHold, [cancelHold])

  return (
    <button
      type="button"
      lang="en"
      aria-label={action?.label ?? `Aayah ${ayah}`}
      aria-haspopup={action ? 'dialog' : undefined}
      tabIndex={arrowKeyNavigation && !action ? -1 : undefined}
      aria-pressed={selected}
      style={style}
      className={`${style ? 'absolute box-border bg-clip-content hover:bg-ui-primary/10! aria-pressed:bg-ui-primary/20!' : wordClassName} pointer-events-auto cursor-pointer select-none [-webkit-touch-callout:none] rounded-full border-0 bg-transparent p-0 text-inherit hover:bg-ui-border aria-pressed:bg-ui-primary aria-pressed:text-ui-on-primary focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ui-focus aria-[haspopup=dialog]:bg-ui-primary/15! aria-[haspopup=dialog]:ring-1 aria-[haspopup=dialog]:ring-ui-primary`}
      onPointerDown={(event) => {
        cancelHold()
        press.current = null
        if (!activate || action) return

        press.current =
          event.pointerType === 'touch' || (onAyahTap && event.button === 0)
            ? { x: event.clientX, y: event.clientY }
            : null

        if (!press.current) return

        if (event.pointerType === 'touch' && !event.isPrimary) return

        // The second finger of a pinch can land outside this marker.
        document.addEventListener('pointerdown', cancelHold, true)

        const trigger = event.currentTarget
        timer.current = window.setTimeout(() => {
          cancelHold()
          activate({ ayah, text, trigger, keyboard: false })
        }, 500)
      }}
      onPointerUp={(event) => {
        if (timer.current !== undefined)
          onAyahTap?.({
            ayah,
            text,
            trigger: event.currentTarget,
            keyboard: false,
          })

        cancelHold()
      }}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onPointerMove={(event) => {
        const start = press.current

        if (
          start &&
          Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10
        )
          cancelHold()
      }}
      onContextMenu={(event) => {
        if (press.current) event.preventDefault()
      }}
      onClick={(event) => {
        if (action) return action.onSelect(event.currentTarget)

        const keyboard = event.detail === 0

        if (press.current && !keyboard) return
        const select = keyboard
          ? (activate ?? onAyahTap)
          : (onAyahTap ?? activate)

        select?.({ ayah, text, trigger: event.currentTarget, keyboard })
      }}
    >
      {glyph}
    </button>
  )
}

function MushafLineContent({
  getMarkerAction,
  edition,
  line,
  renderHighlightedWord,
  highlightedWords,
  highlightedAyah,
  concealedWords,
  recall,
  previousWord,
  knownWords,
  getWordProps,
  showKnownHighlights,
  tabStop,
  onWordFocus,
  onAyahTap,
  onAyahActivate,
  onWordActivate,
  onWordElement,
}: {
  readonly line: MushafLine
  readonly getMarkerAction: MushafPageProps['getMarkerAction']
  readonly renderHighlightedWord: MushafPageProps['renderHighlightedWord']
  readonly edition: MushafSource['edition']
  readonly highlightedWords: readonly WordReference[] | undefined
  readonly highlightedAyah: string | undefined
  readonly concealedWords: MushafPageProps['concealedWords']
  readonly recall: MushafPageProps['recall']
  readonly previousWord: WordReference | null | undefined
  readonly knownWords: MushafPageProps['knownWords']
  readonly getWordProps: ReturnType<typeof useWordDescriptions>['getWordProps']
  readonly showKnownHighlights: MushafPageProps['showKnownHighlights']
  readonly tabStop: WordReference | undefined
  readonly onWordFocus: ((ref: WordReference) => void) | undefined
  readonly onAyahTap: MushafPageProps['onAyahTap']
  readonly onAyahActivate: MushafPageProps['onAyahActivate']
  readonly onWordActivate: MushafPageProps['onWordActivate']
  readonly onWordElement: MushafPageProps['onWordElement']
}) {
  if (recall && !recall.showSurahOpenings && line.type !== 'ayah') return null

  if (line.type === 'surah_name') {
    return <SurahHeading line={line} edition={edition} />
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

      if (recall) {
        const visible = previous && recall.visible.has(previous)

        return (
          <span key={`marker-${glyph}-${previous}`} className={wordClassName}>
            {visible && <span className="sr-only">{text}</span>}

            <span aria-hidden="true" className={visible ? '' : 'invisible'}>
              {glyph}
            </span>
          </span>
        )
      }

      const ayah = getMarkerAyah(previous, text)

      if (ayah)
        return (
          <AayahMarker
            key={ayah}
            action={getMarkerAction?.(ayah)}
            arrowKeyNavigation={Boolean(onWordFocus && onWordActivate)}
            ayah={ayah}
            text={text}
            glyph={glyph}
            selected={Boolean(selected)}
            onAyahTap={onAyahTap}
            activate={onAyahActivate}
          />
        )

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

    const concealed = recall
      ? !recall.visible.has(ref)
      : (concealedWords?.includes(ref) ?? false)
    const highlighted = highlightedWords?.includes(ref) ?? false
    const known = knownWords?.has(ref)
    const content = (
      <>
        {concealed ? (
          <span className="sr-only" lang="en" dir="ltr">
            {!recall?.hidePlaceholders && 'Missing word'}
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

    if (
      recall &&
      (!recall.hidePlaceholders ||
        concealed ||
        !onWordActivate ||
        recall.renderWord)
    ) {
      return (
        <span
          key={ref}
          className={`${wordClassName} aria-current:shadow-[inset_0_-2px_var(--color-green-700)] data-[hint=true]:rounded-sm data-[hint=true]:bg-amber-100 data-[hint=true]:text-stone-950`}
          aria-current={recall.current === ref || undefined}
          data-hint={recall.hint === ref || undefined}
        >
          {!concealed && recall.renderWord
            ? recall.renderWord(
                ref,
                text,
                content,
                tabStop ? (ref === tabStop ? 0 : -1) : undefined,
              )
            : highlighted && !concealed && renderHighlightedWord
              ? renderHighlightedWord(ref, text, content)
              : content}
        </span>
      )
    }

    if (highlighted && !concealed && renderHighlightedWord) {
      return (
        <span key={ref} className={wordClassName}>
          {renderHighlightedWord(ref, text, content)}
        </span>
      )
    }

    if (concealed || !onWordActivate) {
      return (
        <span
          key={ref}
          className={`${wordClassName} data-[concealed=true]:rounded-sm data-[concealed=true]:bg-ui-border data-[highlighted=true]:bg-ui-primary data-[highlighted=true]:text-ui-on-primary data-[active-mask=true]:ring-2 data-[active-mask=true]:ring-inset data-[active-mask=true]:ring-ui-primary`}
          data-active-mask={concealed && highlighted}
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
        className={`${wordClassName} pointer-events-auto cursor-pointer select-none border-0 bg-transparent p-0 text-inherit hover:bg-ui-border data-[known-highlight=true]:bg-ui-primary/15 aria-pressed:bg-ui-primary aria-pressed:text-ui-on-primary aria-pressed:hover:bg-ui-primary-hover focus-visible:relative focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ui-focus`}
        data-known-highlight={known && showKnownHighlights}
        {...getWordProps(ref)}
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
