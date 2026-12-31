import { vocabularyTypeClassName } from '../vocabulary-type'
import { getLibraryOrigin } from '../library/library-origin'
import { useReadingEdition } from '../../src/app/reading-settings'
import { Button, IconButton } from '@scratch-pages/ui'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { SearchPanel } from '@prototype/src/features/quran/search/search-panel'
import { useChapters } from '@prototype/src/features/quran/use-chapters'
import { ChapterRequestStatus } from '@prototype/src/components/chapter-browser'
import { ChapterIndex } from '../surahs/surahs'
import { getAayahRangeError } from './aayah-reference'
import { ReaderAlert } from '../reader-alert'
import { PageNumberForm } from '../page-jump'
import { StudyHeader, StudyNavigation } from '../study-navigation'
import type { createEditionSource } from '../../src/features/mushaf/edition-source'

export type FindView = 'browse' | 'search' | 'page' | 'results' | 'closed'
const findTabClass =
  '!rounded-none !border-b-2 !border-solid !border-transparent aria-pressed:!border-[#54745e] aria-pressed:!bg-transparent aria-pressed:!text-[#152821]'

type ReaderFindProps = {
  readonly view: FindView
  readonly page: number
  readonly onJump: (page: number) => void
  readonly onClose: () => void
  readonly onSelect: (chapter: number, verse: number) => void
  readonly onViewChange: (view: 'browse' | 'search' | 'page') => void
  readonly showVocabulary: boolean
  readonly loadWords: ReturnType<typeof createEditionSource>['loadWords']
}

export function ConnectedReaderFind(props: ReaderFindProps) {
  const chapters = useChapters()

  return <ReaderFind {...props} chapters={chapters} />
}

export function ReaderFind({
  view,
  page,
  onJump,
  onClose,
  onSelect,
  onViewChange,
  showVocabulary,
  loadWords,
  chapters: { state, retry },
}: ReaderFindProps & {
  readonly chapters: ReturnType<typeof useChapters>
}) {
  const edition = useReadingEdition()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const browse = useRef<HTMLButtonElement>(null)
  const pagePane = useRef<HTMLDivElement>(null)
  const searchPane = useRef<HTMLDivElement>(null)
  const resultOrigin = useRef<{
    readonly trigger: HTMLButtonElement
    readonly scroll: number
  } | null>(null)
  const title = useId()
  const [reference, setReference] = useState<{
    chapter: number
    verse: number
  }>()
  const isOpen = view !== 'closed'
  const isBrowsing = view === 'browse'
  const isSearching = view === 'search' || view === 'results'

  useLayoutEffect(() => {
    const panel = dialog.current
    if (!panel) return

    if (!isOpen) return

    const viewport = window.visualViewport
    const fitViewport = () => {
      if (!viewport) return

      panel.style.setProperty('--find-height', `${viewport.height}px`)
      panel.style.setProperty('--find-top', `${viewport.offsetTop}px`)
    }

    fitViewport()
    viewport?.addEventListener('resize', fitViewport)
    viewport?.addEventListener('scroll', fitViewport)
    panel.showModal()

    return () => {
      viewport?.removeEventListener('resize', fitViewport)
      viewport?.removeEventListener('scroll', fitViewport)
      panel.close()
    }
  }, [isOpen])

  useEffect(() => {
    if (view === 'closed') return

    const origin = resultOrigin.current
    const restore = view === 'results' && origin?.trigger.isConnected

    const target = {
      search: input.current,
      browse: browse.current,
      page: pagePane.current?.querySelector('input'),
      results: restore ? origin.trigger : close.current,
    }[view]

    target?.focus({ preventScroll: true })

    if (restore && searchPane.current)
      searchPane.current.scrollTop = origin.scroll
  }, [view])

  function isValidReference(chapter: number, verse: number) {
    if (state.status !== 'ready') return false

    const entry = state.chapters.find((item) => item.id === chapter)

    return Boolean(entry && verse >= 1 && verse <= entry.verses)
  }

  function openResult(
    chapter: number,
    verse: number,
    trigger: HTMLButtonElement,
  ) {
    if (!isValidReference(chapter, verse)) {
      setReference({ chapter, verse })
      return
    }

    resultOrigin.current = {
      trigger,
      scroll: searchPane.current?.scrollTop ?? 0,
    }
    input.current?.blur()
    onSelect(chapter, verse)
  }

  const referenceValid =
    reference && isValidReference(reference.chapter, reference.verse)

  return (
    <dialog
      ref={dialog}
      aria-labelledby={title}
      className={`${vocabularyTypeClassName} fixed inset-x-0 top-[var(--find-top,0px)] m-0 mx-auto box-border h-[var(--find-height,100dvh)] max-h-none w-full max-w-none flex-col overflow-hidden border-0 bg-[#f8faf5] p-0 text-[#152821] backdrop:bg-black/20 open:flex sm:h-auto sm:max-h-[var(--find-height,100dvh)] sm:min-h-[min(36rem,var(--find-height,100dvh))] sm:max-w-lg sm:rounded-ui-card sm:border sm:border-ui-border sm:shadow-ui-card`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <StudyHeader>
        <IconButton
          icon="back"
          label="Back to reading, close Find"
          ref={close}
          onClick={onClose}
        />
      </StudyHeader>

      <div className="flex min-h-0 flex-1 flex-col px-5 pt-4">
        <h2 id={title} className="m-0 mb-4 text-2xl font-semibold">
          Find
        </h2>

        <fieldset className="m-0 mb-2 flex min-w-0 shrink-0 gap-2 border-0 border-b border-solid border-ui-border p-0 pb-2">
          <legend className="sr-only">Find methods</legend>

          <Button
            ref={browse}
            variant="ghost"
            size="compact"
            className={findTabClass}
            aria-pressed={isBrowsing}
            onClick={() => onViewChange('browse')}
          >
            Surahs
          </Button>

          <Button
            variant="ghost"
            size="compact"
            aria-label="Search Quran tab"
            className={findTabClass}
            aria-pressed={isSearching}
            onClick={() => onViewChange('search')}
          >
            Search Quran
          </Button>

          <Button
            variant="ghost"
            size="compact"
            aria-pressed={view === 'page'}
            className={findTabClass}
            onClick={() => onViewChange('page')}
          >
            Page
          </Button>
        </fieldset>

        <div hidden={!isBrowsing} className="min-h-0 overflow-y-auto p-1">
          <ChapterIndex state={state} retry={retry} />
        </div>

        <div
          ref={searchPane}
          hidden={!isSearching}
          className="min-h-0 overflow-y-auto p-1"
        >
          {state.status === 'error' && (
            <ChapterRequestStatus
              message={state.message}
              diagnostic={state.diagnostic}
              failed
              onRetry={retry}
            />
          )}

          {reference && state.status === 'loading' && (
            <ChapterRequestStatus message="Loading chapters…" />
          )}

          <SearchPanel
            queryDirection="auto"
            ErrorMessage={ReaderAlert}
            getResultPage={(chapter, verse) =>
              getLibraryOrigin(`${chapter}:${verse}:1`, edition).page
            }
            queryRef={input}
            onOpenVerse={(chapter, verse) => setReference({ chapter, verse })}
            onSelectResult={openResult}
            referenceError={
              reference && state.status === 'ready' && !referenceValid
                ? getAayahRangeError(reference.chapter, state.chapters)
                : undefined
            }
            onEdit={() => setReference(undefined)}
            onReset={() => setReference(undefined)}
          />

          {reference && referenceValid && (
            <ReferenceResult
              key={`${reference.chapter}:${reference.verse}`}
              reference={`${reference.chapter}:${reference.verse}`}
              chapterName={
                state.status === 'ready'
                  ? state.chapters.find(({ id }) => id === reference.chapter)
                      ?.name
                  : undefined
              }
              loadWords={loadWords}
              onOpen={(trigger) =>
                openResult(reference.chapter, reference.verse, trigger)
              }
            />
          )}
        </div>

        {view === 'page' && (
          <div ref={pagePane} className="min-h-0 overflow-y-auto p-1">
            <PageNumberForm page={page} onCancel={onClose} onJump={onJump} />
          </div>
        )}
      </div>

      <StudyNavigation
        current="Find"
        onRead={onClose}
        showVocabulary={showVocabulary}
      />
    </dialog>
  )
}

function ReferenceResult({
  reference,
  chapterName,
  loadWords,
  onOpen,
}: {
  readonly reference: string
  readonly chapterName: string | undefined
  readonly loadWords: ReturnType<typeof createEditionSource>['loadWords']
  readonly onOpen: (trigger: HTMLButtonElement) => void
}) {
  const [arabic, setArabic] = useState<string>()
  const edition = useReadingEdition()
  const { page } = getLibraryOrigin(`${reference}:1`, edition)

  useEffect(() => {
    const request = new AbortController()

    void loadWords(page, { signal: request.signal }).then(
      (words) => {
        if (request.signal.aborted) return

        setArabic(
          words
            .filter(({ ref }) => ref?.startsWith(`${reference}:`))
            .map(({ text }) => text)
            .join(' '),
        )
      },
      () => {},
    )

    return () => request.abort()
  }, [loadWords, page, reference])

  return (
    <section
      aria-label={`Aayah ${reference} preview`}
      className="mt-3 border-t border-ui-border py-3"
    >
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <p className="m-0 font-semibold">
            {chapterName} · <bdi>{reference}</bdi>
          </p>

          <p className="m-0 text-sm text-ui-muted">Page {page}</p>
        </div>

        <Button
          icon="read"
          variant="ghost"
          size="compact"
          aria-label={`Open aayah ${reference} in the reader`}
          onClick={(event) => onOpen(event.currentTarget)}
        >
          Open aayah
        </Button>
      </div>

      {arabic && (
        <p
          className="m-0 mt-3 text-right text-xl leading-relaxed"
          dir="rtl"
          lang="ar"
        >
          {arabic}
        </p>
      )}
    </section>
  )
}
