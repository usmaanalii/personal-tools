import {
  studyShellClassName,
  studyHeaderClassName,
  studyLinksClassName,
} from './study-styles'
import { StudyButton } from './study-button'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createQulSource } from '../src/features/mushaf/mushaf-pages'
import {
  PageLearnings,
  conceptNames,
  type StudyConcept,
} from './page-learnings'
import { StudyIndex } from './study-index'
import { StudySheet, type StudyWord } from './study-sheet'
import { createFoundationStorySource } from '../src/features/mushaf/quran-foundation-story-fixture'
import { surahNames } from '../src/features/mushaf/surah-names'
import { CorrectedPassage } from './fixture-gallery'
import { StudyLookup, type LookupState } from './study-lookup'
import { StudyRecall } from './study-recall'
import { StudyCapture } from './study-capture'
import { StudyAnswer } from './study-answer'
import {
  comparisonEntry,
  importedEntry,
  recallEntry,
  studyEntries,
  type StudyEntry,
} from './study-fixtures'

const detailClassName =
  'mx-auto mt-6 grid max-w-2xl justify-items-start gap-4 modern:max-w-xl [&_h2[lang=ar]]:font-study-arabic [&_h2[lang=ar]]:text-[clamp(1.65rem,5vw,2.5rem)] [&_h2[lang=ar]]:leading-[1.6]'

const conceptClassNames = {
  modern: '',
  classical:
    '[--font-study:Georgia,serif] [--radius-study:0.12rem] [--color-study-canvas:#f5ede1] [--color-study-paper:#fffaf0] [--color-study-ink:#392b21] [--color-study-muted:#6b5141] [--color-study-rule:#bba18a] [--color-study-accent:#714634] [--color-study-accent-hover:#593729]',
  connected:
    '[--font-study:system-ui,sans-serif] [--radius-study:0.7rem] [--color-study-canvas:#edf3fb] [--color-study-ink:#172b4d] [--color-study-muted:#425571] [--color-study-rule:#a6b5c8] [--color-study-accent:#234e82] [--color-study-accent-hover:#17385f]',
}

type Screen = 'page' | 'library'
type EntryView = {
  readonly kind: 'entry'
  readonly entry: StudyEntry
  readonly from: Screen
}
type CaptureView = {
  readonly kind: 'capture'
  readonly selection?: StudyWord
}

type BrowseView = { readonly kind: 'browse' }

type RecallView = { readonly kind: 'recall' }

type View =
  | RecallView
  | BrowseView
  | { readonly kind: 'import' }
  | CaptureView
  | { readonly kind: Screen }
  | EntryView
  | {
      readonly kind: 'occurrence'
      readonly origin: EntryView | BrowseView | RecallView
      readonly occurrence: NonNullable<StudyEntry['occurrence']>
    }

const initialPage = comparisonEntry.occurrence.page

const screenLabels = { page: 'Mushaf', library: 'Library' } satisfies Record<
  Screen,
  string
>

export function StudyLibrary({
  concept,
  assetBaseUrl,
  initialLookup = 'ready',
}: {
  readonly concept: StudyConcept
  readonly assetBaseUrl: string
  readonly initialLookup?: LookupState
}) {
  const [view, setView] = useState<View>({ kind: 'page' })
  const [lookup, setLookup] = useState(initialLookup)
  const [entries, setEntries] = useState(studyEntries)
  const [selectingWord, setSelectingWord] = useState(false)
  const [foundation, setFoundation] = useState(false)
  const qulSource = useMemo(() => createQulSource(assetBaseUrl), [assetBaseUrl])
  const foundationSource = useMemo(
    () => createFoundationStorySource(assetBaseUrl, [initialPage]),
    [assetBaseUrl],
  )
  const restoreReadingPosition = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const returnTarget = useRef<HTMLButtonElement | null>(null)
  const scrollTop = useRef(0)
  const moved = useRef(false)
  const occurrence = view.kind === 'occurrence' ? view.occurrence : undefined
  const page = occurrence?.page ?? initialPage
  const alternateAvailable = page === initialPage
  const source =
    foundation && occurrence && alternateAvailable
      ? foundationSource
      : qulSource
  const pageEntries = entries.filter((entry) => entry.occurrence?.page === page)

  useLayoutEffect(() => {
    if (!moved.current) return

    const shouldRestore =
      restoreReadingPosition.current &&
      (view.kind === 'page' || view.kind === 'library')
    restoreReadingPosition.current = false

    if (!shouldRestore || !returnTarget.current?.isConnected) {
      heading.current?.focus()
      return
    }

    returnTarget.current.focus({ preventScroll: true })
    document.scrollingElement?.scrollTo?.({ top: scrollTop.current })
  }, [view])

  function openScreen(kind: Screen | 'import' | 'browse' | 'recall') {
    moved.current = true
    returnTarget.current = null
    setView({ kind })
  }

  function saveQuestion(question: string, selection?: StudyWord) {
    const [surah, aayah] = selection?.ref.split(':') ?? []
    const entry: StudyEntry = {
      id: `draft-${entries.length}`,
      title: question,
      ...(selection && {
        occurrence: {
          page,
          word: selection.ref,
          passage: `${surahNames[Number(surah) - 1]} ${aayah}`,
        },
      }),
    }

    setEntries([...entries, entry])
    setView({ kind: 'entry', entry, from: selection ? 'page' : 'library' })
  }

  function recoverLookup(kind: Screen | 'recall') {
    setLookup('ready')
    openScreen(kind)
  }

  function openEntry(
    entry: StudyEntry,
    trigger: HTMLButtonElement,
    from: Screen,
  ) {
    moved.current = true
    returnTarget.current = trigger
    scrollTop.current = document.scrollingElement?.scrollTop ?? 0
    setView({ kind: 'entry', entry, from })
  }

  const selectedEntry = view.kind === 'entry' ? view.entry : undefined
  const parent = entries.find(({ id }) => id === selectedEntry?.parentId)
  const followUps = selectedEntry
    ? entries.filter(({ parentId }) => parentId === selectedEntry.id)
    : []

  const related = view.kind === 'entry' && (parent || followUps.length > 0) && (
    <section
      className="grid justify-items-start gap-2 border-y border-study-rule py-3 connected:box-border connected:w-full connected:rounded-study-panel connected:border connected:bg-study-paper connected:px-3"
      aria-label="Related questions"
    >
      <h3>Related questions</h3>
      {parent && (
        <StudyButton
          variant="outline"
          onClick={() => setView({ ...view, entry: parent })}
        >
          Original question{' '}
          <bdi lang="ar" dir="auto">
            {parent.title}
          </bdi>
        </StudyButton>
      )}
      {followUps.map((entry) => (
        <StudyButton
          key={entry.id}
          variant="outline"
          onClick={() => setView({ ...view, entry })}
        >
          Follow-up{' '}
          <bdi lang="ar" dir="auto">
            {entry.title}
          </bdi>
        </StudyButton>
      ))}
    </section>
  )

  return (
    <main
      className={`${studyShellClassName} ${conceptClassNames[concept]}`}
      data-concept={concept}
    >
      <header className={studyHeaderClassName}>
        <h1>{conceptNames[concept]}</h1>
        <nav
          className="flex flex-wrap items-center gap-2 [&_button]:text-[0.875rem] [&_button]:px-2 [&_button[aria-current=page]]:text-study-accent [&_button[aria-current=page]]:underline [&_button[aria-current=page]]:decoration-[0.15em] [&_button[aria-current=page]]:underline-offset-[0.35em] classical:[&_button[aria-current=page]]:decoration-double connected:[&_button[aria-current=page]]:bg-study-accent connected:[&_button[aria-current=page]]:text-study-inverse connected:[&_button[aria-current=page]]:no-underline"
          aria-label="Study Library"
        >
          {(concept === 'modern'
            ? ['library', 'page']
            : ['page', 'library']
          ).map((kind) => {
            const target = kind === 'page' ? 'page' : 'library'
            return (
              <StudyButton
                key={target}
                variant="ghost"
                aria-current={view.kind === target ? 'page' : undefined}
                onClick={() => openScreen(target)}
              >
                {screenLabels[target]}
              </StudyButton>
            )
          })}
          <StudyButton
            variant="ghost"
            aria-current={view.kind === 'browse' ? 'page' : undefined}
            onClick={() => openScreen('browse')}
          >
            Browse Surahs
          </StudyButton>
          <StudyButton
            variant="ghost"
            aria-current={view.kind === 'recall' ? 'page' : undefined}
            onClick={() => openScreen('recall')}
          >
            Recall
          </StudyButton>
        </nav>
      </header>
      <div hidden={view.kind !== 'page' && view.kind !== 'occurrence'}>
        <section className="mx-auto mt-4 max-w-5xl" aria-label="Mushaf reader">
          <header className="mb-2 flex flex-wrap items-baseline gap-3 tabular-nums [&_span]:text-study-muted">
            <h2
              ref={
                view.kind === 'page' || view.kind === 'occurrence'
                  ? heading
                  : undefined
              }
              tabIndex={-1}
            >
              Page {page}
            </h2>
            <span>
              {foundation && alternateAvailable
                ? 'Foundation layout sample 1441H'
                : 'QUL 1421H'}
            </span>
          </header>
          {view.kind === 'page' &&
            (lookup === 'ready' || lookup === 'empty') && (
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <StudyButton
                  variant="outline"
                  aria-pressed={selectingWord}
                  onClick={() => setSelectingWord(!selectingWord)}
                >
                  Capture from a word
                </StudyButton>
                {selectingWord && (
                  <p role="status">
                    Choose a word. Use the Left and Right arrow keys to move
                    between words.
                  </p>
                )}
              </div>
            )}
          {view.kind === 'occurrence' && (
            <div className="flex flex-wrap items-center gap-2 mb-3 [&_p]:basis-full">
              <p>
                <bdi>{view.occurrence.passage}</bdi> · Word{' '}
                <bdi>{view.occurrence.word}</bdi>
              </p>
              <StudyButton
                icon="back"
                variant="ghost"
                onClick={() => {
                  setFoundation(false)
                  setView(view.origin)
                }}
              >
                {
                  {
                    entry: 'Back to question',
                    browse: 'Back to Surahs',
                    recall: 'Back to recall',
                  }[view.origin.kind]
                }
              </StudyButton>
              {alternateAvailable ? (
                <StudyButton
                  variant="outline"
                  onClick={() => setFoundation(!foundation)}
                >
                  {foundation
                    ? 'Switch to QUL 1421H'
                    : 'Switch to Foundation layout sample'}
                </StudyButton>
              ) : (
                <p>
                  No alternative layout sample is available for this occurrence.
                </p>
              )}
              {foundation && alternateAvailable && (
                <p>Layout demonstration using the bundled QUL glyphs.</p>
              )}
            </div>
          )}
          {view.kind === 'page' && lookup !== 'ready' && (
            <StudyLookup
              state={lookup}
              onRecover={() => recoverLookup('page')}
            />
          )}
          <div className="mx-auto grid max-w-[31rem] items-start gap-3 classical:has-[>aside:not([hidden])]:grid-cols-[minmax(0,25rem)_3.25rem] classical:has-[>aside:not([hidden])]:justify-center connected:max-w-[47rem] md:connected:has-[>aside:not([hidden])]:grid-cols-[minmax(0,25rem)_minmax(0,18rem)] md:connected:has-[>aside:not([hidden])]:justify-center">
            <div className="mx-auto min-w-0 w-[min(100%,25rem)] border border-solid border-study-rule bg-study-paper">
              <StudySheet
                key={`${source.id}:${page}`}
                number={page}
                source={source}
                highlightedWord={occurrence?.word}
                onRetry={() => heading.current?.focus()}
                onSelectWord={
                  selectingWord && view.kind !== 'occurrence'
                    ? (word, trigger) => {
                        moved.current = true
                        returnTarget.current = trigger
                        scrollTop.current =
                          document.scrollingElement?.scrollTop ?? 0
                        setView({ kind: 'capture', selection: word })
                      }
                    : undefined
                }
              />
            </div>
            <PageLearnings
              concept={concept}
              hidden={view.kind === 'occurrence' || lookup !== 'ready'}
              entries={pageEntries}
              onOpen={(entry, trigger) => openEntry(entry, trigger, 'page')}
            />
          </div>
        </section>
      </div>
      <div hidden={view.kind !== 'library'}>
        <section className={detailClassName} aria-label="Find saved learning">
          <h2 ref={view.kind === 'library' ? heading : undefined} tabIndex={-1}>
            Library
          </h2>
          {lookup !== 'ready' && (
            <StudyLookup
              state={lookup}
              onRecover={() => recoverLookup('library')}
            />
          )}
          <div
            hidden={lookup !== 'ready'}
            className="grid w-full justify-items-start gap-3"
          >
            <StudyIndex
              entries={entries}
              onOpen={(entry, trigger) => openEntry(entry, trigger, 'library')}
              onImport={() => openScreen('import')}
              onCapture={() => {
                returnTarget.current = null
                setView({ kind: 'capture' })
              }}
            />
          </div>
        </section>
      </div>
      <div hidden={view.kind !== 'recall'}>
        <section className={detailClassName}>
          <h2 ref={view.kind === 'recall' ? heading : undefined} tabIndex={-1}>
            Practise recall
          </h2>
          {lookup === 'signed-out' ? (
            <StudyLookup
              state={lookup}
              onRecover={() => recoverLookup('recall')}
            />
          ) : (
            <StudyRecall
              onOpenPassage={() =>
                setView({
                  kind: 'occurrence',
                  origin: { kind: 'recall' },
                  occurrence: recallEntry.occurrence,
                })
              }
            />
          )}
        </section>
      </div>
      {view.kind === 'browse' && (
        <section className={detailClassName}>
          <h2 ref={heading} tabIndex={-1}>
            Browse Surahs
          </h2>
          <ul className={studyLinksClassName}>
            {studyEntries
              .flatMap(({ occurrence }) => (occurrence ? [occurrence] : []))
              .sort((first, second) => first.page - second.page)
              .map((target) => (
                <li key={target.word}>
                  <StudyButton
                    variant="outline"
                    onClick={() =>
                      setView({
                        kind: 'occurrence',
                        origin: view,
                        occurrence: target,
                      })
                    }
                  >
                    {target.passage}
                  </StudyButton>
                </li>
              ))}
          </ul>
        </section>
      )}
      {view.kind === 'import' && (
        <section className={detailClassName}>
          <h2 ref={heading} tabIndex={-1}>
            Import a structured answer
          </h2>
          <CorrectedPassage />
          <p dir="auto">{importedEntry.answer}</p>
          <div className="flex flex-wrap items-center gap-2">
            <StudyButton
              onClick={() => {
                if (!entries.some(({ id }) => id === importedEntry.id))
                  setEntries([...entries, importedEntry])

                setView({
                  kind: 'entry',
                  entry: importedEntry,
                  from: 'library',
                })
              }}
            >
              {entries.some(({ id }) => id === importedEntry.id)
                ? 'Open saved import'
                : 'Save confirmed import'}
            </StudyButton>
            <StudyButton
              variant="outline"
              onClick={() => openScreen('library')}
            >
              Cancel import
            </StudyButton>
          </div>
        </section>
      )}
      {view.kind === 'capture' && (
        <section className={detailClassName}>
          <h2 ref={heading} tabIndex={-1}>
            Capture a question
          </h2>
          {view.selection && (
            <p>
              Selected word{' '}
              <bdi lang="ar" dir="auto">
                {view.selection.text}
              </bdi>
            </p>
          )}
          <StudyCapture
            onSave={(question) => saveQuestion(question, view.selection)}
          />
          <StudyButton
            variant="outline"
            onClick={() => {
              restoreReadingPosition.current = Boolean(view.selection)
              setView({ kind: view.selection ? 'page' : 'library' })
            }}
          >
            Cancel capture
          </StudyButton>
        </section>
      )}
      {view.kind === 'entry' && (
        <article className={detailClassName}>
          <StudyButton
            icon="back"
            variant="ghost"
            onClick={() => {
              restoreReadingPosition.current = true
              setView({ kind: view.from })
            }}
          >
            {view.from === 'page' ? `Back to page ${page}` : 'Back to Library'}
          </StudyButton>
          <h2 ref={heading} tabIndex={-1} lang="ar" dir="rtl">
            {view.entry.title}
          </h2>
          {view.entry.occurrence && <p>{view.entry.occurrence.passage}</p>}
          {concept === 'connected' && related}
          <StudyAnswer
            key={view.entry.id}
            entry={view.entry}
            assetBaseUrl={assetBaseUrl}
          />
          {concept !== 'connected' && related}
          {view.entry.occurrence && (
            <StudyButton
              variant="outline"
              onClick={() => {
                const occurrence = view.entry.occurrence
                if (!occurrence) return

                setView({ kind: 'occurrence', origin: view, occurrence })
              }}
            >
              Open exact occurrence
            </StudyButton>
          )}
        </article>
      )}
    </main>
  )
}
