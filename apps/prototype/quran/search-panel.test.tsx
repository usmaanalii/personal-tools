import type { SearchResponse } from '@scratch-pages/api-contracts/quran-search'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { quranEndpoint, server } from '../src/test-server'
import { SearchPanel } from './search-panel'
import { alFatihah, chapters } from './quran-fixtures.test-data'

const ready = {
  status: 'ready',
  results: [],
  nextPage: null,
  coverage: 'limited',
} satisfies SearchResponse

const [opening] = chapters

function buildSearchPage(index: number, nextPage: string | null = null) {
  const ayah = alFatihah[index]

  if (!ayah) throw new Error('The search fixture ayah is missing.')

  return {
    ...ready,
    nextPage,
    results: [
      {
        chapter: opening.id,
        verse: ayah.number,
        chapterName: opening.name,
        arabic: ayah.arabic,
        translation: ayah.translation,
        translationName: 'Dr. Mustafa Khattab, The Clear Quran',
      },
    ],
  } satisfies SearchResponse
}

function mockSearch(
  resolve: (
    request: Request,
    params: URLSearchParams,
  ) => Response | Promise<Response>,
) {
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) =>
      resolve(request, new URL(request.url).searchParams),
    ),
  )
}

function renderSearchPanel() {
  render(<SearchPanel onOpenVerse={() => {}} />)

  const user = userEvent.setup()
  const input = screen.getByRole('textbox', { name: 'Search the Quran' })
  const submit = () =>
    user.click(screen.getByRole('button', { name: 'Search Quran' }))

  return { user, input, submit }
}

it('displays attributed English results', async () => {
  mockSearch((_request, params) =>
    params.get('query') === 'mercy' && params.get('language') === 'english'
      ? HttpResponse.json(buildSearchPage(2))
      : new HttpResponse(null, { status: 400 }),
  )
  const { user, input, submit } = renderSearchPanel()

  await user.type(input, 'mercy')
  await submit()

  const result = await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ })
  expect(result).toHaveTextContent('the Most Compassionate, Most Merciful,')
  expect(result).toHaveTextContent('Dr. Mustafa Khattab, The Clear Quran')
})

it('identifies limited search coverage', async () => {
  mockSearch(() => HttpResponse.json(ready))
  const { user, input, submit } = renderSearchPanel()

  await user.type(input, 'mercy')
  await submit()

  expect(
    await screen.findByText(
      'Search is limited to chapters available in the reader.',
    ),
  ).toBeVisible()
})

it('announces a pending search', async ({ onTestFinished }) => {
  const response = Promise.withResolvers<Response>()
  onTestFinished(() =>
    response.resolve(new HttpResponse(null, { status: 503 })),
  )
  mockSearch(() => response.promise)
  const { user, input, submit } = renderSearchPanel()

  await user.type(input, 'mercy')
  await submit()

  expect(screen.getByRole('status')).toHaveTextContent('Searching')
  await act(async () => response.resolve(HttpResponse.json(ready)))
})

it('asks for a query when the input is empty without making a request', async () => {
  const queries: string[] = []
  mockSearch((request) => {
    queries.push(request.url)

    return HttpResponse.json(ready)
  })
  const { submit } = renderSearchPanel()

  await submit()

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a reference or search term.',
  )
  expect(queries).toEqual([])
})

it('displays Arabic results for an Arabic query', async () => {
  mockSearch((_request, params) =>
    params.get('query') === 'الرحمن' && params.get('language') === 'arabic'
      ? HttpResponse.json(buildSearchPage(2))
      : new HttpResponse(null, { status: 400 }),
  )
  const { user, input, submit } = renderSearchPanel()

  await user.type(input, 'الرحمن')
  await submit()

  expect(await screen.findByText('الرَّحْمَٰنِ الرَّحِيمِ')).toBeVisible()
})

it('finds results when the query has surrounding spaces', async () => {
  mockSearch((_request, params) =>
    params.get('query') === 'mercy'
      ? HttpResponse.json(buildSearchPage(2))
      : new HttpResponse(null, { status: 400 }),
  )
  const { user, input, submit } = renderSearchPanel()

  await user.type(input, '  mercy  ')
  await submit()

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
})

it('displays results after retrying a failed search', async () => {
  let available = false
  mockSearch(() =>
    available
      ? HttpResponse.json(buildSearchPage(2))
      : new HttpResponse(null, { status: 502 }),
  )
  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  const retry = await screen.findByRole('button', { name: 'Retry search' })
  available = true

  await user.click(retry)

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
})

it('offers a retry when the response contains an invalid verse number', async () => {
  const page = buildSearchPage(2)
  mockSearch(() =>
    HttpResponse.json({ ...page, results: [{ ...page.results[0], verse: 0 }] }),
  )
  const { user, input, submit } = renderSearchPanel()

  await user.type(input, 'mercy')
  await submit()

  expect(
    await screen.findByRole('button', { name: 'Retry search' }),
  ).toBeVisible()
})

it('continues from an empty search page to results on the next page', async () => {
  mockSearch((_request, params) => {
    const page = params.get('page')
    if (page === null) return HttpResponse.json({ ...ready, nextPage: '2' })
    if (page === '2') return HttpResponse.json(buildSearchPage(2))
    return new HttpResponse(null, { status: 400 })
  })
  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  expect(
    await screen.findByText(
      'No matches on this page. Continue to the next page.',
    ),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Next results' }))
  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
})

it('replaces the current results after loading the next page', async () => {
  mockSearch((_request, params) => {
    const page = params.get('page')

    if (page === null) return HttpResponse.json(buildSearchPage(1, '2'))
    if (page === '2') return HttpResponse.json(buildSearchPage(2))

    return new HttpResponse(null, { status: 400 })
  })
  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  const first = await screen.findByRole('button', { name: /Al-Fātiḥah 1:2/ })

  await user.click(screen.getByRole('button', { name: 'Next results' }))

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
  expect(first).not.toBeInTheDocument()
})

it('displays the failed result page when a retry succeeds', async () => {
  let nextPageAvailable = false
  mockSearch((_request, params) => {
    const page = params.get('page')

    if (page === null) return HttpResponse.json(buildSearchPage(1, '2'))
    if (page === '2' && nextPageAvailable)
      return HttpResponse.json(buildSearchPage(2))

    return new HttpResponse(null, { status: 502 })
  })
  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  await user.click(await screen.findByRole('button', { name: 'Next results' }))
  const retry = await screen.findByRole('button', { name: 'Retry search' })
  nextPageAvailable = true

  await user.click(retry)

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
})

it('keeps the newer results when an earlier reply is released', async ({
  onTestFinished,
}) => {
  const earlierRequest = Promise.withResolvers<AbortSignal>()
  const earlierResponse = Promise.withResolvers<Response>()
  onTestFinished(() =>
    earlierResponse.resolve(new HttpResponse(null, { status: 503 })),
  )
  mockSearch((request, params) => {
    if (params.get('query') === 'mercy') {
      earlierRequest.resolve(request.signal)

      return earlierResponse.promise
    }

    return params.get('query') === 'praise'
      ? HttpResponse.json(buildSearchPage(1))
      : new HttpResponse(null, { status: 400 })
  })
  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  const signal = await earlierRequest.promise

  await user.clear(input)
  await user.type(input, 'praise')
  await submit()
  const current = await screen.findByRole('button', { name: /Al-Fātiḥah 1:2/ })
  await act(async () =>
    earlierResponse.resolve(HttpResponse.json(buildSearchPage(2))),
  )

  expect(signal.aborted).toBe(true)
  expect(current).toBeVisible()
  expect(
    screen.queryByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).not.toBeInTheDocument()
})

it('clears the loading state and cancels the request when the query changes', async ({
  onTestFinished,
}) => {
  const pendingRequest = Promise.withResolvers<AbortSignal>()
  const pendingResponse = Promise.withResolvers<Response>()
  onTestFinished(() =>
    pendingResponse.resolve(new HttpResponse(null, { status: 503 })),
  )
  mockSearch((request) => {
    pendingRequest.resolve(request.signal)

    return pendingResponse.promise
  })
  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  const signal = await pendingRequest.promise

  await user.clear(input)
  await user.type(input, 'praise')
  await act(async () =>
    pendingResponse.resolve(HttpResponse.json(buildSearchPage(2))),
  )

  expect(signal.aborted).toBe(true)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).not.toBeInTheDocument()
})
