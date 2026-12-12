import { useEffect, useId, useRef, useState, type Ref } from 'react'
import { Button, Input } from '@scratch-pages/ui'
import type {
  SearchRequest,
  SearchResponse,
} from '@scratch-pages/api-contracts/quran-search'
import { getSearchResults } from '../src/features/quran/quran-api'
import { SearchResults } from './search-results'

type SearchPanelProps = {
  readonly headingRef?: Ref<HTMLHeadingElement>
  readonly onOpenVerse: (chapter: number, verse: number) => void
  readonly referenceError?: string
  readonly onEdit?: () => void
}

export function SearchPanel({
  headingRef,
  onOpenVerse,
  referenceError,
  onEdit,
}: SearchPanelProps) {
  const [query, setQuery] = useState('')
  const [inputError, setInputError] = useState('')
  const errorId = useId()
  const inputId = useId()
  const [response, setResponse] = useState<
    | SearchResponse
    | { status: 'loading' }
    | { status: 'error'; input: SearchRequest }
    | null
  >(null)
  const request = useRef<AbortController | null>(null)
  const error = referenceError || inputError

  useEffect(() => () => request.current?.abort(), [])

  async function search(input: SearchRequest) {
    request.current?.abort()

    const controller = new AbortController()
    request.current = controller
    setResponse({ status: 'loading' })

    try {
      const result = await getSearchResults(input, controller.signal)

      if (!controller.signal.aborted) setResponse(result)
    } catch {
      if (!controller.signal.aborted) setResponse({ status: 'error', input })
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  function searchPage(page: string | null) {
    const text = query.trim()
    const language = /\p{Script=Arabic}/u.test(text) ? 'arabic' : 'english'

    void search({ query: text, language, page })
  }

  return (
    <section>
      {headingRef && (
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-0 mb-4 font-ui-heading text-xl font-semibold"
        >
          Search
        </h1>
      )}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          const text = query.trim()

          if (!text) {
            setInputError('Enter a reference or search term.')
            return
          }

          const reference = /^(\d+):(\d+)$/.exec(text)

          if (reference) {
            onOpenVerse(Number(reference[1]), Number(reference[2]))
            return
          }

          if (text.includes(':')) {
            onOpenVerse(0, 0)
            return
          }

          searchPage(null)
        }}
      >
        <label htmlFor={inputId} className="block text-sm font-semibold">
          Search the Quran
          <Input
            id={inputId}
            className="mt-2"
            value={query}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              request.current?.abort()
              setQuery(event.target.value)
              setInputError('')
              onEdit?.()
              setResponse(null)
            }}
          />
        </label>
        <p className="text-sm text-ui-muted">
          Enter a chapter and verse, such as 1:3.
        </p>
        <Button type="submit">Search Quran</Button>
      </form>
      {error && (
        <p id={errorId} role="alert" className="text-ui-error">
          {error}
        </p>
      )}
      {response?.status === 'unavailable' && (
        <p role="status" className="text-ui-muted">
          Quran text search is not available yet.
        </p>
      )}
      {response?.status === 'ready' && response.coverage === 'limited' && (
        <p>Search is limited to chapters available in the reader.</p>
      )}
      {response && response.status !== 'unavailable' && (
        <SearchResults
          state={response}
          onSelect={onOpenVerse}
          onRetry={() => {
            if (response.status === 'error') void search(response.input)
          }}
          onNextPage={searchPage}
        />
      )}
    </section>
  )
}
