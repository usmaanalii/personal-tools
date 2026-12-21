import { vocabularyLibraryPath, vocabularySurahsPath } from './paths'
import { AccountLink, Button } from '@scratch-pages/ui'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import { z } from 'zod'
import {
  createRootRouteWithContext,
  createRouter,
  retainSearchParams,
  RouterProvider,
} from '@tanstack/react-router'
import {
  MushafPage,
  type MushafWordActivation,
  type WordReference,
  pageCount,
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import { acquirePage } from '../src/features/mushaf/mushaf-resources'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { WordDialog } from './word-dialog'
import {
  PrototypeToolbarSlot,
  usePrototypeSession,
} from '../src/app/prototype-layout'
import { getSignInHref } from '../src/app/account-location'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import type { ReaderAuth } from '../src/app/reader-account'
import { createLearningClient } from './learning-client'
import { LearningActions } from './learning-actions'
import { useVocabularyLearning } from './use-vocabulary-learning'
import { PageCoverage } from './page-coverage'
import { ReaderFind, type FindView } from './search/reader-find'
import { getLibraryOrigin } from './library/library-origin'
import { PageJump } from './page-jump'
import { ReaderMore } from './reader-more'

type Context = {
  readonly getAccessToken: ReaderAuth['getVocabularyAccessToken']
}

const rootRoute = createRootRouteWithContext<Context>()({
  validateSearch: (search: Record<string, unknown>) => {
    const value =
      search.page === undefined
        ? Number(localStorage.getItem('quran-vocabulary-page'))
        : search.page

    const word = wordReferenceSchema.safeParse(search.word)
    const start = wordReferenceSchema.safeParse(search.start)
    const ayah =
      typeof search.ayah === 'string' &&
      /^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(search.ayah)
        ? search.ayah
        : undefined

    return {
      origin: search.origin === 1 ? 1 : undefined,
      ayah,
      page: typeof value === 'number' && validPage(value) ? value : 1,
      start: start.success ? start.data : undefined,
      view: search.view === 'word' && word.success ? 'word' : 'read',
      word: word.success && search.view === 'word' ? word.data : undefined,
    }
  },
  search: { middlewares: [retainSearchParams(['origin'])] },
  component: Reader,
})

export default function VocabularyReader({ getAccessToken }: Context) {
  const [router] = useState(() =>
    createRouter({
      routeTree: rootRoute,
      basepath: `${import.meta.env.BASE_URL}quran-vocabulary`,
      context: { getAccessToken },
    }),
  )

  return <RouterProvider router={router} />
}

function Reader() {
  const learningEnabled =
    import.meta.env.VITE_QURAN_VOCABULARY_LEARNING === 'true'
  const session = usePrototypeSession()
  const accountId =
    learningEnabled && session?.status === 'authenticated'
      ? session.identity.id
      : undefined
  const { getAccessToken } = rootRoute.useRouteContext()
  const learningClient = useMemo(
    () =>
      accountId && getAccessToken
        ? createLearningClient(() => getAccessToken(accountId))
        : undefined,
    [accountId, getAccessToken],
  )
  const [selected, setSelected] = useState<Pick<
    MushafWordActivation,
    'ref' | 'text'
  > | null>(null)
  const [controlsOpen, setControlsOpen] = useState(false)
  const [findView, setFindView] = useState<FindView>()
  const [findDestination, setFindDestination] = useState<string>()
  const wordSearchButton = useRef<HTMLButtonElement>(null)
  const returnToWordSearch = useRef(false)
  const resultsButton = useRef<HTMLButtonElement>(null)
  const [showKnownHighlights, setShowKnownHighlights] = useState(true)
  const [meaning, setMeaning] = useState('Meaning unavailable')
  const [attempt, setAttempt] = useState(0)
  const [pageAttempt, setPageAttempt] = useState(0)
  const [navigationError, setNavigationError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement | null>(null)
  const controls = useRef<HTMLDivElement>(null)
  const pageNavigation = useRef<HTMLElement>(null)
  const controlsToggle = useRef<HTMLButtonElement>(null)
  const focusRevealedControls = useRef(false)
  const wordElements = useRef(new Map<WordReference, HTMLButtonElement>())
  const selectedReference = useRef<WordReference | null>(null)
  const pendingFocus = useRef<WordReference | null>(null)
  const pendingAyahReveal = useRef<WordReference | undefined>(undefined)
  const navigationSequence = useRef(0)
  const translations = useRef<Record<string, string> | null>(null)
  const translationRequest = useRef<Promise<Record<string, string>> | null>(
    null,
  )
  const source = useMemo(() => createQulSource(), [])
  const { page, view, word, origin, start, ayah } = rootRoute.useSearch()
  const navigate = rootRoute.useNavigate()
  const findOpen = findView !== undefined && findView !== 'closed'
  const canReturnToResults = ayah !== undefined && ayah === findDestination
  const highlightedWord = selected?.ref ?? start

  useLayoutEffect(() => {
    const reference = wordReferenceSchema.safeParse(`${ayah}:1`)
    pendingAyahReveal.current = undefined

    if (!reference.success) return
    if (getLibraryOrigin(reference.data).page !== page) return

    const element = wordElements.current.get(reference.data)
    if (element) element.scrollIntoView?.({ block: 'nearest' })
    else pendingAyahReveal.current = reference.data
  }, [ayah, page])

  useEffect(() => {
    if (canReturnToResults && findView === 'closed' && view === 'read') {
      resultsButton.current?.focus({ preventScroll: true })
    }
  }, [canReturnToResults, findView, view])

  useEffect(() => {
    if (!controlsOpen || !focusRevealedControls.current) return

    focusRevealedControls.current = false
    controls.current?.querySelector('a')?.focus({ preventScroll: true })
  }, [controlsOpen])

  useEffect(() => {
    function restoreReadingMode(event: PageTransitionEvent) {
      if (!event.persisted) return

      if (
        controls.current?.contains(document.activeElement) ||
        pageNavigation.current?.contains(document.activeElement)
      )
        controlsToggle.current?.focus({ preventScroll: true })
      setControlsOpen(false)
    }

    window.addEventListener('pageshow', restoreReadingMode)
    return () => window.removeEventListener('pageshow', restoreReadingMode)
  }, [])

  useEffect(
    () => () => {
      navigationSequence.current += 1
    },
    [],
  )

  const getPageWords = useCallback(
    async (number: number) => {
      const pageResource = acquirePage(number, source, false)
      try {
        const loaded = await pageResource.ready

        return (
          loaded?.lines.flatMap((line) =>
            line.type === 'ayah'
              ? line.tokens.filter((token) => token.ref !== null)
              : [],
          ) ?? []
        )
      } finally {
        pageResource.release()
      }
    },
    [source],
  )

  const learning = useVocabularyLearning({
    client: learningClient,
    page,
    getPageWords,
    selectedRef: selected?.ref,
    hasTranslation:
      meaning !== 'Meaning unavailable' &&
      meaning !== 'Loading meaning…' &&
      meaning !== 'Unable to load meaning',
  })

  async function showWord(direction: -1 | 1) {
    if (!selected) return

    const sequence = ++navigationSequence.current
    setNavigationError(null)

    try {
      const words = await getPageWords(page)
      if (sequence !== navigationSequence.current) return
      const index = words.findIndex((word) => word.ref === selected.ref)
      if (index < 0) return

      const next = words[index + direction]

      if (next?.ref) {
        selectedReference.current = next.ref
        setSelected({ ...selected, ref: next.ref, text: next.text })
        await navigate({ search: { page, ayah, view: 'word', word: next.ref } })
        return
      }

      const destinationNumber = page + direction
      if (!validPage(destinationNumber)) return

      const destinationWords = await getPageWords(destinationNumber)
      if (sequence !== navigationSequence.current) return
      const word =
        direction === 1 ? destinationWords[0] : destinationWords.at(-1)

      if (!word?.ref) return

      await navigate({
        search: { page: destinationNumber, view: 'word', word: word.ref },
      })
      if (sequence !== navigationSequence.current) return
      selectedReference.current = word.ref
      setSelected({ ...selected, ref: word.ref, text: word.text })
    } catch {
      if (sequence === navigationSequence.current)
        setNavigationError(
          `Unable to load the ${direction === 1 ? 'next' : 'previous'} word`,
        )
    }
  }

  useEffect(() => {
    navigationSequence.current += 1

    if (view !== 'word' || !word) {
      setSelected(null)
      return
    }

    let current = true
    const pageResource = acquirePage(page, source, pageAttempt > 0)

    void pageResource.ready
      .then((loaded) => {
        if (!current || !loaded) return

        const selectedWord = loaded.lines
          .flatMap((line) => (line.type === 'ayah' ? line.tokens : []))
          .find((token) => token.ref === word)

        if (!selectedWord?.ref) {
          setSelected(null)
          return
        }

        const ref = selectedWord.ref
        selectedReference.current = ref
        setSelected((previous) =>
          previous?.ref === ref && previous.text === selectedWord.text
            ? previous
            : { ref, text: selectedWord.text },
        )
      })
      .catch(() => {
        if (current) setSelected(null)
      })

    return () => {
      current = false
      pageResource.release()
    }
  }, [page, pageAttempt, source, view, word])

  useEffect(() => {
    if (!origin) localStorage.setItem('quran-vocabulary-page', String(page))
  }, [origin, page])

  // A retry must repeat the request even when the selected word is unchanged.
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt triggers retry
  useEffect(() => {
    if (!selected) return

    if (translations.current) {
      setMeaning(
        translations.current[selected.ref]?.trim() || 'Meaning unavailable',
      )

      return
    }

    let current = true

    setMeaning('Loading meaning…')

    if (!translationRequest.current) {
      translationRequest.current = fetch(
        `${import.meta.env.BASE_URL}qul/english-wbw-translation.json`,
      )
        .then((response) => {
          if (!response.ok) throw new Error('Translation unavailable')

          return response.json()
        })
        .then((data: unknown) => {
          const parsed = z.record(z.string(), z.string()).parse(data)

          translations.current = parsed
          return parsed
        })
        .finally(() => {
          translationRequest.current = null
        })
    }

    void translationRequest.current
      .then((parsed) => {
        if (current)
          setMeaning(parsed[selected.ref]?.trim() || 'Meaning unavailable')
      })
      .catch(() => {
        if (current) setMeaning('Unable to load meaning')
      })

    return () => {
      current = false
    }
  }, [selected, attempt])

  function renderLearningControls() {
    if (learningEnabled && session?.status === 'guest' && selected) {
      const search = new URLSearchParams({
        page: String(page),
        view: 'word',
        word: selected.ref,
      })
      if (origin) search.set('origin', String(origin))

      const returnUrl = new URL(
        `${import.meta.env.BASE_URL}quran-vocabulary/?${search}`,
        window.location.origin,
      )

      return (
        <AccountLink href={getSignInHref(returnUrl)}>
          Sign in to learn
        </AccountLink>
      )
    }

    if (!learning.action) return null

    return (
      <LearningActions
        action={learning.action}
        canUndo={learning.canUndo}
        pending={learning.pending}
        failed={learning.failed}
        onAction={(action) => void learning.saveWordLearningAction(action)}
      />
    )
  }

  function openFindResult(chapter: number, verse: number) {
    const ayah = `${chapter}:${verse}`
    const { page: resultPage } = getLibraryOrigin(`${ayah}:1`)

    navigationSequence.current += 1
    setSelected(null)
    setControlsOpen(false)
    setFindDestination(ayah)
    setFindView('closed')
    void navigate({
      search: { page: resultPage, ayah, view: 'read', word: undefined },
    })
  }

  function browseChapters(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return

    event.preventDefault()
    setFindView('browse')
  }

  return (
    <div
      className={`${prototypeShellClassName} h-dvh bg-ui-background font-ui-body`}
    >
      {controlsOpen && (
        <header className="fixed inset-x-0 top-0 z-20 border-b border-ui-border bg-ui-surface pt-[env(safe-area-inset-top)] text-ui-foreground">
          <div
            ref={controls}
            className="mx-auto flex max-w-xl items-center gap-1 py-2 pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))]"
          >
            <a
              href={vocabularySurahsPath}
              onClick={browseChapters}
              className="inline-flex min-h-11 items-center rounded-ui-control px-2 text-sm font-bold text-ui-foreground no-underline hover:bg-ui-background focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ui-focus"
            >
              Browse chapters
            </a>
            <Button
              variant="ghost"
              size="compact"
              className="ms-auto min-h-11"
              aria-haspopup="dialog"
              onClick={() => setFindView('search')}
            >
              Search Quran
            </Button>
            <ReaderMore>
              <PrototypeToolbarSlot />
              {learningClient && (
                <PageCoverage
                  coverage={learning.coverage}
                  unverified={learning.unverified}
                />
              )}
              {learningClient && (
                <Button
                  variant="outline"
                  size="compact"
                  aria-pressed={showKnownHighlights}
                  onClick={() => setShowKnownHighlights((visible) => !visible)}
                >
                  Highlight known words
                </Button>
              )}
              {learningEnabled && (
                <AccountLink href={vocabularyLibraryPath} variant="outline">
                  Learned vocabulary
                </AccountLink>
              )}
              <Button
                variant="outline"
                size="compact"
                onClick={() => {
                  setControlsOpen(false)
                  controlsToggle.current?.focus({ preventScroll: true })
                }}
              >
                Close page controls
              </Button>
            </ReaderMore>
          </div>
        </header>
      )}
      <main className="flex h-full items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] landscape:items-start landscape:overflow-y-auto">
        {ayah && !controlsOpen && (
          <div className="pointer-events-none fixed top-[env(safe-area-inset-top)] left-1/2 z-10 flex w-max max-w-[90%] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-ui-control bg-ui-surface px-3 py-2 text-center text-sm text-ui-foreground shadow-ui-card">
            <p role="status" className="m-0">
              Search result: {ayah}
            </p>
            {canReturnToResults && (
              <Button
                ref={resultsButton}
                className="pointer-events-auto"
                variant="outline"
                size="compact"
                onClick={() => setFindView('results')}
              >
                Back to results
              </Button>
            )}
          </div>
        )}
        {start && (
          <p
            role="status"
            className="pointer-events-none fixed top-[env(safe-area-inset-top)] left-1/2 z-10 m-0 w-max max-w-[90%] -translate-x-1/2 rounded-ui-control bg-ui-surface px-3 py-2 text-center text-sm text-ui-foreground shadow-ui-card"
          >
            The highlighted word marks the start of the chapter.
          </p>
        )}
        <h1
          ref={heading}
          tabIndex={-1}
          className="sr-only focus:not-sr-only focus:fixed focus:top-0 focus:z-10 focus:bg-ui-surface"
        >
          Quran vocabulary reader
        </h1>
        <MushafPage
          number={page}
          source={source}
          highlightedWords={highlightedWord ? [highlightedWord] : undefined}
          highlightedAyah={ayah}
          knownWords={learning.knownWords}
          showKnownHighlights={showKnownHighlights}
          onRetry={() => {
            heading.current?.focus()
            setPageAttempt((value) => value + 1)
          }}
          onPageSwipe={(nextPage) => {
            const focused = document.activeElement
            if (
              selected ||
              ((controls.current?.contains(focused) ||
                pageNavigation.current?.contains(focused)) &&
                focused?.matches(':focus-visible'))
            )
              return

            setControlsOpen(false)
            if (nextPage !== undefined)
              void navigate({
                search: { page: nextPage, view: 'read', word: undefined },
              })
          }}
          onWordActivate={(word) => {
            navigationSequence.current += 1
            setNavigationError(null)
            selectedReference.current = word.ref
            setSelected(word)
            void navigate({
              search: { page, ayah, view: 'word', word: word.ref },
            })
          }}
          onWordElement={(ref, element) => {
            if (!element) {
              wordElements.current.delete(ref)
              return
            }

            wordElements.current.set(ref, element)
            if (pendingAyahReveal.current === ref) {
              pendingAyahReveal.current = undefined
              element.scrollIntoView?.({ block: 'nearest' })
            }

            if (pendingFocus.current === ref) {
              pendingFocus.current = null
              if (document.activeElement === heading.current) element.focus()
            }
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
              setControlsOpen((open) => !open)
            }}
          >
            {!controlsOpen && (
              <span className="pointer-events-none absolute right-[4%] bottom-[1cqi] font-ui-body text-xs leading-none text-ui-muted landscape:pointer-events-auto landscape:fixed landscape:right-4 landscape:bottom-4 landscape:z-1">
                Show page controls
              </span>
            )}
          </button>
        </MushafPage>
      </main>
      {controlsOpen && (
        <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-ui-border bg-ui-surface px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-ui-foreground">
          <nav
            ref={pageNavigation}
            aria-label="Page navigation"
            className="mx-auto grid max-w-xl grid-cols-[1fr_auto_1fr] items-center gap-1"
          >
            <Button
              variant="ghost"
              size="compact"
              disabled={page === 1}
              onClick={() =>
                void navigate({
                  search: { page: page - 1, view: 'read', word: undefined },
                })
              }
            >
              Previous page
            </Button>
            <PageJump
              page={page}
              onJump={(nextPage) =>
                void navigate({
                  search: { page: nextPage, view: 'read', word: undefined },
                })
              }
            />
            <Button
              variant="ghost"
              size="compact"
              disabled={page === pageCount}
              onClick={() =>
                void navigate({
                  search: { page: page + 1, view: 'read', word: undefined },
                })
              }
            >
              Next page
            </Button>
          </nav>
        </footer>
      )}
      <WordDialog
        selected={findOpen ? null : selected}
        loadingWord={
          selected !== null && view === 'word' && word !== selected.ref
        }
        meaning={meaning}
        learningLookupFailed={learning.lookupFailed}
        learningRemovalChanged={learning.removalChanged}
        onRetryLearning={learning.refresh}
        learning={renderLearningControls()}
        navigationError={navigationError}
        onFind={() => setFindView('search')}
        findButtonRef={wordSearchButton}
        onOpenAutoFocus={(event) => {
          if (!returnToWordSearch.current) return

          returnToWordSearch.current = false
          event.preventDefault()
          wordSearchButton.current?.focus()
        }}
        onOpenChange={(open) => {
          if (open) return

          navigationSequence.current += 1
          if (view === 'word' && word) selectedReference.current = word
          setSelected(null)
          void navigate({
            search: { page, ayah, view: 'read', word: undefined },
          })
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (findOpen) return

          const ref = selectedReference.current
          const element = ref ? wordElements.current.get(ref) : undefined

          if (element) element.focus()
          else if (ref) {
            pendingFocus.current = ref
            heading.current?.focus()
          }
        }}
        onPrevious={() => void showWord(-1)}
        onNext={() => void showWord(1)}
        onRetryMeaning={() => setAttempt((value) => value + 1)}
      />
      {findView && (
        <ReaderFind
          view={findView}
          onViewChange={setFindView}
          onSelect={openFindResult}
          onClose={() => {
            returnToWordSearch.current = selected !== null
            setFindView('closed')
          }}
        />
      )}
    </div>
  )
}
