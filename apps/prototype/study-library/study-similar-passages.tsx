import { Button, Input } from '@scratch-pages/ui'
import { SearchQuerySchema } from '@scratch-pages/api-contracts/quran-search'
import { useEffect, useId, useRef, useState } from 'react'
import { readableArabic } from '../src/features/mushaf/mushaf-source'
import { getSearchResults } from '../src/features/quran/quran-api'
import {
  formatPassage,
  parseStudyPassage,
  type StudyPassage,
} from './study-passages'

const suggestionLimit = 5
const firstSuggestedSurah = 17
type SearchScope = 'focused' | 'all'

type SuggestionPage = {
  readonly passages: readonly StudyPassage[]
  readonly nextPage: string | null
  readonly cursors: readonly string[]
}

type Suggestions = SuggestionPage & {
  readonly query: string
  readonly visible: number
  readonly focusIndex?: number | undefined
}

async function loadSuggestions(
  query: string,
  scope: SearchScope,
  compared: readonly StudyPassage[],
  visible: number,
  signal: AbortSignal,
  previous?: SuggestionPage,
): Promise<SuggestionPage> {
  if (previous && (previous.passages.length >= visible || !previous.nextPage))
    return previous

  const result = await getSearchResults(
    {
      query,
      language: 'arabic',
      page: previous?.nextPage ?? null,
    },
    signal,
  )
  if (result.status === 'unavailable') throw new Error('Search unavailable')

  const cursors = previous?.cursors ?? []
  if (result.nextPage && cursors.includes(result.nextPage))
    throw new Error('Search cursor repeated')

  const matches = result.results
    .filter(
      ({ chapter, verse }) =>
        (scope === 'all' || chapter >= firstSuggestedSurah) &&
        !compared.some(
          ({ surah, start, end }) =>
            surah === chapter && start <= verse && end >= verse,
        ),
    )
    .map(({ chapter, verse }) => ({ surah: chapter, start: verse, end: verse }))
  const passages = [
    ...new Map(
      [...(previous?.passages ?? []), ...matches].map((passage) => [
        formatPassage(passage),
        passage,
      ]),
    ).values(),
  ]

  return loadSuggestions(query, scope, compared, visible, signal, {
    passages,
    nextPage: result.nextPage,
    cursors: result.nextPage ? [...cursors, result.nextPage] : cursors,
  })
}

function focusSuggestion(button: HTMLButtonElement | null) {
  button?.focus()
}

export function StudySimilarPassages({
  compared,
  onSelect,
}: {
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
  const submittedPhrase = useRef<string>(undefined)
  const reference = parseStudyPassage(query)

  useEffect(() => () => active.current?.abort(), [])

  async function search(
    text: string,
    range: SearchScope,
    previous?: Suggestions,
  ) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    const visible = (previous?.visible ?? 0) + suggestionLimit
    submittedPhrase.current = text
    setStatus('loading')
    if (!previous) setSuggestions(undefined)

    try {
      const result = await loadSuggestions(
        text,
        range,
        compared,
        visible,
        controller.signal,
        previous,
      )
      if (controller.signal.aborted) return

      setSuggestions({
        ...result,
        query: text,
        visible,
        focusIndex:
          previous && document.activeElement === more.current
            ? Math.min(previous.visible, result.passages.length - 1)
            : undefined,
      })
      setStatus('idle')
    } catch {
      if (!controller.signal.aborted) setStatus('failed')
    }
  }

  return (
    <div className="grid gap-2 border-t border-ui-border pt-3">
      <h4 className="m-0 font-semibold">Similar passages</h4>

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

          void search(phrase.data, scope)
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
          {reference ? 'Compare reference' : 'Find similar passages'}
        </Button>
      </form>

      <Button
        icon="search"
        size="compact"
        className="justify-self-start"
        variant="ghost"
        aria-pressed={scope === 'all'}
        onClick={() => {
          const range = scope === 'focused' ? 'all' : 'focused'
          setScope(range)
          if (submittedPhrase.current)
            void search(submittedPhrase.current, range)
        }}
      >
        Search the whole Qur’an
      </Button>

      {status === 'loading' && <p role="status">Finding similar passages…</p>}

      {status === 'failed' && (
        <p role="alert">
          Could not find similar passages. Try the search again.
        </p>
      )}

      {suggestions?.passages.length === 0 && (
        <p role="status">No matching passages in this range.</p>
      )}

      {suggestions && suggestions.passages.length > 0 && (
        <ul
          aria-label="Similar passages"
          className="m-0 grid list-none gap-2 p-0"
        >
          {suggestions.passages
            .slice(0, suggestions.visible)
            .map((passage, index) => (
              <li key={formatPassage(passage)}>
                <Button
                  ref={
                    index === suggestions.focusIndex
                      ? focusSuggestion
                      : undefined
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

      {suggestions &&
        (suggestions.passages.length > suggestions.visible ||
          suggestions.nextPage) && (
          <Button
            icon="more"
            size="compact"
            ref={more}
            className="justify-self-start"
            variant="ghost"
            aria-disabled={status === 'loading'}
            onClick={() => {
              if (status !== 'loading')
                void search(suggestions.query, scope, suggestions)
            }}
          >
            Show more passages
          </Button>
        )}
    </div>
  )
}
