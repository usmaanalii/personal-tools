import { useEffect, useState, type ComponentProps } from 'react'
import type { SearchRequest } from '@scratch-pages/api-contracts/quran-search'
import { SearchResults } from '@prototype/src/features/quran/search/search-results'
import type { getSearchResults } from '@prototype/src/features/quran/quran-api'

type Results = ComponentProps<typeof SearchResults>

export function WordResults({
  query,
  onSelect,
  getResults,
}: {
  readonly getResults: typeof getSearchResults
  readonly query: string
  readonly onSelect: Results['onSelect']
}) {
  const [request, setRequest] = useState<SearchRequest>({
    query,
    language: /\p{Script=Arabic}/u.test(query) ? 'arabic' : 'english',
    page: null,
  })
  const [state, setState] = useState<Results['state']>({ status: 'loading' })

  function search(page: string | null) {
    setState({ status: 'loading' })
    setRequest({ ...request, page })
  }

  useEffect(() => {
    const controller = new AbortController()

    getResults(request, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return

        setState(result.status === 'ready' ? result : { status: 'error' })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      })

    return () => controller.abort()
  }, [request, getResults])

  return (
    <SearchResults
      state={state}
      onSelect={onSelect}
      onNextPage={search}
      onRetry={() => search(request.page)}
    />
  )
}
