import type { SearchPageResponse } from '@scratch-pages/api-contracts/quran-search'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server, searchEndpoint } from '@prototype/src/test-server'
import { SearchPanel } from './search-panel'
import {
  alFatihah,
  chapters,
} from '@prototype/src/features/quran/quran-fixtures.test-data'

const ready = {
  status: 'ready',
  items: [],
  nextCursor: null,
  coverage: 'limited',
} satisfies SearchPageResponse

const [opening] = chapters

function buildSearchPage(index: number, nextCursor: string | null = null) {
  const ayah = alFatihah[index]

  if (!ayah) throw new Error('The search fixture ayah is missing.')

  return {
    ...ready,
    nextCursor,
    items: [
      {
        chapter: opening.id,
        verse: ayah.number,
        chapterName: opening.name,
        arabic: ayah.arabic,
        translation: ayah.translation,
        translationName: 'Dr. Mustafa Khattab, The Clear Quran',
      },
    ],
  } satisfies SearchPageResponse
}

function mockSearch(
  resolve: (
    request: Request,
    params: URLSearchParams,
  ) => Response | Promise<Response>,
) {
  server.use(
    http.get(searchEndpoint, ({ request }) =>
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

it('shows the English translation and its source in the search result', async () => {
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

it('shows angle brackets in a translation as literal text', async () => {
  const translation = 'Merciful <example>'
  const page = buildSearchPage(2)
  mockSearch((_request, params) =>
    params.get('query') === 'mercy'
      ? HttpResponse.json({
          ...page,
          coverage: 'complete',
          items: page.items.map((item) => ({ ...item, translation })),
        })
      : new HttpResponse(null, { status: 400 }),
  )

  const { user, input, submit } = renderSearchPanel()

  await user.type(input, 'mercy')
  await submit()

  expect(await screen.findByText(translation)).toBeVisible()
})

it('explains that search covers only the available chapters', async () => {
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

it('shows a searching status while results load', async ({
  onTestFinished,
}) => {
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

it('asks for a search term when the query is empty', async () => {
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

it('describes an overlong query and shows results after trimming it to 100 characters', async () => {
  const term = 'a'.repeat(100)
  mockSearch((_request, params) =>
    params.get('query') === term
      ? HttpResponse.json(buildSearchPage(2))
      : new HttpResponse(null, { status: 400 }),
  )

  const { user, input, submit } = renderSearchPanel()
  await user.click(input)
  await user.paste(`${term}a`)

  await submit()

  expect(input).toHaveAccessibleDescription('Enter 100 characters or fewer.')

  await user.clear(input)
  await user.paste(` ${term} `)
  await submit()

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
  expect(input).toHaveAccessibleDescription(
    'Enter a chapter and verse, such as 1:3.',
  )
})

it('shows Arabic results for an Arabic query', async () => {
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

it('shows the matching verse when the search term has surrounding spaces', async () => {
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

it('focuses the results after retrying a failed search', async () => {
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

  expect(screen.getByRole('region', { name: 'Search results' })).toHaveFocus()
  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
})

it('offers a retry when the response contains an invalid verse number', async () => {
  const page = buildSearchPage(2)
  mockSearch(() =>
    HttpResponse.json({ ...page, items: [{ ...page.items[0], verse: 0 }] }),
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
    const page = params.get('cursor')
    if (page === null) return HttpResponse.json({ ...ready, nextCursor: '2' })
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
    const page = params.get('cursor')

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

it('offers a fresh first page when Next results points back to an earlier page', async () => {
  mockSearch((_request, params) => {
    const cursor = params.get('cursor')

    if (cursor === null) return HttpResponse.json(buildSearchPage(1, 'second'))
    if (cursor === 'second')
      return HttpResponse.json(buildSearchPage(2, 'third'))
    if (cursor === 'third')
      return HttpResponse.json(buildSearchPage(3, 'second'))

    return new HttpResponse(null, { status: 400 })
  })

  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  await user.click(await screen.findByRole('button', { name: 'Next results' }))
  await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ })

  await user.click(screen.getByRole('button', { name: 'Next results' }))

  const retry = await screen.findByRole('button', { name: 'Retry search' })
  expect(
    screen.queryByRole('button', { name: 'Next results' }),
  ).not.toBeInTheDocument()

  await user.click(retry)

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:2/ }),
  ).toBeVisible()
  expect(input).toHaveValue('mercy')
  expect(screen.getByRole('button', { name: 'Next results' })).toBeEnabled()
})

it('shows the requested results after a successful retry', async () => {
  let nextCursorAvailable = false
  mockSearch((_request, params) => {
    const page = params.get('cursor')

    if (page === null) return HttpResponse.json(buildSearchPage(1, '2'))
    if (page === '2' && nextCursorAvailable)
      return HttpResponse.json(buildSearchPage(2))

    return new HttpResponse(null, { status: 502 })
  })
  const { user, input, submit } = renderSearchPanel()
  await user.type(input, 'mercy')
  await submit()
  await user.click(await screen.findByRole('button', { name: 'Next results' }))
  const retry = await screen.findByRole('button', { name: 'Retry search' })
  nextCursorAvailable = true

  await user.click(retry)

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ }),
  ).toBeVisible()
})

it('keeps the latest results when an earlier search finishes late', async ({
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

it('restarts at the first results page when a stale continuation is retried', async () => {
  mockSearch((_request, params) =>
    params.has('cursor')
      ? HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Bad Request',
            status: 400,
            code: 'INVALID_CURSOR',
            detail: 'Restart the search to see current results.',
          },
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        )
      : HttpResponse.json(buildSearchPage(1)),
  )
  render(
    <SearchPanel
      onOpenVerse={() => {}}
      initialSearch={{ query: 'mercy', language: 'english', page: 'expired' }}
    />,
  )
  const user = userEvent.setup()

  await user.click(await screen.findByRole('button', { name: 'Retry search' }))

  expect(
    await screen.findByRole('button', { name: /Al-Fātiḥah 1:2/ }),
  ).toBeVisible()
})
