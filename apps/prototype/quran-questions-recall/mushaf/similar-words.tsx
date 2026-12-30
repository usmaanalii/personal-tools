import { Button, IconButton } from '@scratch-pages/ui'
import { WordSheet } from './word-sheet'
import { useEffect, useState } from 'react'
import type { MushafWordActivation } from '@prototype/src/features/mushaf/mushaf-page'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import {
  formatPassage,
  parseStudyPassage,
} from '@prototype/src/features/study/study-passages'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'
import { loadSuggestions } from '../study-similar-passages'
import {
  loadComparisonText,
  type ComparisonSource,
} from '../study-comparison-text'
import { ComparedPassages } from '../study-passage-comparison'

type Lookup = {
  readonly word: MushafWordActivation
  readonly source: ComparisonSource
}

async function loadMatch(
  { word, source }: Lookup,
  index: number,
  signal: AbortSignal,
) {
  const origin = getAayahReference(word.ref)
  const passage = parseStudyPassage(origin)
  const phrase = normalizePassageText(word.text)
  const matches = (await loadSuggestions(word.text)).filter(
    (item) =>
      formatPassage(item.passage) !== origin &&
      item.normalized.split(' ').includes(phrase),
  )
  const match = matches[index]

  if (!match) return null
  if (!passage) throw new Error('Invalid selected passage')

  const texts = await loadComparisonText(passage, match.passage, signal, source)
  const words = texts[1].aayahs[0]?.words ?? []
  const position = words.findIndex(
    ({ text }) => normalizePassageText(text) === phrase,
  )
  const selected = words[position]

  if (!selected) throw new Error('Could not verify the selected wording')

  return {
    matches,
    texts,
    selected,
    before: words.slice(Math.max(0, position - 2), position),
    after: words.slice(position + 1, position + 3),
  }
}

export function SimilarWords({
  word,
  source,
  onClose,
}: Lookup & { readonly onClose: () => void }) {
  const [index, select] = useState(0)
  const [view, show] = useState<'match' | 'all' | 'compare'>('match')
  const [result, setResult] = useState<
    Awaited<ReturnType<typeof loadMatch>> | 'failed'
  >()
  const match = result === 'failed' ? undefined : result

  useEffect(() => {
    if (result !== undefined) return

    const controller = new AbortController()

    void loadMatch({ word, source }, index, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setResult(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult('failed')
      })

    return () => controller.abort()
  }, [word, source, index, result])

  function openMatch(next: number) {
    show('match')
    if (next === index) return

    setResult(undefined)
    select(next)
  }

  const reference = match?.texts[1].label ?? 'Similar passages'
  const preview = view === 'all' ? 'All matches' : reference

  return (
    <WordSheet
      word={word}
      title="Similar passages"
      preview={view === 'compare' ? `Compare ${reference}` : preview}
      onClose={onClose}
    >
      {result === undefined && <p role="status">Finding similar passages…</p>}

      {result === null && <p role="status">No other matching passages.</p>}

      {result === 'failed' && (
        <>
          <p role="alert">Could not verify the matching passage.</p>

          <Button onClick={() => setResult(undefined)}>Retry</Button>
        </>
      )}

      {match && view === 'match' && (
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
              disabled={index === match.matches.length - 1}
              onClick={() => openMatch(index + 1)}
            />

            <Button
              variant="ghost"
              className="ms-auto"
              onClick={() => show('all')}
            >
              All matches
            </Button>

            <Button variant="ghost" onClick={() => show('compare')}>
              Compare
            </Button>
          </div>
        </>
      )}

      {match && view === 'all' && (
        <div className="flex flex-wrap">
          {match.matches.map(({ passage }, position) => (
            <Button
              variant="ghost"
              key={formatPassage(passage)}
              onClick={() => openMatch(position)}
            >
              {formatPassage(passage)}
            </Button>
          ))}
        </div>
      )}

      {match && view === 'compare' && <ComparedPassages texts={match.texts} />}
    </WordSheet>
  )
}
