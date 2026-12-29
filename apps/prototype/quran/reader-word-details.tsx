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
  const next = useRef<HTMLButtonElement>(null)
  const { word, selectedWord, transition } = selection
  const [details, setDetails] = useState<QuranWord>()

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
      dismiss={selection.clear}
      getReturnFocusTarget={() =>
        document.getElementById(`reader-word-${selectedOccurrence}`) ??
        undefined
      }
      fallbackFocusRef={readingFocusRef}
      summary={<WordContent word={word} chapterName={chapterName} />}
    >
      <TabsRoot
        defaultValue="grammar"
        activationMode="manual"
        className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)]"
      >
        <TabsList
          aria-label="Word details"
          className="flex flex-wrap border-b border-ui-border [&>button]:flex-1 [&>button]:whitespace-nowrap [&>button]:px-0.5 max-sm:[&>button]:text-sm max-[23rem]:[&>button]:text-xs"
        >
          <TabsTrigger value="grammar">Grammar</TabsTrigger>

          <TabsTrigger value="hans-wehr">Hans Wehr</TabsTrigger>

          <TabsTrigger value="dictionary">Lane’s</TabsTrigger>

          <TabsTrigger value="mufradat">Mufradāt</TabsTrigger>
        </TabsList>

        <WordStudyTab
          key={`grammar:${selectedOccurrence}`}
          value="grammar"
          meaning={word.meaning}
        >
          <WordGrammar word={analysisWord} onRetryGrammar={onRetryGrammar} />
        </WordStudyTab>

        <WordStudyTab
          key={`mufradat:${selectedOccurrence}`}
          value="mufradat"
          meaning={word.meaning}
        >
          <WordMufradat word={analysisWord} reader={dictionaries.mufradat} />
        </WordStudyTab>

        <WordStudyTab
          key={`dictionary:${selectedOccurrence}`}
          value="dictionary"
          meaning={word.meaning}
        >
          <WordDictionary word={analysisWord} reader={dictionaries.lane} />
        </WordStudyTab>

        <WordStudyTab
          key={`hans-wehr:${selectedOccurrence}`}
          value="hans-wehr"
          meaning={word.meaning}
        >
          <WordHansWehr key={selectedOccurrence} word={analysisWord} />
        </WordStudyTab>
      </TabsRoot>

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
    </WordDialog>
  )
}

function WordStudyTab({
  value,
  meaning,
  children,
}: {
  readonly value: 'grammar' | 'dictionary' | 'mufradat' | 'hans-wehr'
  readonly meaning: QuranWord['meaning']
  readonly children: ReactNode
}) {
  return (
    <TabsContent
      value={value}
      className="min-h-0 overflow-auto px-1 [scrollbar-gutter:stable]"
    >
      <p className="mt-3 text-base font-semibold">
        {meaning ?? 'Meaning unavailable for this word.'}
      </p>

      {children}

      <div
        role="note"
        aria-label="Word sources"
        className="mt-6 border-t border-ui-border pt-3 text-sm text-ui-muted"
      >
        English word data · Quran Foundation
      </div>
    </TabsContent>
  )
}
