import { WordLearningControls } from './word-learning-controls'
import { AddToReview } from './review/add-to-review'
import { reviewEnabled } from './review/client'
import { parseReaderSearch } from './reader-search'
import { useWordNavigation } from './use-word-navigation'
import { vocabularyTypeClassName } from './vocabulary-type'
import { Button, IconButton } from '@scratch-pages/ui'
import { useMemo, useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import {
  locateAayahPage,
  getAayahReference,
} from '../src/features/study/study-mushaf-location'
import {
  createRootRouteWithContext,
  createRouter,
  retainSearchParams,
  RouterProvider,
} from '@tanstack/react-router'
import {
  MushafPage,
  type WordReference,
} from '../src/features/mushaf/mushaf-page'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { usePageKeys } from '../src/features/mushaf/use-page-keys'
import {
  LayoutSettings,
  useReadingControls,
} from '../src/features/mushaf/reading-controls'
import { useReadingEdition } from '../src/app/reading-settings'
import { acquirePage } from '../src/features/mushaf/mushaf-resources'
import { WordDialog } from './word-dialog'
import { usePrototypeSession } from '../src/app/prototype-layout'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import type { ReaderAuth } from '../src/app/reader-account'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createLearningClient } from './learning-client'
import { useVocabularyLearning } from './use-vocabulary-learning'
import { PageCoverage } from './page-coverage'
import { getLibraryOrigin } from './library/library-origin'
import { ReaderNavigation } from './reader-navigation'
import { ReaderLayout } from './reader-layout'
import { AayahPage } from './aayah-view'
import { MushafFallback } from './mushaf-fallback'
import { OccurrenceReturn } from './library/occurrence-return'
import { vocabularyLibraryPath } from './paths'
import { ReaderTools } from './reader-tools'
import { PagePractice } from './review/page-practice'

import { DeferredReaderFind } from './search/deferred-reader-find'
import { useFindHistory } from './search/use-find-history'
import { useReaderControls } from './use-reader-controls'
import { useWordMeaning } from '../src/features/qul/use-word-meaning'
import { useReadingPreferences } from './use-reading-preferences'

type Context = {
  readonly getAccessToken: ReaderAuth['getAccountAccessToken']
}

const rootRoute = createRootRouteWithContext<Context>()({
  validateSearch: parseReaderSearch,
  search: { middlewares: [retainSearchParams(['origin', 'layout'])] },
  component: Reader,
})

export default function VocabularyReader({ getAccessToken }: Context) {
  const [router] = useState(() =>
    createRouter({
      routeTree: rootRoute,
      basepath: `${import.meta.env.BASE_URL}quran-vocabulary-tracker`,
      context: { getAccessToken },
    }),
  )

  return <RouterProvider router={router} />
}

function Reader() {
  const search = rootRoute.useSearch()
  const navigate = rootRoute.useNavigate()
  const edition = useReadingEdition()
  const source = useMemo(() => createEditionSource(edition), [edition])
  const client = useAccountQueryClient()
  const occurrence = search.word ?? search.start
  const aayah = occurrence ? getAayahReference(occurrence) : search.ayah
  const verify = edition === 'foundation-1441h' && Boolean(aayah)
  const result = useQuery(
    {
      queryKey: ['passage', edition, aayah, occurrence],
      enabled: verify,
      staleTime: Infinity,
      queryFn: ({ signal }) => {
        if (!aayah) throw new Error('Missing reference')

        return locateAayahPage(source, search.page, aayah, signal, occurrence)
      },
    },
    client,
  )
  const target = occurrence ?? (aayah && `${aayah}:1`)
  const indexedPage = target
    ? getLibraryOrigin(target, edition).page
    : search.page
  const destination = verify ? result.data : indexedPage

  useEffect(() => {
    if (!destination || destination === search.page) return

    void navigate({ replace: true, search: { ...search, page: destination } })
  }, [destination, navigate, search])

  if (verify && result.isError)
    return (
      <main>
        <p role="alert">Could not find this passage.</p>

        <Button onClick={() => void result.refetch()}>Retry</Button>
      </main>
    )

  if (destination !== search.page)
    return (
      <main>
        <p role="status">Finding passage…</p>
      </main>
    )

  return (
    <ReaderContent
      source={source}
      rememberWord={(word, page) => {
        if (edition !== 'foundation-1441h') return

        client.setQueryData(
          ['passage', edition, getAayahReference(word), word],
          page,
        )
      }}
    />
  )
}

function ReaderContent({
  source,
  rememberWord,
}: {
  readonly source: ReturnType<typeof createEditionSource>
  readonly rememberWord: (word: WordReference, page: number) => void
}) {
  const learningEnabled =
    import.meta.env.VITE_QURAN_VOCABULARY_LEARNING === 'true'
  const session = usePrototypeSession()
  const accountId =
    learningEnabled && session?.status === 'authenticated'
      ? session.identity.id
      : undefined
  const { getAccessToken } = rootRoute.useRouteContext()
  const search = rootRoute.useSearch()
  const { page, view, word, origin, start, ayah, layout, find } = search
  const reading = useReadingControls('Vocabulary Tracker')
  const learningClient = useMemo(
    () =>
      accountId && getAccessToken
        ? createLearningClient(getSupabaseConfig(), () =>
            getAccessToken(accountId),
          )
        : undefined,
    [accountId, getAccessToken],
  )
  const {
    findView,
    setFindView,
    resultsButton,
    findOpen,
    canReturnToResults,
    rememberResult,
  } = useFindHistory(Boolean(find), ayah, view)
  const {
    savedPlace,
    clearSavedPlace,
    hintDismissed,
    storageUnavailable,
    dismissHint,
  } = useReadingPreferences(search, canReturnToResults)
  const {
    controlsOpen,
    setControlsOpen,
    closeControls,
    controls,
    pageNavigation,
    controlsToggle,
    controlsReadButton,
    controlsFindButton,
    focusRevealedControls,
  } = useReaderControls(findOpen)
  const [showKnownHighlights, setShowKnownHighlights] = useState(true)
  const [pageAttempt, setPageAttempt] = useState(0)
  const [fallbackPage, setFallbackPage] = useState<number>()
  const edition = source.edition
  const navigate = rootRoute.useNavigate()
  const {
    heading,
    lookupReference,
    readingArea,
    rememberScroll,
    selected,
    clearSelection,
    returnToWordSearch,
    setReturnToWordSearch,
    missingOccurrence,
    navigationError,
    getPageWords,
    showWord,
    selectLinkedWord,
    activateWord,
    registerWord,
    dismissWord,
  } = useWordNavigation({
    navigate: (options) => {
      const { word, page } = options.search

      if (word) rememberWord(word, page)

      return navigate(options)
    },
    search,
    source,
    pageAttempt,
    controlsOpen,
    findOpen,
    onActivate: () => setControlsOpen(false),
  })
  const [reviewOpen, setReviewOpen] = useState(false)
  const { meaning, hasTranslation, retryMeaning, loadMeanings } =
    useWordMeaning(selected)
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
  const highlightedWord = selected?.ref ?? start
  const highlightedWords = highlightedWord ? [highlightedWord] : undefined
  const learning = useVocabularyLearning({
    client: learningClient,
    accountId,
    layout,
    page,
    getPageWords,
    selectedRef: selected?.ref,
    hasTranslation,
  })

  function openFindResult(chapter: number, verse: number) {
    const ayah = `${chapter}:${verse}`
    const { page: resultPage } = getLibraryOrigin(`${ayah}:1`, edition)
    rememberResult(ayah)

    clearSelection()
    setControlsOpen(false)
    void navigate({
      search: { page: resultPage, ayah, view: 'read', word: undefined },
    })
  }

  function changePage(nextPage: number) {
    clearSavedPlace()
    void navigate({ search: { page: nextPage, view: 'read', word: undefined } })
  }

  usePageKeys(page, source.pageCount, (nextPage) => {
    if (readingArea.current?.contains(document.activeElement)) return

    changePage(nextPage)
  })

  function changeLayout(layout: 'mushaf' | 'aayah') {
    void navigate({ search: { page, view, word, ayah, start, origin, layout } })
  }

  const readerTools = controlsOpen && !findOpen && (
    <ReaderTools
      onReview={
        reviewEnabled && edition !== 'foundation-1441h'
          ? () => setReviewOpen(true)
          : undefined
      }
      layoutSettings={
        layout !== 'aayah' && <LayoutSettings controls={reading} page={page} />
      }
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

    rememberScroll()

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
      learning={
        <>
          <WordLearningControls
            learning={learning}
            guest={session?.status === 'guest'}
            enabled={learningEnabled}
            word={selected.ref}
            location={search}
          />

          {reviewEnabled &&
            edition !== 'foundation-1441h' &&
            learningClient &&
            hasTranslation &&
            !learning.lookupFailed &&
            learning.verifiedWords?.has(selected.ref) && (
              <AddToReview
                key={JSON.stringify([accountId, selected.ref])}
                client={learningClient.review}
                word={selected.ref}
              />
            )}
        </>
      }
      navigationError={navigationError}
      onFind={() => setFindView('search')}
      focusSearchOnOpen={returnToWordSearch}
      onDismiss={dismissWord}
      onPrevious={() => void showWord(-1)}
      onNext={() => void showWord(1)}
      onRetryMeaning={retryMeaning}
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
                      dismissHint()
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
          Quran Vocabulary Tracker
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
            reading={reading}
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

      {reviewEnabled && reviewOpen && (
        <PagePractice
          review={learningClient?.review}
          key={JSON.stringify([accountId, edition, page])}
          learning={learning}
          source={source}
          page={page}
          getPageWords={getPageWords}
          loadMeanings={loadMeanings}
          onClose={() => {
            setReviewOpen(false)
            closeControls()
          }}
        />
      )}

      {findView && (
        <DeferredReaderFind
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
    </div>
  )
}
