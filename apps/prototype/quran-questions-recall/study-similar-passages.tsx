import { Button, Input } from '@scratch-pages/ui'
import { SearchQuerySchema } from '@scratch-pages/api-contracts/quran-search'
import { useEffect, useId, useRef, useState } from 'react'
import { readableArabic } from '../src/features/mushaf/mushaf-source'
import {
  formatPassage,
  parseStudyPassage,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import { normalizePassageText } from '@prototype/src/features/study/study-search-text'

const suggestionLimit = 5
const firstSuggestedSurah = 17
type SearchScope = 'focused' | 'all'

type Suggestions = {
  readonly passages: readonly StudyPassage[]
  readonly visible: number
  readonly focusIndex?: number | undefined
}

async function loadSuggestions(query: string) {
  const { default: passages } = await import('virtual:study-passages')
  const phrase = normalizePassageText(query === 'ضيزا' ? 'ضيزى' : query)

  return passages.flatMap(([reference, text]) => {
    if (!text.includes(phrase)) return []

    const passage = parseStudyPassage(reference)
    if (!passage) throw new Error('Invalid passage reference')

    return [passage]
  })
}

function focusSuggestion(button: HTMLButtonElement | null) {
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
  const matches = suggestions?.passages.filter(
    ({ surah, start }) =>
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

        {inputError && (
          <p id={errorId} role="alert">
            Enter an Arabic phrase or a valid reference such as 20:118.
          </p>
        )}

        <Button className="justify-self-start" variant="outline" type="submit">
          {reference ? referenceAction : 'Find similar passages'}
        </Button>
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
          className="m-0 grid list-none gap-2 p-0"
        >
          {matches.slice(0, suggestions.visible).map((passage, index) => (
            <li key={formatPassage(passage)}>
              <Button
                ref={
                  index === suggestions.focusIndex ? focusSuggestion : undefined
                }
                variant="outline"
                onClick={() => onSelect(passage)}
              >
                <bdi>{formatPassage(passage)}</bdi>
              </Button>
            </li>
          ))}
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
