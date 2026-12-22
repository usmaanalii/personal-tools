import { useEffect, useId, useRef, useState, type Ref } from 'react'
import { Button, Input } from '@scratch-pages/ui'
import type {
  SearchRequest,
  SearchResponse,
} from '@scratch-pages/api-contracts/quran-search'
import {
  getSearchResults,
  InvalidQuranCursor,
} from '../src/features/quran/quran-api'
import { SearchResults } from './search-results'

type SearchPanelProps = {
  readonly headingRef?: Ref<HTMLHeadingElement>
  readonly onOpenVerse: (chapter: number, verse: number) => void
  readonly onSelectResult?: (chapter: number, verse: number) => void
  readonly referenceError?: string
  readonly onEdit?: () => void
  readonly getVerseHref?: (chapter: number, verse: number) => string | undefined
  readonly initialSearch?: SearchRequest
  readonly onSearch?: (input: SearchRequest) => void
  readonly queryDirection?: 'auto'
  readonly queryRef?: Ref<HTMLInputElement>
}

export function SearchPanel({
  headingRef,
  onOpenVerse,
  onSelectResult,
  referenceError,
  onEdit,
  getVerseHref,
  initialSearch,
  onSearch,
  queryDirection,
  queryRef,
}: SearchPanelProps) {
  const [query, setQuery] = useState(initialSearch?.query ?? '')
  const [inputError, setInputError] = useState('')
  const errorId = useId()
  const inputId = useId()
  const [response, setResponse] = useState<
    | SearchResponse
    | { status: 'loading' }
    | { status: 'error'; input: SearchRequest; restart: boolean }
    | null
  >(null)
  const request = useRef<AbortController | null>(null)
  const lastSearch = useRef<SearchRequest | null>(initialSearch ?? null)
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
    } catch (cause) {
      if (!controller.signal.aborted)
        setResponse({
          status: 'error',
          input,
          restart: cause instanceof InvalidQuranCursor,
        })
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: initial search runs when the panel mounts
  useEffect(() => {
    if (!initialSearch) return
    const reference = /^(\d+):(\d+)$/.exec(initialSearch.query)
    if (reference) {
      onOpenVerse(Number(reference[1]), Number(reference[2]))
      return
    }
    if (initialSearch.query.includes(':')) {
      onOpenVerse(0, 0)
      return
    }
    void search(initialSearch)
  }, [])

  function searchPage(page: string | null) {
    const text = query.trim()
    const detectedLanguage = /\p{Script=Arabic}/u.test(text)
      ? 'arabic'
      : 'english'
    const language =
      page && lastSearch.current?.query === text
        ? lastSearch.current.language
        : detectedLanguage

    const input: SearchRequest = { query: text, language, page }
    lastSearch.current = input
    onSearch?.(input)
    void search(input)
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
            onSearch?.({ query: text, language: 'english', page: null })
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
            ref={queryRef}
            dir={queryDirection}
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
          onSelect={onSelectResult ?? onOpenVerse}
          getVerseHref={getVerseHref}
          onRetry={() => {
            if (response.status !== 'error') return
            if (response.restart) {
              searchPage(null)
              return
            }

            void search(response.input)
          }}
          onNextPage={searchPage}
        />
      )}
    </section>
  )
}
