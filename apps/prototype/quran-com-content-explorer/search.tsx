import { useState } from 'react'
import { SearchPageQuerySchema } from '@scratch-pages/api-contracts/quran-search'
import { type QueryClient, useInfiniteQuery } from '@tanstack/react-query'
import { Button } from '@scratch-pages/ui'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createReaderClient } from '../src/features/quran/reader-client'

export function QuranSearch({
  open,
  initialQuery,
  client,
}: {
  readonly open: (key: string, query: string) => void
  readonly initialQuery: string
  readonly client: QueryClient
}) {
  const [query, setQuery] = useState(initialQuery)
  const letters = query.replace(/[^\p{L}]/gu, '')
  const arabic = /^\p{Script=Arabic}+$/u.test(letters)
  const supported = arabic || /^[a-z]+$/iu.test(letters)
  const {
    data,
    isFetching,
    isError,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchNextPageError,
  } = useInfiniteQuery(
    {
      queryKey: ['explorer-search', query],
      enabled: supported,
      staleTime: Infinity,
      gcTime: Infinity,
      initialPageParam: '',
      queryFn: ({ signal, pageParam }) =>
        createReaderClient(getSupabaseConfig()).getSearchPage(
          {
            query,
            language: arabic ? 'arabic' : 'english',
            page: pageParam || null,
          },
          signal,
        ),
      getNextPageParam: (page) =>
        page.response.status === 'ready' ? page.response.nextCursor : null,
    },
    client,
  )
  const response = data?.pages.at(-1)?.response
  const items =
    data?.pages.flatMap((page) =>
      page.response.status === 'ready' ? page.response.items : [],
    ) ?? []

  return (
    <div className="grid gap-3 py-3">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          setQuery(
            String(new FormData(event.currentTarget).get('query')).trim(),
          )
        }}
      >
        <input
          type="search"
          defaultValue={initialQuery}
          name="query"
          aria-label="Search Quran"
          placeholder="Search Quran"
          dir="auto"
          className="ui-field min-w-0 flex-1"
          required
          maxLength={SearchPageQuerySchema.shape.query.maxLength ?? undefined}
          onChange={() => setQuery('')}
        />

        <Button type="submit">Search</Button>
      </form>

      {!query && (
        <span className="text-sm text-ui-muted">
          Arabic · Quick or English · Advanced
        </span>
      )}

      {query && !supported && (
        <p role="alert">Use Arabic or English, one language at a time.</p>
      )}

      {supported && (
        <span className="text-sm text-ui-muted">
          {arabic ? 'Arabic · Quick' : 'English · Advanced'}
        </span>
      )}

      {isFetching && <p role="status">Searching…</p>}

      {!isFetching && (isError || response?.status === 'unavailable') && (
        <div>
          <p role="alert">
            {isError ? 'Search failed.' : 'Search is unavailable.'}
          </p>

          <Button
            onClick={() => (isFetchNextPageError ? fetchNextPage() : refetch())}
          >
            Retry search
          </Button>
        </div>
      )}

      {response?.status === 'ready' && response.coverage === 'limited' && (
        <span>Limited coverage</span>
      )}

      {response?.status === 'ready' && !items.length && !hasNextPage && (
        <p role="status">No matches. Try another word.</p>
      )}

      {data && (
        <details>
          <summary className="min-h-11 cursor-pointer text-ui-primary">
            API response
          </summary>

          {data.pages.map((page) => (
            <div key={page.path}>
              <code className="break-all">GET /{page.path}</code>

              <pre className="whitespace-pre-wrap break-all text-xs">
                {JSON.stringify(page.response, null, 2)}
              </pre>
            </div>
          ))}
        </details>
      )}

      {items.map((item) => (
        <article
          key={`${item.chapter}:${item.verse}`}
          className="border-0 border-t border-solid border-ui-border py-3"
        >
          <div className="flex items-center justify-between gap-2">
            {item.chapterName}

            <Button
              variant="outline"
              onClick={() => open(`${item.chapter}:${item.verse}`, query)}
            >
              Open {item.chapter}:{item.verse}
            </Button>
          </div>

          <p lang="ar" dir="rtl" className="text-2xl leading-loose">
            {item.arabic}
          </p>

          <p>{item.translation}</p>

          <span className="text-sm text-ui-muted">{item.translationName}</span>
        </article>
      ))}

      {hasNextPage && !isError && (
        <Button disabled={isFetching} onClick={() => fetchNextPage()}>
          More results
        </Button>
      )}
    </div>
  )
}
