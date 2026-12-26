import { Button, IconButton } from '@scratch-pages/ui'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  MushafPage,
  type MushafWordActivation,
  pageCount,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { createQuranFoundationSource } from '../src/features/mushaf/quran-foundation-source'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import {
  getSourceChoice,
  MushafSourceSelect,
  type MushafSourceChoice as SourceName,
} from '../src/features/mushaf/mushaf-source-select'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { PrototypeToolbarSlot } from '../src/app/prototype-layout'

function readLocation(foundationPageCount: number) {
  const url = new URL(window.location.href)
  const requestedSource = url.searchParams.get('source')
  const source = getSourceChoice(requestedSource)
  const unknownSource = requestedSource !== null && requestedSource !== source
  const notices = unknownSource
    ? ['Unknown Mushaf source. Showing QUL 1405H.']
    : []

  if (unknownSource) url.searchParams.set('source', source)

  const requestedPage = url.searchParams.get('page')
  const lastPage = source === 'quran-com' ? foundationPageCount : pageCount
  const number = requestedPage === null ? 1 : Number(requestedPage)

  if (validPage(number) && number <= lastPage)
    return { url, source, number, notices } as const

  url.searchParams.set('page', '1')
  const notice =
    lastPage === 1
      ? 'Quran.com only supports page 1 in this preview.'
      : `Invalid page number. Showing page 1 of ${lastPage}.`

  return { url, source, number: 1, notices: [...notices, notice] } as const
}

export default function MushafReader() {
  const [sources] = useState(() => ({
    'quran-com': createQuranFoundationSource(),
    'qul-1405h': createQulSource(),
    tarteel: createQulSource(undefined, 'qul-1421h'),
  }))
  const foundation = sources['quran-com']
  const [location, setLocation] = useState(() =>
    readLocation(foundation.pageCount),
  )
  const { source, number, notices } = location
  const lastPage = source === 'quran-com' ? foundation.pageCount : pageCount
  const [entered, setEntered] = useState(String(number))
  const [selection, setSelection] = useState<MushafWordActivation | null>(null)
  const [controlsOpen, setControlsOpen] = useState(false)
  const controlsToggle = useRef<HTMLButtonElement>(null)
  const controls = useRef<HTMLFieldSetElement>(null)
  const focusRevealedControls = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const closeDetails = useRef<HTMLButtonElement>(null)
  const focusBeforeNavigation = useRef<Element>(null)

  useEffect(() => {
    if (selection?.keyboard)
      closeDetails.current?.focus({ preventScroll: true })
  }, [selection])

  useEffect(() => {
    if (!controlsOpen || !focusRevealedControls.current) return

    focusRevealedControls.current = false
    controls.current?.querySelector('a')?.focus({ preventScroll: true })
  }, [controlsOpen])

  useEffect(() => {
    function restoreReadingMode(event: PageTransitionEvent) {
      if (!event.persisted) return

      if (controls.current?.contains(document.activeElement))
        controlsToggle.current?.focus({ preventScroll: true })
      setControlsOpen(false)
    }

    window.addEventListener('pageshow', restoreReadingMode)
    return () => window.removeEventListener('pageshow', restoreReadingMode)
  }, [])

  useEffect(() => {
    function restoreLocation() {
      const restored = readLocation(foundation.pageCount)

      focusBeforeNavigation.current = document.activeElement
      window.history.replaceState(window.history.state, '', restored.url)
      setLocation(restored)
      setEntered(String(restored.number))
      setSelection(null)
    }

    window.addEventListener('popstate', restoreLocation)

    return () => window.removeEventListener('popstate', restoreLocation)
  }, [foundation.pageCount])

  useLayoutEffect(() => {
    const previous = focusBeforeNavigation.current
    focusBeforeNavigation.current = null

    if (!previous) return
    if (previous.isConnected && !previous.matches(':disabled')) return

    const active = document.activeElement

    if (active === previous || active === document.body) focusReader()
  })

  useEffect(() => {
    if (location.notices.length && window.location.href !== location.url.href) {
      window.history.replaceState(window.history.state, '', location.url)
    }
  }, [location])

  function focusReader() {
    const target = heading.current ?? controlsToggle.current

    target?.focus({ preventScroll: true })
  }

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

    focusBeforeNavigation.current = document.activeElement

    if (page !== number || nextSource !== source) setSelection(null)

    setLocation({ url, source: nextSource, number: page, notices: nextNotices })
    setEntered(String(page))
  }

  function closeControls() {
    setControlsOpen(false)
    controlsToggle.current?.focus()
  }

  function dismissSelection() {
    selection?.trigger.focus()
    setSelection(null)
  }

  return (
    <main
      className={`${prototypeShellClassName} mx-auto flex h-dvh max-w-[44rem] items-center justify-center overflow-hidden font-ui-body text-ui-foreground landscape:items-start landscape:overflow-y-auto`}
    >
      {!controlsOpen && <h1 className="sr-only">Mushaf Reader</h1>}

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
        <fieldset
          ref={controls}
          aria-label="Page controls"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.defaultPrevented)
              closeControls()
          }}
          className="fixed top-[env(safe-area-inset-top)] right-[env(safe-area-inset-right)] left-[env(safe-area-inset-left)] z-20 mx-auto max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-w-0 max-w-[44rem] overflow-y-auto rounded-ui-card border border-ui-border bg-ui-surface p-4 shadow-ui-card"
        >
          <PrototypeToolbarSlot location={location.url} />

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div>
              <h1
                ref={heading}
                tabIndex={-1}
                className="mt-2 mb-1 font-ui-heading text-3xl font-bold"
              >
                Mushaf Reader
              </h1>

              <p className="mt-0 mb-3 text-sm text-ui-muted">
                {
                  {
                    tarteel: 'QCF V2 (1421H print)',
                    'qul-1405h': 'QCF V1 (1405H print)',
                    'quran-com': 'QCF V2 (1441H print)',
                  }[source]
                }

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

              <MushafSourceSelect
                value={source}
                onChange={(next) => {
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
              />
            </div>

            <div className="grid justify-items-start gap-3 sm:justify-items-end">
              <IconButton
                icon="close"
                label="Close page controls"
                onClick={closeControls}
              />

              {lastPage > 1 && (
                <div className="flex flex-wrap items-end gap-2">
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
                        className="ui-field w-24"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={lastPage}
                        step={1}
                        required
                        value={entered}
                        onChange={(event) =>
                          setEntered(event.currentTarget.value)
                        }
                      />
                    </label>

                    <Button
                      type="submit"
                      variant="outline"
                      size="compact"
                      className="min-w-11"
                    >
                      Go
                    </Button>
                  </form>

                  <IconButton
                    icon="previous"
                    label="Previous page"
                    disabled={number === 1}
                    onClick={() => changePage(number - 1)}
                  />

                  <IconButton
                    icon="next"
                    label="Next page"
                    disabled={number === lastPage}
                    onClick={() => changePage(number + 1)}
                  />
                </div>
              )}

              {source !== 'quran-com' && (
                <a
                  className="inline-flex min-h-11 items-center text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
                  href={`${import.meta.env.BASE_URL}study-library/?page=${number}&source=${source}`}
                >
                  Study this page
                </a>
              )}
            </div>
          </div>
        </fieldset>
      )}

      <div className="flex w-full justify-center [--mushaf-available-height:100dvh]">
        <MushafPage
          number={number}
          source={sources[source]}
          onPageSwipe={(page) => {
            const focused = document.activeElement
            if (
              controls.current?.contains(focused) &&
              focused?.matches('input, select, textarea, :focus-visible')
            )
              return

            setControlsOpen(false)
            if (page !== undefined) changePage(page)
          }}
          onRetry={focusReader}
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
            onClick={(event) => {
              focusRevealedControls.current =
                !controlsOpen &&
                event.detail === 0 &&
                event.currentTarget === document.activeElement
              setControlsOpen(!controlsOpen)
            }}
          >
            {!controlsOpen && (
              <span className="pointer-events-none absolute right-[4%] bottom-[1cqi] font-ui-body text-xs leading-none text-ui-muted landscape:pointer-events-auto landscape:fixed landscape:right-4 landscape:bottom-4">
                Show page controls
              </span>
            )}
          </button>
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

          <IconButton
            icon="close"
            label="Close word details"
            ref={closeDetails}
            onClick={dismissSelection}
            onKeyDown={(event) => {
              if (event.key === 'Escape') dismissSelection()
            }}
          />
        </section>
      )}
    </main>
  )
}
