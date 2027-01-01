import { Button, IconButton } from '@scratch-pages/ui'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
} from 'react'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import { parseStudyPassage } from '@prototype/src/features/study/study-passages'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'
import {
  loadComparisonText,
  type ComparisonSource,
} from '../study-comparison-text'
import { ComparedPassages } from '../study-passage-comparison'
import { MatchSearch, type WordMatch } from './match-search'
import { ProtectedPage } from './protected-page'
import { WordSheet } from './word-sheet'

type Lookup = {
  readonly word: MushafWordActivation
  readonly source: ComparisonSource
}

type Reader = ComponentProps<typeof ProtectedPage>
type SimilarWordsProps = Lookup &
  Pick<Reader, 'reading' | 'questions'> & {
    readonly onRate: Reader['onRate'] | undefined
    readonly onClose: () => void
  }

async function verifyMatch(
  { word, source }: Lookup,
  match: WordMatch,
  signal: AbortSignal,
) {
  const passage = parseStudyPassage(getAayahReference(word.ref))

  if (!passage) throw new Error('Invalid selected passage')

  const texts = await loadComparisonText(passage, match.passage, signal, source)
  const words = texts[1].aayahs[0]?.words ?? []
  const { offset, end } = match
  const span = words.slice(offset, end)
  const selected = span[0]
  const expected = match.words.slice(offset, end)

  if (
    !selected ||
    span.length !== expected.length ||
    span.some(
      ({ text }, i) =>
        normalizePassageText(text) !== normalizePassageText(expected[i] ?? ''),
    )
  )
    throw new Error('Could not verify the selected wording')

  return {
    texts,
    selected,
    span,
    before: words.slice(Math.max(0, offset - 2), offset),
    after: words.slice(end, end + 2),
  }
}

type VerifiedMatch = Awaited<ReturnType<typeof verifyMatch>>

async function loadPreview(lookup: Lookup, index: number, signal: AbortSignal) {
  const { getWordMatches } = await import('../study-passage-index')
  const origin = getAayahReference(lookup.word.ref)
  const search = (query: string) => getWordMatches(query, origin)
  const matches = search(lookup.word.text)
  const match = matches[index]

  if (!match) return null

  const preview = await verifyMatch(lookup, match, signal)

  return { matches, search, preview }
}

function useMatch<T, R>(
  { word, source }: Lookup,
  target: T,
  load: (lookup: Lookup, target: T, signal: AbortSignal) => Promise<R>,
) {
  const [result, setResult] = useState<R | 'failed'>()

  useEffect(() => {
    if (result !== undefined) return

    const controller = new AbortController()

    void load({ word, source }, target, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setResult(value)
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult('failed')
      })

    return () => controller.abort()
  }, [word, source, target, load, result])

  return { result, reload: () => setResult(undefined) }
}

function MatchActions({
  word,
  source,
  match,
  onCompare,
}: Lookup & {
  readonly match: WordMatch
  readonly onCompare: (result: VerifiedMatch) => void
}) {
  const { result, reload } = useMatch({ word, source }, match, verifyMatch)
  const action = result === 'failed' ? 'Retry' : 'Compare'

  function activate() {
    if (!result) return
    if (result === 'failed') return reload()

    onCompare(result)
  }

  return (
    <>
      {result === 'failed' && (
        <span role="alert">Could not verify {match.label}.</span>
      )}

      <Button
        variant="ghost"
        className="text-ui-primary!"
        aria-disabled={!result}
        onClick={activate}
      >
        {result ? action : <span role="status">Checking {match.label}…</span>}
      </Button>
    </>
  )
}

type View =
  | 'match'
  | 'all'
  | {
      readonly from: 'match' | 'all'
      readonly screen: 'compare' | 'page'
      readonly comparison: VerifiedMatch
    }

function getHeading(view: View, preview: VerifiedMatch | undefined) {
  if (view === 'match') return preview?.texts[1].label ?? 'Similar passages'
  if (view === 'all') return 'All matches'

  const reference = view.comparison.texts[1].label

  return view.screen === 'compare'
    ? `Compare ${reference}`
    : `Mushaf · ${reference}`
}

export function SimilarWords(props: SimilarWordsProps) {
  const { word, source, onClose } = props
  const [index, select] = useState(0)
  const [view, show] = useState<View>('match')
  const { result, reload } = useMatch(props, index, loadPreview)
  const loaded = result === 'failed' ? undefined : result
  const match = loaded?.preview
  const previous = typeof view === 'string' ? 'match' : view.from
  const searching = view === 'all' || previous === 'all'

  function openMatch(next: number) {
    reload()
    select(next)
  }

  return (
    <WordSheet
      word={word}
      title="Similar passages"
      preview={getHeading(view, match)}
      back={
        view !== 'match' && (
          <IconButton
            icon="back"
            label={previous === 'all' ? 'Back to results' : 'Back to preview'}
            className="text-ui-primary!"
            onClick={() => show(previous)}
          />
        )
      }
      onClose={onClose}
    >
      {result === undefined && <p role="status">Finding similar passages…</p>}

      {result === null && <p role="status">No other matching passages.</p>}

      {result === 'failed' && (
        <>
          <p role="alert">Could not verify the matching passage.</p>

          <Button onClick={reload}>Retry</Button>
        </>
      )}

      {loaded && match && view === 'match' && (
        <>
          <p dir="rtl" lang="ar" className="my-2 text-2xl leading-loose">
            {match.before.map(({ text }) => text).join(' ')}{' '}
            <mark className="bg-orange-200/60 text-ui-foreground underline decoration-ui-primary underline-offset-8">
              {match.selected.text}
            </mark>{' '}
            {match.after.map(({ text }) => text).join(' ')}
          </p>

          <div
            dir="ltr"
            className="flex flex-wrap items-center text-ui-primary [&_button]:px-2! [&_button]:text-inherit!"
          >
            <IconButton
              icon="previous"
              label="Previous match"
              disabled={!index}
              onClick={() => openMatch(index - 1)}
            />

            <IconButton
              icon="next"
              label="Next match"
              disabled={index === loaded.matches.length - 1}
              onClick={() => openMatch(index + 1)}
            />

            <Button
              variant="ghost"
              className="ms-auto"
              onClick={() => show('all')}
            >
              All matches
            </Button>

            <Button
              variant="ghost"
              onClick={() =>
                show({ screen: 'compare', from: 'match', comparison: match })
              }
            >
              Compare
            </Button>
          </div>
        </>
      )}

      {loaded && searching && (
        <MatchSearch
          visible={view === 'all'}
          initialQuery={word.text}
          initialMatches={loaded.matches}
          search={loaded.search}
          renderActions={(item) => (
            <MatchActions
              word={word}
              source={source}
              match={item}
              onCompare={(comparison) =>
                show({ screen: 'compare', from: 'all', comparison })
              }
            />
          )}
        />
      )}

      {typeof view !== 'string' && view.screen === 'compare' && (
        <>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1 py-3">
            <ComparedPassages
              texts={view.comparison.texts}
              highlights={[
                word.ref,
                ...view.comparison.span.map(({ ref }) => ref),
              ]}
            />
          </div>

          <Button
            variant="ghost"
            icon="read"
            className="self-start text-ui-primary!"
            onClick={() => show({ ...view, screen: 'page' })}
          >
            Open in Mushaf
          </Button>
        </>
      )}

      {typeof view !== 'string' && view.screen === 'page' && (
        <MatchedPage {...props} match={view.comparison} />
      )}
    </WordSheet>
  )
}

function MatchedPage({
  match,
  source,
  reading,
  questions,
  onRate = () => {
    throw new Error('Rating unavailable')
  },
}: SimilarWordsProps & { readonly match: VerifiedMatch }) {
  const [activeWord, setActiveWord] = useState(match.selected.ref)
  const openingFocus = useRef<Element | null>(null)

  useLayoutEffect(() => {
    openingFocus.current = document.activeElement
  }, [])

  return (
    <div className="mx-auto w-full max-w-xl overflow-y-auto [&_.mushaf-sheet]:mx-auto">
      <ProtectedPage
        number={match.selected.page}
        source={source}
        reading={reading}
        questions={questions}
        onRate={onRate}
        highlightedWords={[activeWord]}
        arrowKeyNavigation
        onWordActivate={({ ref }) => setActiveWord(ref)}
        onWordElement={(ref, element) => {
          if (
            ref !== activeWord ||
            !element ||
            document.activeElement !== openingFocus.current
          )
            return

          element.focus()
          element.scrollIntoView({ block: 'center' })
        }}
      />
    </div>
  )
}
