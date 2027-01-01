import { Button, IconButton } from '@scratch-pages/ui'
import { memo, useCallback, useMemo, useState } from 'react'
import type { FittedPage } from '../src/features/mushaf/mushaf-resources'
import { getReadingBlocks } from '../src/features/mushaf/reading-blocks'
import AdaptiveText, {
  revealWord,
} from '../src/features/mushaf/adaptive-passage'
import { getZoom, minimumZoom, maximumZoom } from '../src/features/mushaf/zoom'
import { usePinchZoom } from '../src/features/mushaf/use-pinch-zoom'
import { useAdaptiveReadiness } from '../src/features/mushaf/use-adaptive-readiness'
import { PrototypeTitleRow } from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { useReadingEdition } from '../src/app/reading-settings'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import {
  MushafPage,
  validPage,
  type MushafSource,
  type WordReference,
} from '../src/features/mushaf/mushaf-page'

const modes = ['Strict Mushaf', 'Adaptive', 'Compare'] as const

export default function DigitalKhatt() {
  const edition = useReadingEdition()
  const source = useMemo(() => createEditionSource(edition), [edition])
  const requested = Number(
    new URLSearchParams(window.location.search).get('page'),
  )
  const initialPage =
    validPage(requested) && requested <= source.pageCount ? requested : 1

  return <DigitalKhattReader source={source} initialPage={initialPage} />
}

export function DigitalKhattReader({
  source,
  initialPage,
  initialMode = 'Strict Mushaf',
}: {
  readonly source: MushafSource
  readonly initialPage: number
  readonly initialMode?: (typeof modes)[number]
}) {
  const [mode, setMode] = useState(initialMode)
  const readiness = useAdaptiveReadiness()
  const [zoom, setZoom] = useState(100)
  const [page, setPage] = useState(initialPage)
  const [pageInput, setPageInput] = useState(String(initialPage))
  const [width, setWidth] = useState(100)
  const [selection, setSelection] = useState<WordReference>()
  const [concealed, setConcealed] = useState<readonly WordReference[]>([])

  const toggleWord = useCallback((ref: WordReference) => {
    setSelection((previous) => (previous === ref ? undefined : ref))
  }, [])

  function changePage(number: number) {
    const url = new URL(window.location.href)
    url.searchParams.set('page', String(number))
    window.history.replaceState(window.history.state, '', url)
    setPage(number)
    setPageInput(String(number))

    if (number === page) return

    setSelection(undefined)
    setConcealed([])
  }

  return (
    <main
      className={`${prototypeShellClassName} mx-auto flex h-dvh min-h-96 max-w-xl flex-col gap-2 bg-ui-surface px-3 py-2 font-ui-body text-ui-foreground sm:px-5 sm:[@media(max-height:32rem)]:max-w-4xl`}
    >
      <PrototypeTitleRow>
        <div className="flex h-11 flex-1 items-center gap-2 text-ui-primary">
          <PrototypeLogo
            name="digitalkhatt"
            className="size-9 max-[22rem]:hidden"
          />

          <div className="flex flex-1 flex-col justify-center min-[27rem]:flex-row min-[27rem]:items-center min-[27rem]:justify-between">
            <h1 className="m-0 font-ui-heading text-2xl leading-none font-bold max-[24rem]:text-xl max-[24rem]:leading-none">
              DigitalKhatt
            </h1>

            <span
              role="status"
              className="text-xs font-bold whitespace-nowrap tabular-nums min-[27rem]:text-sm"
            >
              {selection}
            </span>
          </div>
        </div>

        {selection && (
          <Button
            size="compact"
            onClick={() => {
              setConcealed([...concealed, selection])
              setSelection(undefined)
            }}
          >
            Hide word
          </Button>
        )}

        {!selection && concealed.length > 0 && (
          <Button
            size="compact"
            variant="outline"
            onClick={() => setConcealed([])}
          >
            Reveal ({concealed.length})
          </Button>
        )}
      </PrototypeTitleRow>

      <div className="flex rounded-full border border-solid border-ui-primary">
        {modes.map((option) => (
          <Button
            key={option}
            variant="ghost"
            size="compact"
            aria-pressed={mode === option}
            className="flex-1 rounded-none! whitespace-nowrap first:rounded-s-full! last:rounded-e-full! max-[23rem]:px-1! max-[23rem]:text-xs!"
            onClick={() => setMode(option)}
          >
            {option}
          </Button>
        ))}
      </div>

      {mode !== 'Strict Mushaf' && (
        <div className="flex items-center justify-between gap-1 px-1 text-ui-primary">
          <Button
            size="icon"
            variant="outline"
            aria-label="Zoom out"
            disabled={zoom === minimumZoom}
            onClick={() => setZoom(getZoom(zoom - 10))}
          >
            −
          </Button>

          <output className="min-w-16 text-center text-lg font-bold tabular-nums">
            {zoom}%
          </output>

          <Button
            size="icon"
            variant="outline"
            icon="add"
            aria-label="Zoom in"
            disabled={zoom === maximumZoom}
            onClick={() => setZoom(getZoom(zoom + 10))}
          />

          <Button
            variant="outline"
            size="compact"
            icon="reset"
            onClick={() => setZoom(100)}
          >
            Reset
          </Button>
        </div>
      )}

      <label className="-my-2 flex items-center justify-between text-sm font-semibold tabular-nums text-ui-primary">
        Page width {width}%
        <input
          type="range"
          aria-label="Page width"
          aria-valuetext={`${width}%`}
          min={60}
          max={100}
          value={width}
          onChange={(event) => setWidth(event.currentTarget.valueAsNumber)}
          className="m-0 h-11 w-[calc(40%+1rem)] cursor-ew-resize touch-pan-y accent-ui-primary focus-visible:outline-ui-focus"
        />
      </label>

      <ReadingPage
        key={page}
        {...readiness}
        selection={selection}
        concealed={concealed}
        onSelect={toggleWord}
        width={width}
        page={page}
        source={source}
        mode={mode}
        zoom={zoom}
        setZoom={setZoom}
      />

      <nav
        aria-label="Page navigation"
        className="flex items-center justify-around border-0 border-t border-solid border-ui-border pt-2"
      >
        <IconButton
          icon="previous"
          label="Next page"
          disabled={page === source.pageCount}
          onClick={() => changePage(page + 1)}
        />

        <form
          className="flex items-center gap-2 text-lg font-bold text-ui-primary tabular-nums"
          onSubmit={(event) => {
            event.preventDefault()
            const number = Number(pageInput)

            if (validPage(number) && number <= source.pageCount)
              changePage(number)
          }}
        >
          <input
            className="ui-field w-20 text-center font-bold"
            name="page"
            type="number"
            aria-label="Page number"
            inputMode="numeric"
            min={1}
            max={source.pageCount}
            required
            value={pageInput}
            onChange={(event) => setPageInput(event.currentTarget.value)}
          />
          / {source.pageCount}
          <Button variant="ghost" size="compact" type="submit">
            Go
          </Button>
        </form>

        <IconButton
          icon="next"
          label="Previous page"
          disabled={page === 1}
          onClick={() => changePage(page - 1)}
        />
      </nav>
    </main>
  )
}

const ReadingPage = memo(function ReadingPage({
  adaptiveReady,
  onAdaptiveReady,
  concealed,
  selection,
  onSelect,
  width,
  page,
  source,
  mode,
  zoom,
  setZoom,
}: ReturnType<typeof useAdaptiveReadiness> & {
  readonly width: number
  readonly concealed: readonly WordReference[]
  readonly selection: WordReference | undefined
  readonly onSelect: (ref: WordReference) => void
  readonly setZoom: (value: number) => void
  readonly zoom: number
  readonly page: number
  readonly source: MushafSource
  readonly mode: (typeof modes)[number]
}) {
  const [loaded, setLoaded] = useState<FittedPage>()
  const compare = mode === 'Compare'
  const blocks = useMemo(
    () => loaded && getReadingBlocks(loaded.lines),
    [loaded],
  )
  const pinch = usePinchZoom(zoom, setZoom)

  // Fit the reference as if the adaptive toolbar and its gap were absent.
  const printedHeight = compare ? '(100cqh + 13 * var(--spacing))' : '100cqh'
  const pageWidth =
    page <= 2
      ? '100%'
      : `min(100%, max(var(--sheet-min), ${printedHeight} / 1.83) * ${width / 100})`

  return (
    <div
      style={{ width: `${width}%` }}
      className="flex min-h-0 flex-1 flex-col gap-2 border-0 border-t border-solid border-ui-border pt-1 [container-type:size] [--sheet-min:16rem] landscape:[--sheet-min:18rem] sm:[@media(max-height:32rem)]:flex-row"
    >
      <section
        aria-label="Strict Mushaf"
        hidden={mode === 'Adaptive' && !!loaded}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users scroll the printed pane independently.
        tabIndex={0}
        className={`min-h-0 [touch-action:pan-x_pan-y] overflow-auto focus-visible:outline-ui-focus ${compare ? 'basis-[36%] sm:[@media(max-height:32rem)]:flex-1' : 'flex-1'}`}
      >
        {compare && (
          <h2 className="m-0 text-base font-bold text-ui-primary">
            Strict Mushaf 100%
          </h2>
        )}

        <div
          className="mx-auto flex justify-center landscape:[&>.mushaf-sheet]:w-full!"
          style={{ width: pageWidth }}
        >
          <MushafPage
            showLoadingSkeleton={mode !== 'Adaptive' || !adaptiveReady}
            concealedWords={concealed}
            number={page}
            source={source}
            onPageReady={setLoaded}
            highlightedWords={selection ? [selection] : undefined}
            onWordActivate={({ ref }) => onSelect(ref)}
            onWordElement={(ref, element) => {
              if (selection === ref) revealWord(element)
            }}
          />
        </div>
      </section>

      {mode !== 'Strict Mushaf' && blocks && (
        <section
          aria-label="Adaptive"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users scroll the reflowed text independently.
          tabIndex={0}
          {...pinch}
          className={`@container -mr-2 min-h-0 flex-1 touch-pan-y overflow-y-auto overflow-x-hidden pr-2 focus-visible:outline-ui-focus ${compare ? 'border-0 border-t border-solid border-ui-border pt-1 sm:[@media(max-height:32rem)]:border-t-0' : ''}`}
        >
          {compare && (
            <h2 className="m-0 text-base font-bold text-ui-primary">
              Adaptive {zoom}%
            </h2>
          )}

          <AdaptiveText
            adaptiveReady={adaptiveReady}
            onAdaptiveReady={onAdaptiveReady}
            number={page}
            concealedWords={concealed}
            blocks={blocks}
            zoom={zoom}
            highlightedWords={selection ? [selection] : undefined}
            onWordActivate={({ ref }) => onSelect(ref)}
            onWordElement={(ref, element) => {
              if (selection === ref) revealWord(element)
            }}
          />
        </section>
      )}
    </div>
  )
})
