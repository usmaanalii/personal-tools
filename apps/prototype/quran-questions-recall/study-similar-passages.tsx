import { Button, IconButton, Input } from '@scratch-pages/ui'
import { ReferenceButton } from './reference-button'
import { SearchQuerySchema } from '@scratch-pages/api-contracts/quran-search'
import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { readableArabic } from '../src/features/mushaf/mushaf-source'
import { arabicFontClassName } from '@prototype/src/features/quran/arabic-presentation'
import {
  formatPassage,
  parseStudyPassage,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'

export const suggestionLimit = 5
const firstSuggestedSurah = 17
type SearchScope = 'focused' | 'all'

type Suggestions = {
  readonly passages: Awaited<ReturnType<typeof loadSuggestions>>
  readonly visible: number
  readonly focusIndex?: number | undefined
}

export async function loadSuggestions(query: string) {
  const { passageIndex } = await import('./study-passage-index')
  const phrase = normalizePassageText(query === 'ضيزا' ? 'ضيزى' : query)

  return passageIndex.flatMap(({ reference, normalized, arabic }) => {
    if (!normalized.includes(phrase)) return []

    const passage = parseStudyPassage(reference)
    if (!passage) throw new Error('Invalid passage reference')

    return [{ passage, arabic, normalized, phrase }]
  })
}

function HighlightedAayah({
  arabic,
  normalized,
  phrase,
}: Suggestions['passages'][number]) {
  // The search index folds ءَا into one letter and omits vowel marks and tatweel.
  const offsets = Array.from(
    arabic.matchAll(/ءَا|[^\p{M}ـ]/gu),
    (letter) => letter.index,
  )
  const matches = offsets.flatMap((start, index) => {
    if (!normalized.startsWith(phrase, index)) return []

    return [{ start, end: offsets[index + phrase.length] ?? arabic.length }]
  })

  return (
    <span
      lang="ar"
      dir="rtl"
      className={`${arabicFontClassName} wrap-anywhere text-right text-xl leading-loose text-ui-foreground`}
    >
      {matches.map(({ start, end }, index) => {
        const previousEnd = matches[index - 1]?.end ?? 0

        return (
          <Fragment key={start}>
            {arabic.slice(previousEnd, start)}

            <mark className="bg-ui-primary/15 text-ui-primary underline decoration-2 underline-offset-4">
              {arabic.slice(Math.max(previousEnd, start), end)}
            </mark>
          </Fragment>
        )
      })}

      {arabic.slice(matches.at(-1)?.end)}
    </span>
  )
}

export function focusSuggestion(button: HTMLButtonElement | null) {
  button?.focus()
}

export function StudySimilarPassages({
  compared,
  onSelect,
  action = 'compare',
}: {
  readonly action?: 'open' | 'compare'
  readonly compared: readonly StudyPassage[]
  readonly onSelect: (passage: StudyPassage) => void
}) {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestions>()
  const [scope, setScope] = useState<SearchScope>('focused')
  const [status, setStatus] = useState<'idle' | 'loading' | 'failed'>('idle')
  const [inputError, setInputError] = useState(false)
  const inputId = useId()
  const errorId = useId()
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController>(null)
  const more = useRef<HTMLButtonElement>(null)
  const reference = parseStudyPassage(query)
  const referenceAction =
    action === 'open' ? 'Open passage' : 'Compare reference'
  const submitLabel = reference ? referenceAction : 'Find similar passages'
  const matches = suggestions?.passages.filter(
    ({ passage: { surah, start } }) =>
      (scope === 'all' || surah >= firstSuggestedSurah) &&
      !compared.some(
        (passage) =>
          passage.surah === surah &&
          passage.start <= start &&
          passage.end >= start,
      ),
  )

  useEffect(() => () => active.current?.abort(), [])

  async function search(text: string) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setStatus('loading')
    setSuggestions(undefined)

    try {
      const passages = await loadSuggestions(text)
      if (controller.signal.aborted) return

      setSuggestions({ passages, visible: suggestionLimit })
      setStatus('idle')
    } catch {
      if (!controller.signal.aborted) setStatus('failed')
    }
  }

  return (
    <div className="grid gap-2 border-t border-ui-border pt-3">
      {action === 'compare' && (
        <h4 className="m-0 font-semibold">Similar passages</h4>
      )}

      <p className="m-0 text-sm">
        {scope === 'focused' ? 'Al-Isrāʾ through An-Nās' : 'Whole Qur’an'}
      </p>

      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (reference) {
            onSelect(reference)
            return
          }

          const phrase = SearchQuerySchema.shape.query.safeParse(query)
          if (!phrase.success || !readableArabic.test(phrase.data)) {
            active.current?.abort()
            setStatus('idle')
            setInputError(true)
            input.current?.focus()
            return
          }

          void search(phrase.data)
        }}
      >
        <label htmlFor={inputId}>Arabic phrase or passage reference</label>

        <div className="flex items-center gap-2">
          <Input
            id={inputId}
            ref={input}
            dir="auto"
            aria-invalid={inputError || undefined}
            aria-describedby={inputError ? errorId : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value)
              setInputError(false)
            }}
            required
          />

          {!reference && (
            <IconButton icon="search" label={submitLabel} type="submit" />
          )}
        </div>

        {inputError && (
          <p id={errorId} role="alert">
            Enter an Arabic phrase or a valid reference such as 20:118.
          </p>
        )}

        {reference && (
          <Button
            className="justify-self-start"
            variant="outline"
            type="submit"
          >
            {submitLabel}
          </Button>
        )}
      </form>

      <Button
        icon="search"
        size="compact"
        className="justify-self-start"
        variant="ghost"
        onClick={() => {
          const range = scope === 'focused' ? 'all' : 'focused'
          setScope(range)
          if (suggestions)
            setSuggestions({
              passages: suggestions.passages,
              visible: suggestionLimit,
            })
        }}
      >
        {scope === 'all'
          ? 'Limit search to Al-Isrāʾ through An-Nās'
          : 'Search the whole Qur’an'}
      </Button>

      {status === 'loading' && <p role="status">Finding similar passages…</p>}

      {status === 'failed' && (
        <p role="alert">
          Could not find similar passages. Try the search again.
        </p>
      )}

      {matches?.length === 0 && (
        <p role="status">No matching passages in this range.</p>
      )}

      {suggestions && matches && matches.length > 0 && (
        <ul
          aria-label="Similar passages"
          className={
            action === 'open'
              ? 'm-0 grid list-none gap-2 p-0'
              : 'm-0 flex list-none flex-wrap gap-2 p-0'
          }
        >
          {matches.slice(0, suggestions.visible).map((result, index) => {
            const reference = formatPassage(result.passage)
            const selection = {
              ref:
                index === suggestions.focusIndex ? focusSuggestion : undefined,
              onClick: () => onSelect(result.passage),
            }

            return (
              <li key={reference}>
                {action === 'open' ? (
                  <Button
                    {...selection}
                    variant="ghost"
                    className="w-full flex-row-reverse justify-between! gap-4! rounded-none! border-t! border-solid border-ui-border px-1! py-2! text-sm! text-ui-primary! hover:bg-ui-primary/5!"
                  >
                    <HighlightedAayah {...result} />

                    <bdi dir="ltr" className="shrink-0 tabular-nums">
                      {reference}
                    </bdi>
                  </Button>
                ) : (
                  <ReferenceButton {...selection}>
                    <bdi dir="ltr">{reference}</bdi>
                  </ReferenceButton>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {suggestions && matches && matches.length > suggestions.visible && (
        <Button
          icon="more"
          size="compact"
          ref={more}
          className="justify-self-start"
          variant="ghost"
          onClick={() => {
            setSuggestions({
              ...suggestions,
              visible: suggestions.visible + suggestionLimit,
              focusIndex:
                document.activeElement === more.current
                  ? suggestions.visible
                  : undefined,
            })
          }}
        >
          Show more passages
        </Button>
      )}
    </div>
  )
}
