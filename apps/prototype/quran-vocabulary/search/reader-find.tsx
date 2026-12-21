import { Button } from '@scratch-pages/ui'
import { useEffect, useId, useRef, useState } from 'react'
import { SearchPanel } from '../../quran/search-panel'
import { useChapters } from '../../quran/use-reader'
import { ChapterRequestStatus } from '../../quran/chapter-browser'
import { ChapterIndex } from '../surahs/surahs'

export type FindView = 'browse' | 'search' | 'results' | 'closed'

export function ReaderFind({
  view,
  onClose,
  onSelect,
  onViewChange,
}: {
  readonly view: FindView
  readonly onClose: () => void
  readonly onSelect: (chapter: number, verse: number) => void
  readonly onViewChange: (view: 'browse' | 'search') => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const browse = useRef<HTMLButtonElement>(null)
  const title = useId()
  const { state, retry } = useChapters()
  const [reference, setReference] = useState<{
    chapter: number
    verse: number
  }>()
  const isOpen = view !== 'closed'
  const isBrowsing = view === 'browse'

  useEffect(() => {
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

    const target =
      view === 'search'
        ? input.current
        : view === 'browse'
          ? browse.current
          : close.current
    target?.focus({ preventScroll: true })
  }, [view])

  function isValidReference(chapter: number, verse: number) {
    if (state.status !== 'ready') return false

    const entry = state.chapters.find((item) => item.id === chapter)

    return Boolean(entry && verse >= 1 && verse <= entry.verses)
  }

  function openResult(chapter: number, verse: number) {
    if (!isValidReference(chapter, verse)) {
      setReference({ chapter, verse })
      return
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
      className="fixed inset-x-0 top-[var(--find-top,0px)] m-0 mx-auto box-border max-h-[var(--find-height,100dvh)] w-full max-w-lg flex-col overflow-hidden rounded-ui-card border border-ui-border bg-ui-surface p-4 font-ui-body text-ui-foreground shadow-ui-card backdrop:bg-black/20 open:flex"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="flex shrink-0 items-center justify-between gap-4 pb-3">
        <h2 id={title} className="m-0 text-xl font-semibold">
          Find
        </h2>
        <Button ref={close} variant="outline" size="compact" onClick={onClose}>
          Close Find
        </Button>
      </header>
      <fieldset className="m-0 mb-2 flex min-w-0 shrink-0 gap-2 border-0 border-b border-solid border-ui-border p-0 pb-2">
        <legend className="sr-only">Find methods</legend>
        <Button
          ref={browse}
          variant="ghost"
          size="compact"
          aria-pressed={isBrowsing}
          onClick={() => onViewChange('browse')}
        >
          Browse
        </Button>
        <Button
          variant="ghost"
          size="compact"
          aria-pressed={!isBrowsing}
          onClick={() => onViewChange('search')}
        >
          Search
        </Button>
      </fieldset>
      <div hidden={!isBrowsing} className="min-h-0 overflow-y-auto p-1">
        <ChapterIndex state={state} retry={retry} />
      </div>
      <div hidden={isBrowsing} className="min-h-0 overflow-y-auto p-1">
        {state.status === 'error' && (
          <ChapterRequestStatus
            message={state.message}
            failed
            onRetry={retry}
          />
        )}
        {reference && state.status === 'loading' && (
          <ChapterRequestStatus message="Loading chapters…" />
        )}
        <SearchPanel
          queryDirection="auto"
          queryRef={input}
          onOpenVerse={(chapter, verse) => setReference({ chapter, verse })}
          onSelectResult={openResult}
          referenceError={
            reference && state.status === 'ready' && !referenceValid
              ? 'Enter a valid chapter and aayah.'
              : undefined
          }
          onEdit={() => setReference(undefined)}
        />
        {reference && referenceValid && (
          <Button
            onClick={() => openResult(reference.chapter, reference.verse)}
          >
            Open {reference.chapter}:{reference.verse} in the reader
          </Button>
        )}
      </div>
    </dialog>
  )
}
