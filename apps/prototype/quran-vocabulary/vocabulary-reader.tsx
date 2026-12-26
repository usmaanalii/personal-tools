import { vocabularyTypeClassName } from './vocabulary-type'
import { AccountLink, Button, IconButton } from '@scratch-pages/ui'
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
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
  validPage,
} from '../src/features/mushaf/mushaf-page'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import { acquirePage } from '../src/features/mushaf/mushaf-resources'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { WordDialog } from './word-dialog'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { getSignInHref } from '../src/app/account-location'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import type { ReaderAuth } from '../src/app/reader-account'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createLearningClient } from './learning-client'
import { LearningActions } from './learning-actions'
import { useVocabularyLearning } from './use-vocabulary-learning'
import { PageCoverage } from './page-coverage'
import type { ConnectedReaderFind, FindView } from './search/reader-find'
import { getLibraryOrigin } from './library/library-origin'
import { ReaderNavigation } from './reader-navigation'
import { ReaderLayout } from './reader-layout'
import { AayahPage, type Word } from './aayah-view'
import { MushafFallback } from './mushaf-fallback'
import { OccurrenceReturn } from './library/occurrence-return'
import { vocabularyLibraryPath } from './paths'
import { ReaderAlert } from './reader-alert'
import { ReaderTools } from './reader-tools'

function FindUnavailable({
  view,
  onClose,
}: Parameters<typeof ConnectedReaderFind>[0]) {
  const back = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (view !== 'closed') back.current?.focus()
  }, [view])

  if (view === 'closed') return null

  return (
    <div className="grid gap-2 p-2">
      <ReaderAlert>
        Find could not load. Refresh the page to try again.
      </ReaderAlert>
      <Button ref={back} onClick={onClose}>
        Back to reading
      </Button>
    </div>
  )
}

const ReaderFind = lazy(() =>
  import('./search/reader-find')
    .then(({ ConnectedReaderFind }) => ({ default: ConnectedReaderFind }))
    .catch(() => ({ default: FindUnavailable })),
)

type Context = {
  readonly getAccessToken: ReaderAuth['getAccountAccessToken']
}

const pageKey = 'quran-vocabulary-page'
const hintKey = 'quran-vocabulary-word-hint-dismissed'

function getReadingPreferences() {
  try {
    return {
      page: Number(localStorage.getItem(pageKey)),
      hintDismissed: localStorage.getItem(hintKey) === 'true',
    }
  } catch {
    return undefined
  }
}

const rootRoute = createRootRouteWithContext<Context>()({
  validateSearch: (search: Record<string, unknown>) => {
    const value =
      search['page'] === undefined
        ? getReadingPreferences()?.page
        : search['page']

    const word = wordReferenceSchema.safeParse(search['word'])
    const start = wordReferenceSchema.safeParse(search['start'])
    const ayah =
      typeof search['ayah'] === 'string' &&
      /^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(search['ayah'])
        ? search['ayah']
        : undefined

    return {
      find: search['find'] === 1 ? 1 : undefined,
      layout:
        search['layout'] === 'aayah' || search['layout'] === 'mushaf'
          ? search['layout']
          : undefined,
      origin: search['origin'] === 1 ? 1 : undefined,
      ayah,
      page: typeof value === 'number' && validPage(value) ? value : 1,
      start: start.success ? start.data : undefined,
      view: search['view'] === 'word' && word.success ? 'word' : 'read',
      word: word.success && search['view'] === 'word' ? word.data : undefined,
    }
  },
  search: { middlewares: [retainSearchParams(['origin', 'layout'])] },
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
  const { page, view, word, origin, start, ayah, layout, find } =
    rootRoute.useSearch()
  const learningClient = useMemo(
    () =>
      accountId && getAccessToken
        ? createLearningClient(getSupabaseConfig(), () =>
            getAccessToken(accountId),
          )
        : undefined,
    [accountId, getAccessToken],
  )
  const [selected, setSelected] = useState<Pick<
    MushafWordActivation,
    'ref' | 'text'
  > | null>(null)
  const [controlsOpen, setControlsOpen] = useState(false)
  const restoreControlsFocus = useRef(false)
  const [preferences] = useState(getReadingPreferences)
  const [hintDismissed, setHintDismissed] = useState(
    preferences?.hintDismissed ?? false,
  )
  const [storageUnavailable, setStorageUnavailable] = useState(!preferences)
  const savePreference = useCallback(
    (key: string, value: string) => {
      if (storageUnavailable) return

      try {
        localStorage.setItem(key, value)
      } catch {
        setStorageUnavailable(true)
      }
    },
    [storageUnavailable],
  )
  const [findView, setFindView] = useState<FindView | undefined>(() =>
    find ? 'browse' : undefined,
  )
  const [findDestination, setFindDestination] = useState<string>()
  const [returnToWordSearch, setReturnToWordSearch] = useState(false)
  const readingArea = useRef<HTMLElement>(null)
  const readingScroll = useRef<
    { readonly page: number; readonly top: number } | undefined
  >(undefined)
  const resultsButton = useRef<HTMLButtonElement>(null)
  const [showKnownHighlights, setShowKnownHighlights] = useState(true)
  const [meaning, setMeaning] = useState('Meaning unavailable')
  const [attempt, setAttempt] = useState(0)
  const [pageAttempt, setPageAttempt] = useState(0)
  const [fallbackPage, setFallbackPage] = useState<number>()
  const [missingOccurrence, setMissingOccurrence] = useState<WordReference>()
  const [navigationError, setNavigationError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement | null>(null)
  const controls = useRef<HTMLElement>(null)
  const pageNavigation = useRef<HTMLElement>(null)
  const controlsToggle = useRef<HTMLButtonElement>(null)
  const focusRevealedControls = useRef<'read' | 'find' | undefined>(undefined)
  const controlsReadButton = useRef<HTMLButtonElement>(null)
  const controlsFindButton = useRef<HTMLButtonElement>(null)
  const findCheckpoint = useRef<{
    readonly from: string
    readonly aayah: string
  } | null>(null)
  const wordElements = useRef(new Map<WordReference, HTMLButtonElement>())
  const selectedReference = useRef<WordReference | null>(null)
  const pendingFocus = useRef<WordReference | null>(null)
  const pendingLookupReveal = useRef<WordReference | undefined>(undefined)
  const pendingAyahReveal = useRef<WordReference | undefined>(undefined)
  const navigationSequence = useRef(0)
  const translations = useRef<Record<string, string> | null>(null)
  const translationRequest = useRef<Promise<Record<string, string>> | null>(
    null,
  )
  const source = useMemo(() => createQulSource(), [])
  const [savedPlace, setSavedPlace] = useState(() => {
    const saved = preferences?.page

    return !origin &&
      (word || ayah || start) &&
      saved !== undefined &&
      validPage(saved) &&
      saved !== page
      ? saved
      : undefined
  })
  const libraryReferrer = useMemo(() => {
    if (!origin || !document.referrer) return undefined

    const source = new URL(document.referrer)
    if (
      source.origin === window.location.origin &&
      source.pathname === vocabularyLibraryPath
    )
      return source.pathname + source.search

    return undefined
  }, [origin])
  const navigate = rootRoute.useNavigate()
  const findOpen = findView !== undefined && findView !== 'closed'
  const canReturnToResults = ayah !== undefined && ayah === findDestination
  const highlightedWord = selected?.ref ?? start
  const highlightedWords = highlightedWord ? [highlightedWord] : undefined
  const lookupReference = findOpen || controlsOpen ? undefined : selected?.ref

  // biome-ignore lint/correctness/useExhaustiveDependencies: A layout change mounts different word elements.
  useLayoutEffect(() => {
    pendingLookupReveal.current = undefined

    const element = lookupReference && wordElements.current.get(lookupReference)

    if (element) element.scrollIntoView?.({ block: 'nearest' })
    else pendingLookupReveal.current = lookupReference

    if (
      selected ||
      controlsOpen ||
      !readingScroll.current ||
      !readingArea.current
    )
      return

    if (readingScroll.current.page === page)
      readingArea.current.scrollTop = readingScroll.current.top

    readingScroll.current = undefined
  }, [controlsOpen, layout, lookupReference, page, selected])

  useLayoutEffect(() => {
    const reference = wordReferenceSchema.safeParse(`${ayah}:1`)
    pendingAyahReveal.current = undefined

    if (view === 'word' || !reference.success) return
    if (getLibraryOrigin(reference.data).page !== page) return

    const element = wordElements.current.get(reference.data)
    if (element) element.scrollIntoView?.({ block: 'nearest' })
    else pendingAyahReveal.current = reference.data
  }, [ayah, page, view])

  useEffect(() => {
    if (canReturnToResults && findView === 'closed' && view === 'read') {
      resultsButton.current?.focus({ preventScroll: true })
    }
  }, [canReturnToResults, findView, view])

  useEffect(() => {
    const target = focusRevealedControls.current
    if (!controlsOpen || findOpen || !target) return

    focusRevealedControls.current = undefined
    const element =
      target === 'read'
        ? controlsReadButton.current
        : controlsFindButton.current
    element?.focus({ preventScroll: true })
  }, [controlsOpen, findOpen])

  useEffect(() => {
    function restoreFind() {
      const checkpoint = findCheckpoint.current
      if (!checkpoint) return

      if (window.location.search === checkpoint.from) {
        setFindView('results')
      } else if (
        new URLSearchParams(window.location.search).get('ayah') ===
        checkpoint.aayah
      ) {
        setFindView('closed')
      }
    }

    window.addEventListener('popstate', restoreFind)
    return () => window.removeEventListener('popstate', restoreFind)
  }, [])

  useEffect(() => {
    function restoreReadingMode(event: PageTransitionEvent) {
      if (!event.persisted) return

      restoreControlsFocus.current = controlsOpen
      setControlsOpen(false)
    }

    window.addEventListener('pageshow', restoreReadingMode)
    return () => window.removeEventListener('pageshow', restoreReadingMode)
  }, [controlsOpen])

  useLayoutEffect(() => {
    if (controlsOpen || !restoreControlsFocus.current) return

    restoreControlsFocus.current = false
    controlsToggle.current?.focus({ preventScroll: true })
  }, [controlsOpen])

  useEffect(
    () => () => {
      navigationSequence.current += 1
    },
    [],
  )

  const getPageWords = useCallback(
    async (number: number) => {
      if (layout === 'aayah') return source.loadWords(number, {})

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
    [layout, source],
  )

  const learning = useVocabularyLearning({
    client: learningClient,
    accountId,
    layout,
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
      if (sequence !== navigationSequence.current) return

      setNavigationError(
        `Unable to load the ${direction === 1 ? 'next' : 'previous'} word`,
      )
    }
  }

  const selectLinkedWord = useCallback(
    (words: readonly Word[] | undefined) => {
      if (!word) return

      if (!words) {
        setSelected(null)
        return
      }

      const selectedWord = words.find((token) => token.ref === word)

      if (!selectedWord?.ref) {
        setMissingOccurrence(word)
        setSelected(null)
        return
      }

      setMissingOccurrence(undefined)
      const { ref, text } = selectedWord
      selectedReference.current = ref
      setSelected((previous) =>
        previous?.ref === ref && previous.text === text
          ? previous
          : { ref, text },
      )
    },
    [word],
  )

  useEffect(() => {
    navigationSequence.current += 1

    if (view !== 'word' || !word) {
      setSelected(null)
      return
    }

    if (layout === 'aayah') return

    let current = true
    const pageResource = acquirePage(page, source, pageAttempt > 0)

    void pageResource.ready
      .then((loaded) => {
        if (!current || !loaded) return

        selectLinkedWord(
          loaded.lines.flatMap((line) =>
            line.type === 'ayah' ? line.tokens : [],
          ),
        )
      })
      .catch(() => {
        if (current) setSelected(null)
      })

    return () => {
      current = false
      pageResource.release()
    }
  }, [layout, page, pageAttempt, source, view, word, selectLinkedWord])

  useEffect(() => {
    if (!origin && !savedPlace && !canReturnToResults)
      savePreference(pageKey, String(page))
  }, [origin, page, savedPlace, canReturnToResults, savePreference])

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
    const needsSignIn = session?.status === 'guest' || learning.expiredAction

    if (learningEnabled && selected && needsSignIn)
      return renderLearningSignIn(selected.ref)
    if (!learning.action) return null

    return (
      <LearningActions
        action={learning.action}
        canUndo={learning.canUndo}
        pending={learning.pending}
        retryAction={learning.retryAction}
        onAction={(action) => void learning.saveWordLearningAction(action)}
      />
    )
  }

  function renderLearningSignIn(ref: WordReference) {
    const search = new URLSearchParams({
      page: String(page),
      view: 'word',
      word: ref,
    })
    if (layout) search.set('layout', layout)
    if (ayah) search.set('ayah', ayah)
    if (origin) search.set('origin', String(origin))

    const returnUrl = new URL(
      `${import.meta.env.BASE_URL}quran-vocabulary/?${search}`,
      window.location.origin,
    )

    if (!learning.expiredAction) {
      return (
        <AccountLink href={getSignInHref(returnUrl)}>
          Sign in to track words
        </AccountLink>
      )
    }

    const signIn = new URL(getSignInHref(returnUrl), window.location.origin)
    signIn.searchParams.set('reason', 'expired')

    return (
      <div className="grid justify-items-start gap-2">
        <ReaderAlert>
          Your session expired.{' '}
          {learning.expiredAction === 'learn'
            ? 'This word is still unmarked.'
            : 'This change was not saved.'}
        </ReaderAlert>
        <AccountLink href={signIn.pathname + signIn.search}>
          Sign in again
        </AccountLink>
      </div>
    )
  }

  function openFindResult(chapter: number, verse: number) {
    const ayah = `${chapter}:${verse}`
    const { page: resultPage } = getLibraryOrigin(`${ayah}:1`)
    findCheckpoint.current = { from: window.location.search, aayah: ayah }

    navigationSequence.current += 1
    setSelected(null)
    setControlsOpen(false)
    setFindDestination(ayah)
    setFindView('closed')
    void navigate({
      search: { page: resultPage, ayah, view: 'read', word: undefined },
    })
  }

  function activateWord(word: MushafWordActivation) {
    if (!selected && !controlsOpen && readingArea.current)
      readingScroll.current = { page, top: readingArea.current.scrollTop }
    setControlsOpen(false)
    setReturnToWordSearch(false)
    navigationSequence.current += 1
    setNavigationError(null)
    selectedReference.current = word.ref
    setSelected(word)
    void navigate({
      search: { page, ayah, view: 'word', word: word.ref },
    })
  }

  function registerWord(ref: WordReference, element: HTMLButtonElement | null) {
    if (!element) {
      wordElements.current.delete(ref)
      return
    }

    wordElements.current.set(ref, element)
    if (pendingLookupReveal.current === ref) {
      pendingLookupReveal.current = undefined
      element.scrollIntoView?.({ block: 'nearest' })
    }

    if (pendingAyahReveal.current === ref) {
      pendingAyahReveal.current = undefined
      element.scrollIntoView?.({ block: 'nearest' })
    }

    if (pendingFocus.current !== ref) return

    pendingFocus.current = null

    if (document.activeElement === heading.current) element.focus()
  }

  function closeControls() {
    setControlsOpen(false)
    controlsToggle.current?.focus({ preventScroll: true })
  }

  function changePage(nextPage: number) {
    setSavedPlace(undefined)
    void navigate({ search: { page: nextPage, view: 'read', word: undefined } })
  }

  function changeLayout(layout: 'mushaf' | 'aayah') {
    void navigate({ search: { page, view, word, ayah, start, origin, layout } })
  }

  const readerTools = controlsOpen && !findOpen && (
    <ReaderTools
      panelRef={controls}
      onClose={closeControls}
      readButton={controlsReadButton}
      aayahView={layout === 'aayah'}
      onChangeLayout={() => {
        closeControls()
        changeLayout(layout === 'aayah' ? 'mushaf' : 'aayah')
      }}
      highlights={
        learningClient
          ? {
              enabled: showKnownHighlights,
              toggle: () => setShowKnownHighlights((visible) => !visible),
            }
          : undefined
      }
      coverage={
        learningClient && (
          <PageCoverage
            coverage={learning.coverage}
            unverified={learning.unverified}
            onRetry={learning.lookupFailed ? learning.refresh : undefined}
          />
        )
      }
    />
  )

  function toggleControls() {
    if (controlsOpen) {
      closeControls()
      return
    }

    if (!selected && readingArea.current)
      readingScroll.current = { page, top: readingArea.current.scrollTop }

    setControlsOpen(true)
  }

  const pageControls = (
    <ReaderNavigation
      findButton={controlsFindButton}
      onFind={() => setFindView('browse')}
      onClose={closeControls}
      showVocabulary={learningEnabled}
      page={page}
      controlsOpen={controlsOpen}
      controlsToggle={controlsToggle}
      navigationRef={pageNavigation}
      onPageChange={changePage}
      onToggleControls={(event) => {
        focusRevealedControls.current =
          !controlsOpen &&
          event.detail === 0 &&
          event.currentTarget === document.activeElement
            ? 'read'
            : undefined
        toggleControls()
      }}
    />
  )
  const wordDetails = !controlsOpen && !findOpen && selected && (
    <WordDialog
      selected={selected}
      loadingWord={
        selected !== null && view === 'word' && word !== selected.ref
      }
      meaning={meaning}
      learningLookupFailed={learning.lookupFailed}
      learningUnverified={learning.selectedUnverified}
      learningRemovalChanged={learning.removalChanged}
      onRetryLearning={learning.refresh}
      learning={renderLearningControls()}
      navigationError={navigationError}
      onFind={() => setFindView('search')}
      focusSearchOnOpen={returnToWordSearch}
      onDismiss={() => {
        navigationSequence.current += 1
        const ref = view === 'word' && word ? word : selectedReference.current
        const element = ref ? wordElements.current.get(ref) : undefined

        if (element)
          element.focus({ preventScroll: readingScroll.current?.page === page })
        else if (ref) {
          pendingFocus.current = ref
          heading.current?.focus({ preventScroll: true })
        }

        setReturnToWordSearch(false)
        setSelected(null)
        void navigate({
          search: { page, ayah, view: 'read', word: undefined },
        })
      }}
      onPrevious={() => void showWord(-1)}
      onNext={() => void showWord(1)}
      onRetryMeaning={() => setAttempt((value) => value + 1)}
    />
  )

  return (
    <div
      className={`${prototypeShellClassName} ${vocabularyTypeClassName} flex h-dvh flex-col bg-ui-background`}
    >
      <ReaderLayout
        readingArea={readingArea}
        onToggleControls={toggleControls}
        navigation={
          <>
            {!hintDismissed &&
              !origin &&
              !lookupReference &&
              !controlsOpen &&
              !ayah &&
              !start && (
                <aside
                  aria-label="Word lookup hint"
                  className={`flex items-center justify-between gap-2 bg-ui-surface px-2 text-sm ${storageUnavailable ? 'shrink-0' : 'absolute inset-x-0 top-[env(safe-area-inset-top)] z-10'}`}
                >
                  <p className="m-0">
                    Tap a word for its meaning or the margin for controls.
                  </p>
                  <IconButton
                    icon="close"
                    label="Dismiss word lookup hint"
                    onClick={() => {
                      savePreference(hintKey, 'true')
                      setHintDismissed(true)
                      controlsToggle.current?.focus({ preventScroll: true })
                    }}
                  />
                </aside>
              )}

            {pageControls}
          </>
        }
        tools={readerTools || wordDetails}
        notice={
          <>
            {storageUnavailable && (
              <p className="m-0 px-3 py-1 text-center text-sm" role="status">
                Reading preferences are unavailable. Your place won’t be saved.
              </p>
            )}
            {layout === 'aayah' && page === fallbackPage && (
              <MushafFallback
                retry={async () => {
                  const resource = acquirePage(page, source, true)
                  try {
                    return Boolean(await resource.ready)
                  } finally {
                    resource.release()
                  }
                }}
                onRestore={() => {
                  heading.current?.focus({ preventScroll: true })
                  setFallbackPage(undefined)
                  changeLayout('mushaf')
                }}
              />
            )}
            {origin && !controlsOpen && (
              <OccurrenceReturn
                unavailable={missingOccurrence === word && word !== undefined}
                libraryReferrer={libraryReferrer}
              />
            )}
            {savedPlace && !controlsOpen && !canReturnToResults && (
              <Button
                icon="back"
                variant="ghost"
                size="compact"
                className="self-start"
                onClick={() => {
                  heading.current?.focus({ preventScroll: true })
                  changePage(savedPlace)
                }}
              >
                Return to saved place
              </Button>
            )}
            {ayah && !controlsOpen && (
              <div className="flex flex-wrap items-center justify-center gap-2 border-b border-ui-border bg-ui-surface px-3 py-1 text-center text-sm text-ui-foreground">
                <p role="status" className="m-0">
                  Search result: {ayah}
                </p>
                {canReturnToResults && (
                  <Button
                    icon="back"
                    ref={resultsButton}
                    variant="ghost"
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
                className="m-0 border-b border-ui-border bg-ui-surface px-3 py-2 text-center text-sm text-ui-foreground"
              >
                The highlighted word marks the start of the chapter.
              </p>
            )}
          </>
        }
      >
        <h1 ref={heading} tabIndex={-1} className="sr-only">
          Quran vocabulary reader
        </h1>
        {layout === 'aayah' ? (
          <AayahPage
            key={page}
            page={page}
            getWords={source.loadWords}
            onWords={selectLinkedWord}
            selected={highlightedWord}
            aayah={ayah}
            knownWords={learning.knownWords}
            showKnownHighlights={showKnownHighlights}
            onWordActivate={activateWord}
            onWordElement={registerWord}
          />
        ) : (
          <MushafPage
            arrowKeyNavigation
            number={page}
            source={source}
            highlightedWords={highlightedWords}
            highlightedAyah={ayah}
            knownWords={learning.knownWords}
            showKnownHighlights={showKnownHighlights}
            recoveryActions={
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  icon="read"
                  size="compact"
                  variant="ghost"
                  onClick={() => {
                    heading.current?.focus({ preventScroll: true })
                    setFallbackPage(page)
                    changeLayout('aayah')
                  }}
                >
                  Read in Aayah view
                </Button>
                <Button
                  icon="chapters"
                  size="compact"
                  variant="ghost"
                  onClick={() => setFindView('browse')}
                >
                  Browse chapters
                </Button>
              </div>
            }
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
              if (nextPage !== undefined) changePage(nextPage)
            }}
            onWordActivate={activateWord}
            onWordElement={registerWord}
          />
        )}
      </ReaderLayout>
      <Suspense fallback={<p role="status">Loading Find…</p>}>
        {findView && (
          <ReaderFind
            view={findView}
            page={page}
            showVocabulary={learningEnabled}
            loadWords={source.loadWords}
            onJump={(nextPage) => {
              setFindView('closed')
              setControlsOpen(false)
              changePage(nextPage)
            }}
            onViewChange={setFindView}
            onSelect={openFindResult}
            onClose={() => {
              setReturnToWordSearch(selected !== null)
              if (controlsOpen) focusRevealedControls.current = 'find'
              setFindView('closed')
              if (find) {
                void navigate({
                  replace: true,
                  search: { page, view, word, origin, start, ayah, layout },
                })
              }
            }}
          />
        )}
      </Suspense>
    </div>
  )
}
