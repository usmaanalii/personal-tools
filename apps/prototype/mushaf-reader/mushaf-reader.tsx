import {
  Button,
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Icon,
  IconButton,
} from '@scratch-pages/ui'
import {
  type KeyboardEvent,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  MushafPage,
  type MushafWordActivation,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { usePageKeys } from '../src/features/mushaf/use-page-keys'
import { ReadingDefaults, useReadingEdition } from '../src/app/reading-settings'
import { AayahSources } from '../src/features/quran/aayah-sources'
import { getAayahReference } from '../src/features/study/study-mushaf-location'
import { useReadingControls } from '../src/features/mushaf/reading-controls'
import { ReadingMenuLinks } from '../src/features/mushaf/reading-menu-links'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import {
  PrototypePageMenu,
  PrototypeToolbarSlot,
} from '../src/app/prototype-layout'
import { PrototypeLogo } from '../src/app/prototype-logo'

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
  const { sources } = useContext(ReadingDefaults)
  const reading = useReadingControls('Mushaf Reader')
  const selectedButton = useRef<HTMLButtonElement | null>(null)
  const pendingFocus = useRef<MushafWordActivation['ref'] | undefined>(
    undefined,
  )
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

  usePageKeys(number, lastPage, changePage)

  function closeControls() {
    setControlsOpen(false)
    controlsToggle.current?.focus({ preventScroll: true })
  }

  function dismissSelection() {
    if (selectedButton.current) selectedButton.current.focus()
    else {
      pendingFocus.current = selection?.ref
      controlsToggle.current?.focus({ preventScroll: true })
    }
    setSelection(null)
  }

  function handleStripKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') dismissSelection()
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
          className="fixed top-[env(safe-area-inset-top)] right-[env(safe-area-inset-right)] left-[env(safe-area-inset-left)] z-20 mx-auto max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-w-0 max-w-xl overflow-y-auto rounded-b-ui-card border border-ui-border bg-ui-surface p-0 shadow-ui-card"
        >
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-ui-border px-3 [&>div]:contents">
            <PrototypeToolbarSlot location={location.url} />

            <a
              className="inline-flex min-h-11 items-center gap-1 rounded-ui-control px-1 text-sm font-bold text-ui-primary no-underline hover:bg-ui-background focus-visible:outline-3 focus-visible:outline-ui-focus"
              href={`${import.meta.env.BASE_URL}quran-questions-recall/?page=${number}`}
            >
              <span className="hidden min-[23rem]:inline-flex">
                <Icon name="library" />
              </span>
              Study this page
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-1 ps-2 pe-1 pt-1 min-[23rem]:ps-4">
            <h1
              ref={heading}
              tabIndex={-1}
              className="me-auto flex min-w-0 flex-1 items-center gap-1 wrap-anywhere font-ui-heading text-base font-bold min-[23rem]:gap-2 min-[23rem]:text-lg"
            >
              <PrototypeLogo name="page" className="size-7 shrink-0" />
              Mushaf Reader
            </h1>

            <PrototypePageMenu>
              <ReadingMenuLinks reading={reading} page={number} />
            </PrototypePageMenu>

            <IconButton
              icon="close"
              label="Close page controls"
              onClick={closeControls}
            />
          </div>

          {lastPage > 1 && (
            <nav
              aria-label="Page navigation"
              className="flex flex-wrap items-center justify-center gap-1 px-2 pt-1 pb-3 sm:gap-3"
            >
              <IconButton
                icon="previous"
                label="Next page"
                disabled={number === lastPage}
                onClick={() => changePage(number + 1)}
              />

              <form
                className="flex items-center gap-2 tabular-nums"
                onSubmit={(event) => {
                  event.preventDefault()

                  const page = Number(entered)

                  if (validPage(page) && page <= lastPage) changePage(page)
                }}
              >
                <input
                  aria-label="Page number"
                  className="ui-field w-20 text-center font-bold"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={lastPage}
                  step={1}
                  required
                  value={entered}
                  onChange={(event) => setEntered(event.currentTarget.value)}
                />

                <span className="text-sm text-ui-muted">of {lastPage}</span>

                <Button type="submit" size="compact" className="min-w-11">
                  Go
                </Button>
              </form>

              <IconButton
                icon="next"
                label="Previous page"
                disabled={number === 1}
                onClick={() => changePage(number - 1)}
              />
            </nav>
          )}
        </fieldset>
      )}

      <div className="flex max-h-dvh w-full items-start justify-center-safe overflow-auto scroll-pb-28 [--mushaf-available-height:100dvh]">
        <MushafPage
          reading={reading}
          onWordElement={(ref, element) => {
            if (ref === selection?.ref) selectedButton.current = element

            if (ref === selection?.ref && reading.layout === 'adaptive')
              element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })

            if (!element || ref !== pendingFocus.current) return

            pendingFocus.current = undefined
            if (document.activeElement === controlsToggle.current)
              element.focus()
          }}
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
          />
        </MushafPage>
      </div>

      {selection && (
        <section
          aria-label="Selected word"
          className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-1 mx-auto flex max-w-[40rem] items-center gap-2 rounded-ui-card border border-ui-border bg-ui-surface p-3 shadow-ui-card"
        >
          <div
            className="me-auto flex min-w-0 flex-wrap items-center gap-x-3 wrap-anywhere"
            role="status"
          >
            <strong className="text-xl" lang="ar" dir="rtl" translate="no">
              {selection.text}
            </strong>

            <span>{selection.ref}</span>
          </div>

          <DialogRoot>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="compact"
                className="max-w-max flex-1 text-balance whitespace-normal leading-tight text-ui-primary"
                onKeyDown={handleStripKey}
              >
                Translation and tafsir
              </Button>
            </DialogTrigger>

            <DialogContent
              className="border-solid text-sm max-sm:!top-auto max-sm:!w-full max-sm:!rounded-b-none"
              overlayClassName="!bg-black/40"
            >
              <div className="sticky top-0 z-1 flex items-center justify-between gap-2 border-b border-ui-border bg-ui-surface py-2 ps-4 pe-2">
                <DialogTitle className="m-0 text-lg">
                  Translation and tafsir
                </DialogTitle>

                <DialogClose asChild>
                  <IconButton
                    icon="close"
                    label="Close translation and tafsir"
                  />
                </DialogClose>
              </div>

              <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <AayahSources
                  ayah={getAayahReference(selection.ref)}
                  sources={sources}
                />
              </div>
            </DialogContent>
          </DialogRoot>

          <IconButton
            icon="close"
            label="Close word details"
            ref={closeDetails}
            onClick={dismissSelection}
            onKeyDown={handleStripKey}
          />
        </section>
      )}
    </main>
  )
}
