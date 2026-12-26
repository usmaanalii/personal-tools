import { arabicFontClassName } from '../src/features/quran/arabic-presentation'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Button, IconButton } from '@scratch-pages/ui'
import { VerseView } from './verse-view'
import { BookmarkList } from './bookmark-list'
import { ChapterList } from './chapter-list'
import {
  ChapterBrowser,
  ChapterSearch,
  type ChapterView,
} from '@prototype/src/components/chapter-browser'
import { ReaderLayout } from './reader-layout'
import { ReadingNavigation } from './reading-navigation'
import { ReadingPanel } from './reading-panel'
import type { Chapter } from '../src/features/quran/quran-api'
import { useChapters } from '@prototype/src/features/quran/use-chapters'
import { useReader } from './use-reader'
import { useReaderBookmarks } from './use-reader-bookmarks'
import { ReaderLoading, VerseSkeleton } from './reader-loading'
import { WordAvailabilityLegend } from '../src/features/word-availability'
import { SearchPanel } from '@prototype/src/features/quran/search/search-panel'
import { useWordSelection } from './use-word-selection'
import { ReaderWordDetails } from './reader-word-details'

const destinations = [
  { id: 'read', label: 'Read' },
  { id: 'search', label: 'Search', icon: 'search' },
  { id: 'chapters', label: 'Chapters' },
  { id: 'bookmarks', label: 'Bookmarks', icon: 'bookmark' },
] as const

export default function QuranReader({
  toolbar,
}: {
  readonly toolbar: ReactNode
}) {
  const { state, retry } = useChapters()
  if (state.status === 'loading') return <ReaderLoading toolbar={toolbar} />
  if (state.status === 'error')
    return (
      <ReaderLoading
        failure={{ message: state.message, onRetry: retry }}
        toolbar={toolbar}
      />
    )
  return <Reader chapters={state.chapters} toolbar={toolbar} />
}

function Reader({
  chapters,
  toolbar,
}: {
  readonly chapters: [Chapter, ...Chapter[]]
  readonly toolbar: ReactNode
}) {
  const navigation = useRef<HTMLDivElement>(null)
  const chapterSearchToggle = useRef<HTMLButtonElement>(null)
  const readingHeading = useRef<HTMLHeadingElement>(null)
  const browsingHeading = useRef<HTMLHeadingElement>(null)
  const searchHeading = useRef<HTMLHeadingElement>(null)
  const { reading, actions } = useReader(chapters)
  const {
    selected,
    chapter,
    previousChapter,
    nextChapter,
    page,
    current,
    verses,
    key,
    activeVerse,
  } = reading
  const bookmarks = useReaderBookmarks(chapters, selected)
  const {
    bookmarked,
    savedChapters,
    savedVerses,
    isVerseSaved,
    toggleSavedVerse,
    toggleChapterBookmark,
  } = bookmarks
  const {
    openChapter,
    openSavedVerse,
    activateVerse,
    previousPage,
    nextPage,
    retryVerses,
    retryGrammar,
    commitWordPage,
  } = actions
  const wordSelection = useWordSelection({
    verses,
    verseCount: chapter.verses,
    page,
    commitPage: commitWordPage,
  })
  const [query, setQuery] = useState('')
  const [referenceError, setReferenceError] = useState('')
  const [navigationError, setNavigationError] = useState('')
  const [highlightedVerse, setHighlightedVerse] = useState<number | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [view, setView] = useState<'read' | 'search' | ChapterView>('read')
  const viewChanged = useRef(false)
  const readingPositionPx = useRef(0)
  const searchPositionPx = useRef(0)
  const searchFocus = useRef<HTMLElement | null>(null)
  const searchContainer = useRef<HTMLDivElement>(null)
  const savedVerseJump = useRef<number | null>(null)
  const savedVerseButton = useRef<HTMLButtonElement>(null)
  const searchVerse = useRef<HTMLElement>(null)
  const pendingSearchVerse = useRef<number | null>(null)
  const visibleChapters = chapters.filter((item) =>
    `${item.name} ${item.meaning} ${item.id}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  const changeView = (destination: typeof view) => {
    if (destination === view) return
    if (view === 'read') {
      wordSelection.clear()
      readingPositionPx.current = window.scrollY
      savedVerseJump.current = null
      pendingSearchVerse.current = null
      setHighlightedVerse(null)
    }
    const focused = document.activeElement
    const searchTarget =
      focused instanceof HTMLElement &&
      searchContainer.current?.contains(focused)
        ? focused
        : null

    if (view === 'search') {
      searchPositionPx.current = window.scrollY
      searchFocus.current = searchTarget
    }
    viewChanged.current = true
    setView(destination)
  }
  useLayoutEffect(() => {
    if (!viewChanged.current) return
    viewChanged.current = false
    const browse = { heading: browsingHeading.current, positionPx: 0 }
    const { heading, positionPx } = {
      read: {
        heading: readingHeading.current,
        positionPx: readingPositionPx.current,
      },
      search: {
        heading: searchHeading.current,
        positionPx: searchPositionPx.current,
      },
      chapters: browse,
      bookmarks: browse,
    }[view]

    if (view === 'search' && searchFocus.current?.isConnected)
      searchFocus.current.focus({ preventScroll: true })
    else if (positionPx === 0) heading?.focus({ preventScroll: true })
    if (document.scrollingElement)
      document.scrollingElement.scrollTop = positionPx
    if (view === 'read' && positionPx > 0) {
      const topPx = navigation.current?.getBoundingClientRect().bottom ?? 0
      const verse = Array.from(
        document.querySelectorAll<HTMLElement>('.verse-list article'),
      ).find((item) => item.getBoundingClientRect().bottom > topPx)
      verse?.focus({ preventScroll: true })
    }
  }, [view])
  useLayoutEffect(() => {
    const button = savedVerseButton.current
    if (
      view !== 'read' ||
      current.status !== 'ready' ||
      savedVerseJump.current === null
    )
      return
    savedVerseJump.current = null

    if (document.activeElement !== readingHeading.current) return

    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'center' })
  }, [view, current])
  useLayoutEffect(() => {
    if (
      view !== 'read' ||
      current.status !== 'ready' ||
      pendingSearchVerse.current === null
    )
      return
    pendingSearchVerse.current = null
    const verse = searchVerse.current

    if (!verse) {
      setHighlightedVerse(null)
      setNavigationError('The requested verse is unavailable.')
      return
    }

    if (document.activeElement !== readingHeading.current) {
      setHighlightedVerse(null)
      return
    }

    verse.focus({ preventScroll: true })
    verse.scrollIntoView({ block: 'start' })

    const navigationBottomPx =
      navigation.current?.getBoundingClientRect().bottom ?? 0
    const overlapPx = navigationBottomPx - verse.getBoundingClientRect().top
    if (overlapPx > 0) window.scrollBy({ top: -overlapPx, behavior: 'instant' })
    const timer = window.setTimeout(() => setHighlightedVerse(null), 2000)
    return () => {
      window.clearTimeout(timer)
      setHighlightedVerse(null)
    }
  }, [view, current])
  const selectChapter = (id: number) => {
    savedVerseJump.current = null
    pendingSearchVerse.current = null
    setNavigationError('')
    readingPositionPx.current = 0
    openChapter(id)
    changeView('read')
  }
  const focusReading = () => {
    wordSelection.clear()
    savedVerseJump.current = null
    pendingSearchVerse.current = null
    setHighlightedVerse(null)
    setNavigationError('')
    readingHeading.current?.focus({ preventScroll: true })
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0
  }
  const navigateToVerse = (chapterId: number, verseNumber: number) => {
    setNavigationError('')
    if (
      chapterId < 1 ||
      chapterId > 114 ||
      verseNumber < 1 ||
      verseNumber > 286
    ) {
      setReferenceError('Enter a valid chapter and verse reference.')
      return
    }
    const target = chapters.find((item) => item.id === chapterId)
    if (!target) {
      setReferenceError('This chapter is unavailable in the current content.')
      return
    }
    if (verseNumber > target.verses) {
      setReferenceError('Enter a valid chapter and verse reference.')
      return
    }
    setReferenceError('')
    pendingSearchVerse.current = verseNumber
    setHighlightedVerse(verseNumber)
    readingPositionPx.current = 0
    openChapter(chapterId, verseNumber)
    changeView('read')
  }

  return (
    <ReaderLayout
      navigation={
        <div
          ref={navigation}
          className="reader-navigation sticky inset-x-0 top-0 z-10 bg-ui-surface pt-[env(safe-area-inset-top)] [html:has(&)]:scroll-pt-[calc(3.5rem+env(safe-area-inset-top))]"
        >
          <nav
            aria-label="Reader controls"
            className="flex min-h-14 flex-wrap items-center justify-between gap-1 border-0 border-b border-solid border-ui-border px-[max(0.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] py-1 sm:justify-center max-sm:[&_button[aria-haspopup=dialog]_span]:hidden"
          >
            {toolbar}

            {destinations.map((destination) => {
              const action = {
                'aria-pressed': view === destination.id,
                onClick: () => changeView(destination.id),
              }

              if ('icon' in destination)
                return (
                  <IconButton
                    key={destination.id}
                    icon={destination.icon}
                    label={destination.label}
                    className="transition-none"
                    {...action}
                  />
                )

              return (
                <Button
                  key={destination.id}
                  variant="ghost"
                  size="compact"
                  className="min-w-0 wrap-anywhere transition-none max-sm:px-1"
                  {...action}
                >
                  {destination.label}
                </Button>
              )
            })}
          </nav>
        </div>
      }
    >
      <div ref={searchContainer} hidden={view !== 'search'}>
        <SearchPanel
          headingRef={searchHeading}
          referenceError={referenceError}
          onEdit={() => setReferenceError('')}
          onOpenVerse={navigateToVerse}
        />
      </div>

      {(view === 'chapters' || view === 'bookmarks') && (
        <ChapterBrowser
          total={view === 'chapters' ? chapters.length : bookmarks.count}
          tab={view}
          headingRef={browsingHeading}
          search={
            view === 'chapters' && (
              <>
                <IconButton
                  icon="search"
                  label="Search chapters"
                  ref={chapterSearchToggle}
                  aria-expanded={searchOpen}
                  onClick={() => {
                    if (searchOpen) setQuery('')
                    setSearchOpen(!searchOpen)
                  }}
                />

                {searchOpen && (
                  <ChapterSearch
                    query={query}
                    onQueryChange={setQuery}
                    onClose={() => {
                      setSearchOpen(false)
                      setQuery('')
                      chapterSearchToggle.current?.focus()
                    }}
                  />
                )}
              </>
            )
          }
        >
          {view === 'chapters' ? (
            <ChapterList
              chapters={visibleChapters}
              selectedId={selected}
              onSelect={selectChapter}
            />
          ) : (
            <BookmarkList
              chapters={chapters}
              savedChapters={savedChapters}
              savedVerses={savedVerses}
              onOpenChapter={selectChapter}
              onOpenVerse={(chapterId, verseNumber) => {
                pendingSearchVerse.current = null
                setNavigationError('')
                readingPositionPx.current = 0
                savedVerseJump.current = verseNumber
                openSavedVerse(chapterId, verseNumber)
                changeView('read')
              }}
            />
          )}
        </ChapterBrowser>
      )}

      {view === 'read' && (
        <>
          {navigationError && <p role="alert">{navigationError}</p>}

          {current.status === 'loading' && (
            <p role="status" className="sr-only">
              Loading verses…
            </p>
          )}

          <ReadingPanel
            busy={current.status === 'loading'}
            header={
              <>
                <div className="min-w-0 wrap-anywhere">
                  <h1
                    ref={readingHeading}
                    tabIndex={-1}
                    className="m-0 font-ui-heading text-xl font-semibold"
                  >
                    {chapter.name}
                  </h1>

                  <p className="mt-1 mb-0 text-sm leading-relaxed text-ui-muted">
                    {chapter.meaning} · {chapter.place} · {chapter.verses}{' '}
                    verses
                  </p>
                </div>

                <IconButton
                  icon="bookmark"
                  label="Bookmark this chapter"
                  aria-pressed={bookmarked}
                  onClick={toggleChapterBookmark}
                />
              </>
            }
            ornament={
              selected !== 1 &&
              selected !== 9 &&
              page === 1 && (
                <p
                  className={`${arabicFontClassName} m-0 px-0 pt-[4px] pb-[10px] text-center text-[22px] leading-[normal] text-ui-foreground`}
                  translate="no"
                  lang="ar"
                  dir="rtl"
                >
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </p>
              )
            }
            footer={
              <ReadingNavigation
                page={page}
                hasNextPage={
                  current.status === 'ready' && current.data.nextPage !== null
                }
                previousChapter={previousChapter}
                nextChapter={nextChapter}
                onPreviousPage={() => {
                  previousPage()
                  focusReading()
                }}
                onNextPage={() => {
                  nextPage()
                  focusReading()
                }}
                onOpenChapter={(chapterId) => {
                  openChapter(chapterId)
                  focusReading()
                }}
              />
            }
          >
            {current.status === 'loading' && <VerseSkeleton />}

            {current.status === 'error' && (
              <div>
                <p role="alert">{current.message}</p>

                <Button
                  icon="retry"
                  size="compact"
                  variant="ghost"
                  onClick={() => {
                    readingHeading.current?.focus()
                    retryVerses()
                  }}
                >
                  Retry verses
                </Button>
              </div>
            )}

            {verses.map((verse) => (
              <VerseView
                key={`${key}-${verse.number}`}
                verse={verse}
                chapter={chapter}
                active={
                  activeVerse === verse.number ||
                  highlightedVerse === verse.number
                }
                saved={isVerseSaved(verse.number)}
                verseRef={
                  highlightedVerse === verse.number ? searchVerse : undefined
                }
                bookmarkRef={
                  activeVerse === verse.number ? savedVerseButton : undefined
                }
                onBookmark={() => toggleSavedVerse(verse)}
                onActivate={() => activateVerse(verse.number)}
                selectedWord={wordSelection.word}
                onSelectWord={wordSelection.select}
              />
            ))}

            {current.status === 'ready' && (
              <p className="my-2 px-3 text-sm leading-relaxed text-ui-muted">
                {current.data.translationName} · Quran Foundation
              </p>
            )}

            {verses.some((verse) => verse.words?.length) && (
              <WordAvailabilityLegend />
            )}
          </ReadingPanel>

          <ReaderWordDetails
            selection={wordSelection}
            chapterName={chapter.name}
            readingFocusRef={readingHeading}
            onRetryGrammar={retryGrammar}
          />
        </>
      )}
    </ReaderLayout>
  )
}
