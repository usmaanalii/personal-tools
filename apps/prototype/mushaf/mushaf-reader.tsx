import { Button, IconButton } from '@scratch-pages/ui'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  MushafPage,
  type MushafWordActivation,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { useReadingEdition } from '../src/app/reading-settings'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import { PrototypeToolbarSlot } from '../src/app/prototype-layout'

function readLocation(lastPage: number) {
  const url = new URL(window.location.href)
  url.searchParams.delete('source')
  const requestedPage = url.searchParams.get('page')
  const number = requestedPage === null ? 1 : Number(requestedPage)

  if (validPage(number) && number <= lastPage)
    return { url, number, notices: [] } as const

  url.searchParams.set('page', '1')
  const notice =
    lastPage === 1
      ? 'Only page 1 is available in this preview.'
      : `Invalid page number. Showing page 1 of ${lastPage}.`

  return { url, number: 1, notices: [notice] } as const
}

export default function MushafReader() {
  const edition = useReadingEdition()
  const [source] = useState(() => createEditionSource(edition))
  const lastPage = source.pageCount
  const [location, setLocation] = useState(() => readLocation(lastPage))
  const { number, notices } = location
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
      const restored = readLocation(lastPage)

      focusBeforeNavigation.current = document.activeElement
      window.history.replaceState(window.history.state, '', restored.url)
      setLocation(restored)
      setEntered(String(restored.number))
      setSelection(null)
    }

    window.addEventListener('popstate', restoreLocation)

    return () => window.removeEventListener('popstate', restoreLocation)
  }, [lastPage])

  useLayoutEffect(() => {
    const previous = focusBeforeNavigation.current
    focusBeforeNavigation.current = null

    if (!previous) return
    if (previous.isConnected && !previous.matches(':disabled')) return

    const active = document.activeElement

    if (active === previous || active === document.body) focusReader()
  })

  useEffect(() => {
    if (window.location.href !== location.url.href) {
      window.history.replaceState(window.history.state, '', location.url)
    }
  }, [location])

  function focusReader() {
    const target = heading.current ?? controlsToggle.current

    target?.focus({ preventScroll: true })
  }

  function changePage(page: number) {
    const url = new URL(window.location.href)

    url.searchParams.set('page', String(page))

    if (url.href !== window.location.href)
      window.history.pushState(null, '', url)

    focusBeforeNavigation.current = document.activeElement

    if (page !== number) setSelection(null)

    setLocation({ url, number: page, notices: [] })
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
      {!controlsOpen && <h1 className="sr-only">Page Reader</h1>}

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
                Page Reader
              </h1>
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

              <a
                className="inline-flex min-h-11 items-center text-ui-primary underline focus-visible:outline-3 focus-visible:outline-ui-focus"
                href={`${import.meta.env.BASE_URL}study-library/?page=${number}`}
              >
                Study this page
              </a>
            </div>
          </div>
        </fieldset>
      )}

      <div className="flex w-full justify-center [--mushaf-available-height:100dvh]">
        <MushafPage
          number={number}
          source={source}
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
