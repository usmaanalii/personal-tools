import { Button } from '@scratch-pages/ui'
import { useRef, useState } from 'react'
import {
  MushafPage,
  type MushafWordActivation,
  pageCount,
  validPage,
} from '../../features/mushaf/mushaf-page'
import '../../app/home.css'

export default function MushafLab() {
  const [number, setNumber] = useState(() => {
    const requested = Number(
      new URLSearchParams(window.location.search).get('page'),
    )
    return validPage(requested) ? requested : 1
  })
  const [entered, setEntered] = useState(String(number))
  const [selection, setSelection] = useState<MushafWordActivation | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [controlsOpen, setControlsOpen] = useState(false)
  const controlsToggle = useRef<HTMLButtonElement>(null)

  function changePage(page: number) {
    const url = new URL(window.location.href)
    url.searchParams.set('page', String(page))
    window.history.replaceState(window.history.state, '', url)
    if (page !== number) setSelection(null)
    setNumber(page)
    setEntered(String(page))
  }

  function dismissSelection() {
    selection?.trigger.focus()
    setSelection(null)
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
      <div
        className="flex w-full justify-center [--mushaf-available-height:100dvh] [touch-action:pan-y_pinch-zoom]"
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
      >
        <MushafPage
          number={number}
          highlightedWords={selection ? [selection.ref] : undefined}
          onWordActivate={(next) =>
            setSelection((previous) =>
              previous?.ref === next.ref ? null : next,
            )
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
            onClick={() => setControlsOpen((open) => !open)}
          />
        </MushafPage>
      </div>
      {selection && (
        <section
          aria-label="Selected word"
          className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-1 mx-auto flex max-w-[40rem] items-center justify-between gap-3 rounded-ui-card border border-ui-border bg-ui-surface p-3 shadow-ui-card"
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
    </main>
  )
}
