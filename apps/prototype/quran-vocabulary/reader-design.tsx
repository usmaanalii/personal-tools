import { Button } from '@scratch-pages/ui'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import {
  MushafPage,
  type MushafWordActivation,
  type WordReference,
} from '../src/features/mushaf/mushaf-page'
import { wordReferenceSchema } from '../src/features/mushaf/mushaf-source'
import { ReaderDesignLibrary, sampleWords } from './reader-design-library'

type Panel =
  | { kind: 'word'; word: MushafWordActivation }
  | {
      kind: 'find'
      origin?: MushafWordActivation
      returning?: true
      view?: 'browse'
    }
  | { kind: 'words' }
  | { kind: 'page' }

const chapters = [
  { surah: 'Al-Fatihah', page: 1, ref: '1:1', arabic: 'الفاتحة' },
  { surah: 'Al-Baqarah', page: 2, ref: '2:1', arabic: 'البقرة' },
]

const passages = [
  {
    surah: 'Al-Fatihah',
    page: 1,
    ref: '1:1',
    arabic: 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ',
    gloss: 'In the name of Allah, the Most Compassionate, the Most Merciful.',
  },
  {
    surah: 'Al-Fatihah',
    page: 1,
    ref: '1:3',
    arabic: 'ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ',
    gloss: 'The Most Compassionate, the Most Merciful.',
  },
  {
    surah: 'Al-Baqarah',
    page: 2,
    ref: '2:2',
    arabic: 'ذَٰلِكَ ٱلۡكِتَٰبُ لَا رَيۡبَۛ فِيهِۛ هُدٗى لِّلۡمُتَّقِينَ',
    gloss:
      'This is the Book in which there is no doubt, a guide for the mindful.',
  },
]

type Passage = Pick<(typeof passages)[number], 'surah' | 'page' | 'ref'> & {
  readonly word?: WordReference
}

const panelPlacement = {
  word: 'top-auto bottom-0 max-h-dvh md:inset-s-auto md:inset-e-4 md:top-1/2 md:bottom-auto md:w-96 md:-translate-y-1/2',
  find: 'top-[var(--find-top,0px)] open:flex flex-col [@media(max-height:500px)]:p-3 lg:inset-s-auto lg:inset-e-4 lg:w-96',
  words: 'top-0 max-h-dvh',
  page: 'top-0 max-h-dvh',
}

function searchText(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ٱ', 'ا')
}

export function ReaderDesign({
  navigation,
  keyboardPreview = false,
}: {
  readonly navigation: 'reader' | 'destinations'
  readonly keyboardPreview?: boolean
}) {
  const [panel, setPanel] = useState<Panel>()
  const [page, setPage] = useState(1)
  const [learned, setLearned] = useState(() => sampleWords.slice(1))
  const [query, setQuery] = useState('')
  const [passage, setPassage] = useState<Passage>()
  const [backTo, setBackTo] = useState<'find' | 'words'>()
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const destination = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const title = useId()
  const mode = panel?.kind
  const chapter = chapters.find((entry) => entry.page === page)
  const browsing = panel?.kind === 'find' && panel.view === 'browse'
  const focusSearch = panel?.kind === 'find' && !panel.returning && !browsing
  const wordRef = panel?.kind === 'word' ? panel.word.ref : undefined
  const highlightedWord = wordRef ?? passage?.word
  const findHeight = keyboardPreview
    ? 'max-h-[min(54dvh,var(--find-max-height,100dvh))]'
    : 'max-h-[var(--find-max-height,100dvh)]'
  const sample = sampleWords.find((entry) => entry.ref === wordRef)
  const isKnown = learned.some((entry) => entry.ref === wordRef)
  const term = searchText(query)
  const matches = passages.filter((entry) =>
    [entry.ref, entry.surah, entry.arabic, entry.gloss].some((text) =>
      searchText(text).includes(term),
    ),
  )

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return

    if (!mode) {
      if (element.open) element.close()
      opener.current?.focus()
      opener.current = null
      return
    }

    if (!element.open) element.showModal()
    const target = focusSearch ? field.current : close.current
    target?.focus()
  }, [mode, focusSearch])

  useEffect(() => {
    const element = dialog.current
    const viewport = window.visualViewport
    if (mode !== 'find' || !element || !viewport) return

    const resize = () => {
      element.style.setProperty('--find-max-height', `${viewport.height}px`)
      element.style.setProperty('--find-top', `${viewport.offsetTop}px`)
    }

    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)

    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
      element.style.removeProperty('--find-max-height')
      element.style.removeProperty('--find-top')
    }
  }, [mode])

  function dismiss() {
    setPanel(
      panel?.kind === 'find' && panel.origin
        ? { kind: 'word', word: panel.origin }
        : undefined,
    )
  }

  function openPassage(entry: Passage) {
    opener.current = destination.current
    setBackTo(browsing ? undefined : mode === 'words' ? 'words' : 'find')
    setPage(entry.page)
    setPassage(entry)
    setPanel(undefined)
  }

  function changePage(next: number) {
    setPage(next)
    setBackTo(undefined)
    setPassage(undefined)
    setPanel(undefined)
  }

  const pageControls = (
    <nav
      aria-label="Page navigation"
      className={
        navigation === 'reader'
          ? 'grid grid-cols-3 gap-1 border-t border-ui-border bg-ui-surface px-3 py-2'
          : 'flex items-center gap-1'
      }
    >
      <Button
        variant="ghost"
        size="compact"
        aria-label="Previous page"
        disabled={page === 1}
        onClick={() => changePage(page - 1)}
      >
        {navigation === 'reader' ? 'Previous page' : 'Previous'}
      </Button>
      <Button
        variant="outline"
        size="compact"
        className="shrink-0 tabular-nums"
        onClick={(event) => {
          opener.current = event.currentTarget
          setPanel({ kind: 'page' })
        }}
      >
        Page {page}
      </Button>
      <Button
        variant="ghost"
        size="compact"
        aria-label="Next page"
        disabled={page === chapters.length}
        onClick={() => changePage(page + 1)}
      >
        {navigation === 'reader' ? 'Next page' : 'Next'}
      </Button>
    </nav>
  )

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col bg-ui-background font-ui-body text-ui-foreground">
      <header className="flex items-center justify-between gap-2 border-b border-ui-border bg-ui-surface px-4 py-2">
        <h1
          ref={destination}
          tabIndex={-1}
          className="m-0 font-ui-heading text-lg font-bold"
        >
          <Button
            variant="ghost"
            aria-label={`Browse from ${chapter?.surah}`}
            onClick={(event) => {
              opener.current = event.currentTarget
              setPanel({ kind: 'find', view: 'browse' })
            }}
          >
            <span className="grid text-start leading-tight">
              <span>{chapter?.surah}</span>
              <span
                lang="ar"
                dir="rtl"
                className="justify-self-start text-sm font-normal"
              >
                {chapter?.arabic}
              </span>
            </span>
          </Button>
        </h1>
        {navigation === 'destinations' ? (
          pageControls
        ) : (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="compact"
              onClick={(event) => {
                opener.current = event.currentTarget
                setPanel({ kind: 'find' })
              }}
            >
              Search
            </Button>
            <details className="relative">
              <summary className="flex min-h-11 cursor-pointer items-center rounded-ui-control px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ui-focus">
                More
              </summary>
              <div className="absolute end-0 z-10 w-max rounded-ui-card border border-ui-border bg-ui-surface p-1 shadow-ui-card">
                <Button
                  variant="ghost"
                  onClick={(event) => {
                    const menu = event.currentTarget.closest('details')
                    opener.current = menu?.querySelector('summary') ?? null
                    if (menu) menu.open = false
                    setPanel({ kind: 'words' })
                  }}
                >
                  Learned words
                </Button>
              </div>
            </details>
          </div>
        )}
      </header>
      {passage && (
        <div className="mx-auto flex max-w-96 items-center justify-between gap-2 px-4 pt-2">
          <p role="status" className="m-0 text-sm">
            Showing {passage.surah} {passage.ref}
          </p>
          {backTo && (
            <Button
              variant="ghost"
              size="compact"
              onClick={(event) => {
                opener.current = event.currentTarget
                setPanel(
                  backTo === 'find'
                    ? { kind: 'find', returning: true }
                    : { kind: 'words' },
                )
              }}
            >
              {backTo === 'find' ? 'Back to results' : 'Back to words'}
            </Button>
          )}
        </div>
      )}
      <div className="mx-auto grid box-border w-full max-w-96 flex-1 place-items-center px-3 py-5 md:max-w-lg">
        <MushafPage
          number={page}
          highlightedAyah={passage?.ref}
          highlightedWords={highlightedWord ? [highlightedWord] : undefined}
          assetBaseUrl={import.meta.env.STORYBOOK_QUL_ASSETS}
          onWordActivate={(word) => {
            opener.current = word.trigger
            setPanel({ kind: 'word', word })
          }}
        />
      </div>
      {keyboardPreview && mode === 'find' && (
        <div className="fixed inset-x-0 bottom-0 z-10 grid h-[44dvh] place-items-center bg-ui-border p-4 text-center font-semibold text-ui-foreground">
          On-screen keyboard space (simulated)
        </div>
      )}
      {navigation === 'reader' && pageControls}
      {navigation === 'destinations' && (
        <nav
          aria-label="Quran destinations"
          className="grid grid-cols-3 gap-1 border-t border-ui-border bg-ui-surface px-3 py-2"
        >
          <Button
            variant="primary"
            aria-current="page"
            onClick={() => destination.current?.focus()}
          >
            Read
          </Button>
          <Button
            variant="ghost"
            onClick={(event) => {
              opener.current = event.currentTarget
              setPanel({ kind: 'find' })
            }}
          >
            Find
          </Button>
          <Button
            variant="ghost"
            onClick={(event) => {
              opener.current = event.currentTarget
              setPanel({ kind: 'words' })
            }}
          >
            Words
          </Button>
        </nav>
      )}
      <dialog
        ref={dialog}
        aria-labelledby={title}
        onCancel={(event) => {
          event.preventDefault()
          dismiss()
        }}
        className={`fixed inset-x-0 m-0 mx-auto box-border w-full max-w-lg overflow-auto rounded-ui-card border border-ui-border bg-ui-surface p-5 text-ui-foreground shadow-ui-card backdrop:bg-black/20 ${mode ? panelPlacement[mode] : ''} ${mode === 'find' ? findHeight : ''}`}
      >
        {panel?.kind === 'word' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <div className="grid gap-1">
                <h2 id={title} className="m-0 text-base font-semibold">
                  Word meaning
                </h2>
                <span className="text-sm text-ui-muted">
                  {chapter?.surah} <bdi dir="ltr">{panel.word.ref}</bdi>
                </span>
              </div>
              <Button
                ref={close}
                variant="ghost"
                size="compact"
                aria-label="Close word meaning"
                onClick={dismiss}
              >
                Close
              </Button>
            </div>
            <p lang="ar" dir="rtl" className="my-3 text-4xl leading-relaxed">
              {panel.word.text}
            </p>
            <p className="mb-1 text-lg font-semibold">
              {sample?.gloss ?? 'Meaning unavailable in this preview'}
            </p>
            <p className="m-0 mb-4 text-sm text-ui-muted">
              {sample ? 'Sample word gloss' : 'Try another word on this page.'}
            </p>
            <div className="flex flex-wrap items-center gap-2 border-t border-ui-border pt-3">
              {sample && (
                <Button
                  onClick={() =>
                    setLearned((entries) =>
                      isKnown
                        ? entries.filter((entry) => entry.ref !== wordRef)
                        : [sample, ...entries],
                    )
                  }
                >
                  {isKnown ? 'Remove from known words' : 'Mark as known'}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => setPanel({ kind: 'find', origin: panel.word })}
              >
                Search Quran
              </Button>
            </div>
          </>
        )}
        {panel?.kind === 'find' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <h2 id={title} className="m-0 text-xl font-bold">
                Find
              </h2>
              <Button
                ref={close}
                variant="ghost"
                size="compact"
                aria-label="Close Find"
                onClick={dismiss}
              >
                Close
              </Button>
            </div>
            <div className="mt-2 flex gap-2 border-b border-ui-border pb-2">
              <Button
                variant="ghost"
                className="transition-none"
                aria-pressed={browsing}
                onClick={() => setPanel({ ...panel, view: 'browse' })}
              >
                Browse
              </Button>
              <Button
                variant="ghost"
                className="transition-none"
                aria-pressed={!browsing}
                onClick={() => setPanel({ kind: 'find', origin: panel.origin })}
              >
                Search
              </Button>
            </div>
            {browsing ? (
              <ul className="m-0 mt-3 list-none divide-y divide-ui-border p-0">
                {chapters.map((chapter) => (
                  <li key={chapter.page}>
                    <button
                      type="button"
                      className="grid w-full cursor-pointer grid-cols-[auto_1fr] items-center gap-4 border-0 bg-transparent px-2 py-3 text-start text-ui-foreground hover:bg-ui-background focus-visible:outline-2 focus-visible:outline-ui-focus"
                      onClick={() => openPassage(chapter)}
                    >
                      <span className="text-sm tabular-nums text-ui-muted">
                        {chapter.page}
                      </span>
                      <span className="grid gap-1">
                        <span
                          lang="ar"
                          dir="rtl"
                          className="text-2xl leading-relaxed"
                        >
                          {chapter.arabic}
                        </span>
                        <span className="text-sm">
                          <span className="sr-only">Read </span>
                          {chapter.surah}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <label className="mt-3 grid gap-2 text-sm font-semibold">
                  Search the Quran
                  <input
                    ref={field}
                    type="search"
                    dir="auto"
                    value={query}
                    onChange={(event) => setQuery(event.currentTarget.value)}
                    placeholder="Arabic, English or 1:3"
                    className="box-border min-h-11 w-full rounded-ui-control border border-ui-border bg-ui-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ui-focus"
                  />
                </label>
                {matches.length === 0 && (
                  <p role="status">No matching passages in this preview.</p>
                )}
                <ul className="m-0 mt-3 min-h-22 list-none divide-y divide-ui-border overflow-y-auto border-y border-ui-border p-0">
                  {matches.map((entry) => (
                    <li key={entry.ref}>
                      <button
                        type="button"
                        className="grid w-full cursor-pointer gap-1 border-0 bg-transparent px-2 py-3 text-start text-ui-foreground hover:bg-ui-background focus-visible:outline-2 focus-visible:outline-ui-focus"
                        onClick={() => openPassage(entry)}
                      >
                        <span className="text-xs font-semibold text-ui-muted">
                          <span className="sr-only">Open </span>
                          {entry.surah} <bdi>{entry.ref}</bdi>
                        </span>
                        <span
                          lang="ar"
                          dir="rtl"
                          className="text-start text-2xl leading-relaxed"
                        >
                          {entry.arabic}
                        </span>
                        <span
                          lang="en"
                          dir="ltr"
                          className="text-sm text-ui-muted"
                        >
                          {entry.gloss}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        {panel?.kind === 'words' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <h2 id={title} className="m-0 text-2xl font-bold">
                Learned words
              </h2>
              <Button
                ref={close}
                variant="ghost"
                size="compact"
                aria-label="Close learned words"
                onClick={dismiss}
              >
                Close
              </Button>
            </div>
            <ReaderDesignLibrary
              entries={learned}
              onOpen={(entry) =>
                openPassage({
                  ...entry,
                  ref: entry.ref.split(':').slice(0, 2).join(':'),
                  word: wordReferenceSchema.parse(entry.ref),
                })
              }
            />
          </>
        )}
        {panel?.kind === 'page' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <h2 id={title} className="m-0 text-xl font-bold">
                Go to page
              </h2>
              <Button
                ref={close}
                variant="ghost"
                size="compact"
                aria-label="Close page jump"
                onClick={dismiss}
              >
                Close
              </Button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {chapters.map((entry) => (
                <Button
                  key={entry.page}
                  variant="outline"
                  onClick={() => changePage(entry.page)}
                >
                  Page {entry.page}
                </Button>
              ))}
            </div>
          </>
        )}
      </dialog>
    </main>
  )
}
