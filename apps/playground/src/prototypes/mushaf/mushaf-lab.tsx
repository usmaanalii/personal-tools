import { Button, Skeleton } from '@scratch-pages/ui'
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'
import { linePadding, measurePageFontSize, wordGap } from './mushaf-fit'
import {
  createPageLoader,
  type LoadedPage,
  type Page,
  pageCount,
  validPage,
} from './mushaf-pages'
import { surahNames } from './surah-names'
import '../../app/home.css'
import './mushaf.css'

type Selection = {
  readonly text: string
  readonly ref: string
  readonly trigger: HTMLButtonElement
  readonly keyboard: boolean
}
type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | ({ status: 'ready'; fontSize: number } & LoadedPage)

export default function MushafLab() {
  const [number, setNumber] = useState(() => {
    const requested = Number(
      new URLSearchParams(window.location.search).get('page'),
    )
    return validPage(requested) ? requested : 1
  })
  const [entered, setEntered] = useState(String(number))
  const [loadPage] = useState(createPageLoader)
  const [controlsOpen, setControlsOpen] = useState(false)
  const controlsToggle = useRef<HTMLButtonElement>(null)

  function changePage(page: number) {
    const url = new URL(window.location.href)
    url.searchParams.set('page', String(page))
    window.history.replaceState(window.history.state, '', url)
    setNumber(page)
    setEntered(String(page))
  }

  return (
    <main className="playground-shell mx-auto flex h-dvh max-w-[44rem] items-center justify-center overflow-hidden font-ui-body text-ui-foreground">
      {controlsOpen && (
        <div className="fixed inset-x-0 top-0 z-20 mx-auto max-h-dvh max-w-[44rem] overflow-y-auto rounded-ui-card border border-ui-border bg-ui-surface p-4 shadow-ui-card">
          <a
            className="inline-flex min-h-11 items-center text-ui-primary underline-offset-4 focus-visible:outline-3 focus-visible:outline-ui-focus"
            href={import.meta.env.BASE_URL}
          >
            ← All playground pages
          </a>
          <h1 className="mt-2 mb-1 font-ui-heading text-3xl font-bold">
            Mushaf layout lab
          </h1>
          <p className="mt-0 mb-3 text-sm text-ui-muted">
            QCF V2 (1421H print) · {pageCount} pages
          </p>
          <Button
            variant="outline"
            size="compact"
            onClick={() => {
              setControlsOpen(false)
              controlsToggle.current?.focus()
            }}
          >
            Close page controls
          </Button>
          <div className="mb-4 flex flex-wrap items-end gap-2">
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                const page = Number(entered)
                if (validPage(page)) changePage(page)
              }}
            >
              <label className="grid gap-1 text-sm">
                Page number
                <input
                  className="min-h-11 w-24 rounded-ui-control border border-ui-border bg-ui-surface px-2 focus-visible:outline-3 focus-visible:outline-ui-focus"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={pageCount}
                  step={1}
                  required
                  value={entered}
                  onChange={(event) => setEntered(event.currentTarget.value)}
                />
              </label>
              <Button type="submit" variant="outline" size="compact">
                Go
              </Button>
            </form>
            <Button
              variant="outline"
              size="compact"
              aria-label="Previous page"
              disabled={number === 1}
              onClick={() => changePage(number - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="compact"
              aria-label="Next page"
              disabled={number === pageCount}
              onClick={() => changePage(number + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
      <MushafPage
        key={number}
        number={number}
        loadPage={loadPage}
        controlsOpen={controlsOpen}
        controlsToggle={controlsToggle}
        toggleControls={() => setControlsOpen((open) => !open)}
        changePage={changePage}
      />
    </main>
  )
}

function MushafPage({
  number,
  loadPage,
  controlsOpen,
  controlsToggle,
  toggleControls,
  changePage,
}: {
  readonly number: number
  readonly loadPage: ReturnType<typeof createPageLoader>
  readonly controlsOpen: boolean
  readonly controlsToggle: RefObject<HTMLButtonElement | null>
  readonly toggleControls: () => void
  readonly changePage: (page: number) => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [selection, setSelection] = useState<Selection | null>(null)
  const [attempt, setAttempt] = useState(0)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    let current = true
    let activeFont: FontFace | undefined

    void loadPage(number, attempt > 0)
      .then(({ page, font }) => {
        if (!current) return

        document.fonts.add(font)
        activeFont = font
        const fontSize = measurePageFontSize(page, font)
        setState({ status: 'ready', page, font, fontSize })
      })
      .catch(() => {
        if (current) setState({ status: 'failed' })
      })

    return () => {
      current = false
      if (activeFont) document.fonts.delete(activeFont)
    }
  }, [loadPage, number, attempt])

  function dismissSelection() {
    selection?.trigger.focus()
    setSelection(null)
  }

  return (
    <>
      <div
        className="mushaf-sheet relative bg-ui-surface"
        data-opening={number <= 2}
        onTouchStart={(event) => {
          const touch =
            event.touches.length === 1 ? event.touches[0] : undefined
          touchStart.current = touch
            ? { x: touch.clientX, y: touch.clientY }
            : null
        }}
        onTouchCancel={() => {
          touchStart.current = null
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current
          touchStart.current = null
          const touch = event.changedTouches[0]
          if (!start || !touch || event.touches.length !== 0) return

          const horizontal = touch.clientX - start.x
          const vertical = touch.clientY - start.y
          if (
            Math.abs(horizontal) < 60 ||
            Math.abs(horizontal) <= Math.abs(vertical) * 1.5
          )
            return

          const nextPage = number + (horizontal > 0 ? 1 : -1)
          if (validPage(nextPage)) changePage(nextPage)
        }}
        style={
          {
            '--mushaf-line-padding': `${linePadding}cqi`,
            '--mushaf-word-gap': `${wordGap}cqi`,
          } as CSSProperties
        }
      >
        <button
          ref={controlsToggle}
          type="button"
          className="absolute inset-0 w-full cursor-pointer border-0 bg-transparent focus-visible:outline-3 focus-visible:outline-ui-focus"
          aria-label={
            controlsOpen ? 'Hide page controls' : 'Show page controls'
          }
          aria-expanded={controlsOpen}
          onClick={toggleControls}
        />
        {state.status === 'loading' && (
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
        )}
        {state.status === 'failed' && (
          <div className="relative p-4">
            <p role="alert">Mushaf page {number} could not be loaded.</p>
            <Button
              onClick={() => {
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
            {state.page.lines.map((line, index) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: A line's ordinal is fixed by the source edition.
                key={index}
                className="mushaf-line"
                data-centered={line.centered}
              >
                <MushafLineContent
                  line={line}
                  selectedRef={selection?.ref}
                  onSelect={(next) =>
                    setSelection((previous) =>
                      previous?.ref === next.ref ? null : next,
                    )
                  }
                />
              </div>
            ))}
          </section>
        )}
        <span
          className="mushaf-page-number pointer-events-none absolute bottom-[6%] left-[5%] text-sm"
          aria-hidden="true"
        >
          {number}
        </span>
      </div>
      {selection && (
        <section
          aria-label="Selected word"
          className="mushaf-selection rounded-ui-card border border-ui-border bg-ui-surface shadow-ui-card"
        >
          <div className="flex flex-wrap items-center gap-x-4" role="status">
            <strong className="text-xl" lang="ar" dir="rtl" translate="no">
              {selection.text}
            </strong>
            <span>{selection.ref}</span>
          </div>
          <Button
            variant="outline"
            size="compact"
            ref={(button) => {
              if (selection.keyboard) button?.focus({ preventScroll: true })
            }}
            onClick={dismissSelection}
            onKeyDown={(event) => {
              if (event.key === 'Escape') dismissSelection()
            }}
          >
            Close word details
          </Button>
        </section>
      )}
    </>
  )
}

function MushafLineContent({
  line,
  selectedRef,
  onSelect,
}: {
  readonly line: Page['lines'][number]
  readonly selectedRef: string | undefined
  readonly onSelect: (selection: Selection) => void
}) {
  if (line.type === 'surah_name') {
    return <h2 className="mushaf-heading">سُورَةُ {surahNames[line.surah - 1]}</h2>
  }

  if (line.type === 'basmallah') {
    return <p className="mushaf-heading">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
  }

  return line.tokens.map(({ glyph, text, ref }, index) =>
    ref === null ? (
      <span
        // biome-ignore lint/suspicious/noArrayIndexKey: A marker's ordinal within its source line is fixed.
        key={index}
        className="mushaf-glyph"
        aria-hidden="true"
      >
        {glyph}
      </span>
    ) : (
      <button
        key={ref}
        type="button"
        className="mushaf-glyph mushaf-word pointer-events-auto"
        aria-pressed={selectedRef === ref}
        onClick={(event) =>
          onSelect({
            ref,
            text,
            trigger: event.currentTarget,
            keyboard: event.detail === 0,
          })
        }
      >
        <span className="sr-only">{text}</span>
        <span
          className="mushaf-word-shape"
          aria-hidden="true"
          data-glyph={glyph}
        />
      </button>
    ),
  )
}
