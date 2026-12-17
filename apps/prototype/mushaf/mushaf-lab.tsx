import { Button } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import {
  MushafPage,
  type MushafWordActivation,
  pageCount,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { createQuranFoundationSource } from '../src/features/mushaf/quran-foundation-source'
import { prototypeShellClassName } from '../src/app/prototype-shell'

type SourceName = 'tarteel' | 'quran-com'

function readLocation(foundationPageCount: number, defaultSource: SourceName) {
  const url = new URL(window.location.href)
  const requestedSource = url.searchParams.get('source')
  const source =
    requestedSource === null
      ? defaultSource
      : requestedSource === 'quran-com'
        ? 'quran-com'
        : 'tarteel'
  const notices: string[] = []
  if (requestedSource !== null && requestedSource !== source) {
    url.searchParams.set('source', source)
    notices.push('Unknown Mushaf source. Showing Tarteel / QUL.')
  }

  const requestedPage = url.searchParams.get('page')
  const lastPage = source === 'quran-com' ? foundationPageCount : pageCount
  const number = requestedPage === null ? 1 : Number(requestedPage)
  if (!validPage(number) || number > lastPage) {
    url.searchParams.set('page', '1')
    notices.push(
      lastPage === 1
        ? 'Quran.com only supports page 1 in this preview.'
        : `Invalid page number. Showing page 1 of ${lastPage}.`,
    )
    return { url, source, number: 1, notices } as const
  }
  return { url, source, number, notices } as const
}

export default function MushafLab({
  defaultSource = 'tarteel',
}: {
  readonly defaultSource?: SourceName
}) {
  const [foundation] = useState(() => createQuranFoundationSource())
  const [location, setLocation] = useState(() =>
    readLocation(foundation.pageCount, defaultSource),
  )
  const { source, number, notices } = location
  const lastPage = source === 'quran-com' ? foundation.pageCount : pageCount
  const [entered, setEntered] = useState(String(number))
  const [selection, setSelection] = useState<MushafWordActivation | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [controlsOpen, setControlsOpen] = useState(false)
  const controlsToggle = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    function restoreLocation() {
      const restored = readLocation(foundation.pageCount, defaultSource)
      window.history.replaceState(window.history.state, '', restored.url)
      setLocation(restored)
      setEntered(String(restored.number))
      setSelection(null)
      touchStart.current = null
    }
    window.addEventListener('popstate', restoreLocation)
    return () => window.removeEventListener('popstate', restoreLocation)
  }, [defaultSource, foundation.pageCount])

  useEffect(() => {
    if (location.notices.length && window.location.href !== location.url.href) {
      window.history.replaceState(window.history.state, '', location.url)
    }
  }, [location])

  function changePage(
    page: number,
    nextSource: SourceName = source,
    nextNotices: string[] = [],
  ) {
    const url = new URL(window.location.href)
    url.searchParams.set('page', String(page))
    if (nextSource !== source) url.searchParams.set('source', nextSource)
    if (url.href !== window.location.href)
      window.history.pushState(null, '', url)
    if (page !== number || nextSource !== source) setSelection(null)
    touchStart.current = null
    setLocation({ url, source: nextSource, number: page, notices: nextNotices })
    setEntered(String(page))
    if (
      source === 'quran-com' &&
      nextSource === source &&
      page !== number &&
      (page === 1 || page === lastPage)
    ) {
      heading.current?.focus({ preventScroll: true })
    }
  }

  function dismissSelection() {
    selection?.trigger.focus()
    setSelection(null)
  }

  return (
    <main
      className={`${prototypeShellClassName} mx-auto flex h-dvh max-w-[44rem] items-center justify-center overflow-hidden font-ui-body text-ui-foreground`}
    >
      {notices.length > 0 && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-4 bottom-4 z-30 mx-auto w-fit rounded-ui-card border border-ui-border bg-ui-surface px-3 py-2 text-sm shadow-ui-card"
        >
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      )}
      {controlsOpen && (
        <div className="fixed inset-x-0 top-0 z-20 mx-auto max-h-dvh max-w-[44rem] overflow-y-auto rounded-ui-card border border-ui-border bg-ui-surface p-4 shadow-ui-card">
          <a
            className="inline-flex min-h-11 items-center text-ui-primary underline-offset-4 focus-visible:outline-3 focus-visible:outline-ui-focus"
            href={import.meta.env.BASE_URL}
          >
            ← All prototypes
          </a>
          <h1
            ref={heading}
            tabIndex={-1}
            className="mt-2 mb-1 font-ui-heading text-3xl font-bold"
          >
            Mushaf layout lab
          </h1>
          <p className="mt-0 mb-3 text-sm text-ui-muted">
            {source === 'tarteel'
              ? 'QCF V2 (1421H print)'
              : 'QCF V2 (1441H print)'}
            {' · '}
            {lastPage === 1 ? 'Page 1 only' : `${lastPage} pages`}
          </p>
          {source === 'quran-com' && (
            <p className="mt-0 mb-3 text-sm text-ui-muted">
              Data and font provided by{' '}
              <a
                className="text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
                href="https://quran.foundation/"
              >
                Quran Foundation
              </a>
              .
            </p>
          )}
          <label className="mb-3 grid w-fit gap-1 text-sm">
            Mushaf source
            <select
              className="min-h-11 rounded-ui-control border border-ui-border bg-ui-surface px-2 focus-visible:outline-3 focus-visible:outline-ui-focus"
              value={source}
              onChange={(event) => {
                const next =
                  event.currentTarget.value === 'quran-com'
                    ? 'quran-com'
                    : 'tarteel'
                const fallback =
                  next === 'quran-com' && number > foundation.pageCount
                changePage(
                  fallback ? 1 : number,
                  next,
                  fallback
                    ? ['Quran.com only supports page 1 in this preview.']
                    : [],
                )
              }}
            >
              <option value="tarteel">Tarteel / QUL</option>
              <option value="quran-com">Quran.com</option>
            </select>
          </label>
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
          {lastPage > 1 && (
            <div className="mb-4 flex flex-wrap items-end gap-2">
              <form
                className="flex items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  const page = Number(entered)
                  if (validPage(page) && page <= lastPage) changePage(page)
                }}
              >
                <label className="grid gap-1 text-sm">
                  Page number
                  <input
                    className="min-h-11 w-24 rounded-ui-control border border-ui-border bg-ui-surface px-2 focus-visible:outline-3 focus-visible:outline-ui-focus"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={lastPage}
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
                disabled={number === lastPage}
                onClick={() => changePage(number + 1)}
              >
                Next
              </Button>
            </div>
          )}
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

          const horizontalDeltaPx = touch.clientX - start.x
          const verticalDeltaPx = touch.clientY - start.y
          if (
            Math.abs(horizontalDeltaPx) < 60 ||
            Math.abs(horizontalDeltaPx) <= Math.abs(verticalDeltaPx) * 1.5
          )
            return

          const nextPage = number + (horizontalDeltaPx > 0 ? 1 : -1)
          if (validPage(nextPage) && nextPage <= lastPage) changePage(nextPage)
        }}
      >
        <MushafPage
          number={number}
          source={source === 'quran-com' ? foundation : undefined}
          onRetry={() =>
            (heading.current ?? controlsToggle.current)?.focus({
              preventScroll: true,
            })
          }
          highlightedWords={selection ? [selection.ref] : undefined}
          onWordActivate={(next) => {
            if (notices.length > 0) {
              setLocation({ ...location, notices: [] })
            }
            setSelection((previous) =>
              previous?.ref === next.ref ? null : next,
            )
          }}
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
