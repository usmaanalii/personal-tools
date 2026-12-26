import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type Ref,
} from 'react'
import { IconButton, Input } from '@scratch-pages/ui'
import {
  SearchPageQuerySchema,
  type SearchRequest,
  type SearchResponse,
} from '@scratch-pages/api-contracts/quran-search'
import { getSearchResults, InvalidQuranCursor } from '../quran-api'
import { SearchResults } from './search-results'

type SearchPanelProps = {
  readonly headingRef?: Ref<HTMLHeadingElement>
  readonly onOpenVerse: (chapter: number, verse: number) => void
  readonly onSelectResult?: (
    chapter: number,
    verse: number,
    trigger: HTMLButtonElement,
  ) => void
  readonly referenceError?: string | undefined
  readonly ErrorMessage?: ComponentType<{
    readonly id: string
    readonly children: string
  }>
  readonly onEdit?: () => void
  readonly onReset?: () => void
  readonly getVerseHref?: (chapter: number, verse: number) => string | undefined
  readonly initialSearch?: SearchRequest | undefined
  readonly onSearch?: (input: SearchRequest) => void
  readonly queryDirection?: 'auto'
  readonly getResultPage?: (chapter: number, verse: number) => number
  readonly queryRef?: Ref<HTMLInputElement>
}

export function SearchPanel({
  headingRef,
  onOpenVerse,
  onSelectResult,
  referenceError,
  ErrorMessage,
  onEdit,
  onReset,
  getVerseHref,
  initialSearch,
  onSearch,
  queryDirection,
  queryRef,
  getResultPage,
}: SearchPanelProps) {
  const [query, setQuery] = useState(initialSearch?.query ?? '')
  const [inputError, setInputError] = useState('')
  const errorId = useId()
  const hintId = useId()
  const inputId = useId()
  const [response, setResponse] = useState<
    | SearchResponse
    | { status: 'loading' }
    | { status: 'error'; input: SearchRequest; restart: boolean }
    | null
  >(null)
  const request = useRef<AbortController | null>(null)
  const lastSearch = useRef<SearchRequest | null>(initialSearch ?? null)
  const cursors = useRef<readonly string[]>(
    initialSearch?.page ? [initialSearch.page] : [],
  )
  const error = referenceError || inputError

  useEffect(() => () => request.current?.abort(), [])

  async function search(input: SearchRequest) {
    request.current?.abort()

    const controller = new AbortController()
    request.current = controller
    setResponse({ status: 'loading' })

    try {
      const result = await getSearchResults(input, controller.signal)

      if (controller.signal.aborted) return

      if (
        result.status === 'ready' &&
        result.nextPage &&
        cursors.current.includes(result.nextPage)
      )
        throw new InvalidQuranCursor('Repeated search cursor')

      setResponse(result)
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
    cursors.current = page ? [...cursors.current, page] : []
    lastSearch.current = input
    onSearch?.(input)
    void search(input)
  }

  function editQuery(value: string) {
    request.current?.abort()
    setQuery(value)
    setInputError('')
    onEdit?.()
    setResponse(null)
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

          const term = SearchPageQuerySchema.shape.query

          if (!term.safeParse(text).success) {
            setInputError(`Enter ${term.maxLength} characters or fewer.`)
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
            name="query"
            ref={queryRef}
            dir={queryDirection}
            className={
              getResultPage ? 'mt-2 !rounded-full !bg-[#eef2eb]' : 'mt-2'
            }
            value={query}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : hintId}
            onChange={(event) => editQuery(event.target.value)}
          />
        </label>

        <p id={hintId} className="text-sm text-ui-muted">
          {getResultPage
            ? 'Search Arabic, English or a reference like 1:3.'
            : 'Enter a chapter and verse, such as 1:3.'}
        </p>

        <div className="flex flex-wrap gap-2">
          <IconButton icon="search" label="Search Quran" type="submit" />

          {onReset && (query || error) && (
            <IconButton
              icon="reset"
              label="Reset search"
              onClick={(event) => {
                const input =
                  event.currentTarget.form?.elements.namedItem('query')
                lastSearch.current = null
                editQuery('')
                onReset()
                if (input instanceof HTMLInputElement) input.focus()
              }}
            />
          )}
        </div>
      </form>

      {error &&
        (ErrorMessage ? (
          <ErrorMessage id={errorId}>{error}</ErrorMessage>
        ) : (
          <p id={errorId} role="alert" className="text-ui-error">
            {error}
          </p>
        ))}

      {response?.status === 'unavailable' && (
        <p role="status" className="text-ui-muted">
          Quran text search is not available yet.
        </p>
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
          getResultPage={getResultPage}
          onRetryPartial={
            getResultPage
              ? () => {
                  const previous = lastSearch.current
                  if (previous) void search(previous)
                }
              : undefined
          }
        />
      )}
    </section>
  )
}
