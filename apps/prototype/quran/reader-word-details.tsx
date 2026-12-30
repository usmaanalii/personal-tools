import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'
import {
  Button,
  IconButton,
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@scratch-pages/ui'
import type { WordSelection } from './use-word-selection'
import { WordContent } from './word-content'
import { WordDialog } from './word-dialog'
import { DictionarySources, WordTools } from './word-tools'
import { WordGrammar } from './word-grammar'
import { WordDictionary } from './word-dictionary'
import { WordMufradat } from './word-mufradat'
import { WordHansWehr } from './word-hans-wehr'
import { createOccurrenceDictionaries } from './occurrence-dictionaries'
import type { RetryGrammar } from './use-reader'

export function ReaderWordDetails({
  selection,
  chapterName,
  readingFocusRef,
  onRetryGrammar,
}: {
  readonly selection: WordSelection
  readonly chapterName: string
  readonly readingFocusRef: RefObject<HTMLElement | null>
  readonly onRetryGrammar: RetryGrammar
}) {
  const [dictionaries] = useState(createOccurrenceDictionaries)
  const previous = useRef<HTMLButtonElement>(null)
  const lane = useRef<HTMLButtonElement>(null)
  const [tab, setTab] = useState('grammar')
  const next = useRef<HTMLButtonElement>(null)
  const { word, selectedWord, transition } = selection
  const [details, setDetails] = useState<QuranWord>()
  const [flag, setFlag] = useState<HTMLDivElement | null>(null)
  const [sources, setSources] = useState<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    if (!selectedWord) return

    const controller = new AbortController()

    dictionaries.select(selectedWord, controller.signal).then(
      ({ grammar }) => {
        if (!controller.signal.aborted && grammar)
          setDetails({ ...selectedWord, grammar: grammar.result })
      },
      () => {
        if (!controller.signal.aborted) setDetails(undefined)
      },
    )

    return () => controller.abort()
  }, [selectedWord, dictionaries])

  const loading = transition?.status === 'loading'
  const failed = transition?.status === 'failed'
  const direction =
    (loading || failed) && transition.direction === -1 ? 'previous' : 'next'
  if (!word) return null

  const selectedOccurrence = occurrenceKey(word)
  const analysisWord =
    details &&
    occurrenceKey(details) === selectedOccurrence &&
    (details.grammar?.status === 'available' ||
      word.grammar?.status !== 'available')
      ? details
      : word

  return (
    <WordDialog
      dismiss={() => {
        setTab('grammar')
        selection.clear()
      }}
      getReturnFocusTarget={() =>
        document.getElementById(`reader-word-${selectedOccurrence}`) ??
        undefined
      }
      fallbackFocusRef={readingFocusRef}
      summary={
        <>
          <p className="m-0 min-w-0 flex-1 text-sm font-medium text-ui-muted">
            {chapterName} · Verse {word.verse}
          </p>

          <div className="contents" ref={setFlag} />
        </>
      }
    >
      <WordTools value={{ flag, sources }}>
        <TabsRoot
          value={tab}
          onValueChange={setTab}
          activationMode="manual"
          className="grid min-h-0 min-w-0 grid-rows-[auto_auto_minmax(0,1fr)]"
        >
          <WordContext key={selectedOccurrence} word={analysisWord} />

          <TabsList
            aria-label="Word details"
            className="flex flex-wrap border-b border-ui-border [&>button]:flex-1 [&>button]:whitespace-nowrap [&>button]:px-0.5 max-sm:[&>button]:text-sm max-[23rem]:[&>button]:text-xs"
          >
            <TabsTrigger value="grammar">Grammar</TabsTrigger>

            <TabsTrigger value="hans-wehr">Hans Wehr</TabsTrigger>

            <TabsTrigger ref={lane} value="dictionary">
              Lane’s
            </TabsTrigger>

            <TabsTrigger value="mufradat">Mufradāt</TabsTrigger>
          </TabsList>

          <WordStudyTab key={`grammar:${selectedOccurrence}`} value="grammar">
            <WordGrammar word={analysisWord} onRetryGrammar={onRetryGrammar} />

            <DictionarySources label="Source notes">
              <p>Grammar · Quranic Arabic Corpus v0.4</p>
            </DictionarySources>
          </WordStudyTab>

          <WordStudyTab key={`mufradat:${selectedOccurrence}`} value="mufradat">
            <WordMufradat
              word={analysisWord}
              reader={dictionaries.mufradat}
              compareLane={() => {
                setTab('dictionary')
                lane.current?.focus()
              }}
            />
          </WordStudyTab>

          <WordStudyTab
            key={`dictionary:${selectedOccurrence}`}
            value="dictionary"
          >
            <WordDictionary word={analysisWord} reader={dictionaries.lane} />
          </WordStudyTab>

          <WordStudyTab
            key={`hans-wehr:${selectedOccurrence}`}
            value="hans-wehr"
          >
            <WordHansWehr key={selectedOccurrence} word={analysisWord} />
          </WordStudyTab>
        </TabsRoot>
      </WordTools>

      <div className="border-t border-ui-border pt-2">
        <div
          role={loading ? 'status' : undefined}
          aria-live="polite"
          className="text-sm text-ui-muted"
        >
          {loading && `Loading ${direction} word…`}
        </div>

        {failed && (
          <p role="alert" className="my-1 text-sm">
            Could not load the {direction} word.
          </p>
        )}

        {transition?.status === 'unavailable' && (
          <p role="alert" className="my-1 text-sm">
            Word data is unavailable for verse {transition.verse}.
          </p>
        )}

        {(failed || (loading && transition.retrying)) && (
          <Button
            icon="retry"
            variant="ghost"
            size="compact"
            aria-disabled={loading}
            onClick={(event) => {
              const trigger = event.currentTarget
              const destination = direction === 'previous' ? previous : next

              selection.retry(() => {
                if (document.activeElement === trigger)
                  destination.current?.focus()
              })
            }}
          >
            Retry word navigation
          </Button>
        )}

        <div className="flex flex-wrap items-center justify-between">
          <div ref={setSources} />

          <nav
            className="flex items-center justify-between gap-2 text-xs"
            aria-label="Word navigation"
          >
            <IconButton
              icon="previous"
              label="Next word"
              ref={next}
              disabled={!selection.next}
              aria-disabled={loading || undefined}
              onClick={selection.moveNext}
            />

            <span>
              Word {selection.index + 1} of {selection.count}
            </span>

            <IconButton
              icon="next"
              label="Previous word"
              ref={previous}
              disabled={!selection.previous}
              aria-disabled={loading || undefined}
              onClick={selection.movePrevious}
            />
          </nav>
        </div>
      </div>
    </WordDialog>
  )
}

function WordContext({ word }: { readonly word: QuranWord }) {
  const stems =
    word.grammar?.status === 'available'
      ? word.grammar.segments.filter((segment) => segment.kind === 'stem')
      : []

  return (
    <section
      aria-label="In this aayah"
      className="max-h-[26dvh] overflow-auto px-1 pb-2 wrap-anywhere"
    >
      <WordContent word={word} />

      {stems.map(({ lemma, root, partOfSpeech }, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: Stem order identifies each part of the selected Corpus word.
          key={index}
          className="flex flex-wrap items-baseline gap-x-2 text-sm text-ui-muted [&>span+span]:before:me-2 [&>span+span]:before:text-ui-muted [&>span+span]:before:content-['·']"
        >
          <span>{partOfSpeech}</span>

          {lemma && (
            <span>
              Dictionary form{' '}
              <bdi
                className="text-lg text-ui-foreground"
                lang="ar"
                dir="rtl"
                translate="no"
              >
                {lemma}
              </bdi>
            </span>
          )}

          {root && (
            <span>
              Root{' '}
              <bdi
                className="text-lg text-ui-foreground"
                lang="ar"
                dir="rtl"
                translate="no"
              >
                {root}
              </bdi>
            </span>
          )}
        </div>
      ))}
    </section>
  )
}

function WordStudyTab({
  value,
  children,
}: {
  readonly value: 'grammar' | 'dictionary' | 'mufradat' | 'hans-wehr'
  readonly children: ReactNode
}) {
  return (
    <TabsContent
      value={value}
      className="min-h-0 overflow-auto px-1 [scrollbar-gutter:stable] [&_details]:my-0"
    >
      {children}
    </TabsContent>
  )
}
