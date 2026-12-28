import { act, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { searchEndpoint, server } from '../src/test-server'
import {
  alFatihah,
  chapters,
} from '../src/features/quran/quran-fixtures.test-data'
import { openExplorer } from './explorer.test-data'

it('returns to Explore when selecting a printed word during search', async () => {
  const { user } = await openSearch()

  await user.click(screen.getByRole('button', { name: 'بِسۡمِ' }))

  expect(screen.getByText('1:1:1')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Word by word' })).toBeVisible()
})

it('retries only the failed continuation while keeping the first match', async () => {
  const page = {
    status: 'ready',
    coverage: 'complete',
    nextCursor: 'more',
    items: [
      {
        chapter: 1,
        verse: 1,
        chapterName: chapters[0].name,
        arabic: 'الرَّحِيمِ',
        translation: 'Most Merciful',
        translationName: 'The Clear Quran',
      },
    ],
  }

  server.use(
    http.get(searchEndpoint, () => HttpResponse.json(page), { once: true }),
    http.get(searchEndpoint, () => HttpResponse.error(), { once: true }),
    http.get(searchEndpoint, ({ request }) =>
      new URL(request.url).searchParams.get('cursor') === 'more'
        ? HttpResponse.json({
            ...page,
            nextCursor: null,
            items: [{ ...page.items[0], verse: 3 }],
          })
        : HttpResponse.error(),
    ),
  )

  const { user, field } = await openSearch()
  await user.type(field, 'merciful{Enter}')
  await user.click(await screen.findByRole('button', { name: 'More results' }))
  await user.click(await screen.findByRole('button', { name: 'Retry search' }))

  expect(await screen.findByRole('button', { name: 'Open 1:3' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Open 1:1' })).toBeVisible()
})

it('restores the first search after following a second result and going Back twice', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const first = new URL(request.url).searchParams.get('query') === 'praise'

      return HttpResponse.json({
        status: 'ready',
        coverage: 'complete',
        nextCursor: null,
        items: [
          {
            chapter: 1,
            verse: first ? 2 : 3,
            chapterName: chapters[0].name,
            arabic: first ? 'الْحَمْدُ' : 'الرَّحِيمِ',
            translation: first ? 'All praise' : 'Most Merciful',
            translationName: 'The Clear Quran',
          },
        ],
      })
    }),
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/details',
      () => HttpResponse.error(),
    ),
  )

  const { user, field } = await openSearch()
  await user.type(field, 'praise{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Open 1:2' }))
  await screen.findByText('Aayah 1:2')
  await user.click(screen.getByRole('tab', { name: 'Search' }))
  await user.clear(field)
  await user.type(field, 'merciful{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Open 1:3' }))
  await screen.findByText('Aayah 1:3')
  window.history.back()
  await screen.findByText('Aayah 1:2')
  window.history.back()

  expect(await screen.findByText('All praise')).toBeVisible()
  expect(screen.getByRole('searchbox')).toHaveValue('praise')
})

it('keeps earlier matches and exposes the next Reader request when loading more', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const next = new URL(request.url).searchParams.get('cursor') === 'more'

      return HttpResponse.json({
        status: 'ready',
        items: [
          {
            chapter: 1,
            verse: next ? 3 : 1,
            chapterName: chapters[0].name,
            arabic: 'الرَّحِيمِ',
            translation: 'Most Merciful',
            translationName: 'The Clear Quran',
          },
        ],
        nextCursor: next ? null : 'more',
        coverage: 'limited',
      })
    }),
  )

  const { user, field } = await openSearch()
  await user.type(field, 'merciful{Enter}')
  await user.click(await screen.findByRole('button', { name: 'More results' }))

  expect(await screen.findByRole('button', { name: 'Open 1:3' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Open 1:1' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'More results' })).toBeNull()

  await user.click(screen.getByText('API response'))

  expect(
    screen.getByText(
      'GET /v3/search?query=merciful&language=english&cursor=more',
    ),
  ).toBeVisible()
})

it('clears an earlier response on edit and limits input to the Reader query length', async () => {
  server.use(
    http.get(searchEndpoint, () =>
      HttpResponse.json({
        status: 'ready',
        items: [],
        nextCursor: null,
        coverage: 'complete',
      }),
    ),
  )

  const { user, field } = await openSearch()
  await user.type(field, 'mercy{Enter}')
  await screen.findByText('No matches. Try another word.')
  await user.clear(field)

  expect(screen.queryByText('API response')).toBeNull()
  expect(field).toHaveAttribute('maxlength', '100')
})

it('offers retry for unavailable and failed searches while the local API catalogue remains usable', async () => {
  server.use(
    http.get(
      searchEndpoint,
      () => HttpResponse.json({ status: 'unavailable' }),
      { once: true },
    ),
    http.get(searchEndpoint, () => HttpResponse.error(), { once: true }),
    http.get(searchEndpoint, () =>
      HttpResponse.json({
        status: 'ready',
        items: [],
        nextCursor: null,
        coverage: 'complete',
      }),
    ),
  )

  const { user, field } = await openSearch()
  await user.type(field, 'light{Enter}')

  expect(await screen.findByText('Search is unavailable.')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry search' }))

  expect(await screen.findByText('Search failed.')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry search' }))

  expect(await screen.findByText('No matches. Try another word.')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'API' }))

  expect(screen.getByText(/262 operations/)).toBeVisible()
})

it('keeps the newer no-match result when a slower search finishes', async () => {
  const earlier = Promise.withResolvers<Response>()
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('query') === 'light')
        return earlier.promise

      return HttpResponse.json({
        status: 'ready',
        items: [],
        nextCursor: null,
        coverage: 'complete',
      })
    }),
  )

  const { user, field } = await openSearch()
  await user.type(field, 'light{Enter}')
  await screen.findByText('Searching…')
  await user.clear(field)
  await user.type(field, 'xxxxx{Enter}')
  await screen.findByText('No matches. Try another word.')
  await act(async () => {
    earlier.resolve(HttpResponse.json({ status: 'unavailable' }))
    await earlier.promise
  })

  expect(screen.getByText('No matches. Try another word.')).toBeVisible()
  expect(screen.queryByText('Searching…')).toBeNull()
})

it('rejects unsupported or mixed scripts before sending a search', async () => {
  const search = vi.fn(() => HttpResponse.error())
  server.use(http.get(searchEndpoint, search))

  const { user, field } = await openSearch()
  await user.type(field, 'كتاب book{Enter}')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Use Arabic or English, one language at a time.',
  )

  await user.clear(field)
  await user.type(field, '世界{Enter}')

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Use Arabic or English, one language at a time.',
  )
  expect(search).not.toHaveBeenCalled()
})

it('opens a matching aayah and restores the selected word, query and result on Back', async () => {
  server.use(
    http.get(
      searchEndpoint,
      () =>
        HttpResponse.json({
          status: 'ready',
          items: [
            {
              chapter: 1,
              verse: 2,
              chapterName: chapters[0].name,
              arabic: 'الْحَمْدُ',
              translation: 'All praise',
              translationName: 'The Clear Quran',
            },
          ],
          nextCursor: null,
          coverage: 'complete',
        }),
      { once: true },
    ),
    http.get(searchEndpoint, () => HttpResponse.error()),
    http.get(
      '*/functions/v1/quran-reader/v3/quran-com-content-explorer/details',
      () => HttpResponse.error(),
    ),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('tab', { name: 'Search' }))
  await user.type(screen.getByRole('searchbox'), 'praise{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Open 1:2' }))

  expect(await screen.findByText('Aayah 1:2')).toBeVisible()
  expect(screen.getByRole('tab', { name: 'Explore' })).toHaveAttribute(
    'aria-selected',
    'true',
  )

  window.history.back()

  expect(await screen.findByText('1:1:1')).toBeVisible()
  expect(screen.getByRole('searchbox')).toHaveValue('praise')
  expect(screen.getByText('All praise')).toBeVisible()
})

it('shows Arabic quick search with a no-match suggestion in place of the word tools', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams

      return params.get('language') === 'arabic' &&
        params.get('query') === 'كتاب'
        ? HttpResponse.json({
            status: 'ready',
            items: [],
            nextCursor: null,
            coverage: 'complete',
          })
        : HttpResponse.error()
    }),
  )

  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('tab', { name: 'Search' }))
  await user.type(screen.getByRole('searchbox'), 'كتاب{Enter}')

  expect(await screen.findByText('No matches. Try another word.')).toBeVisible()
  expect(screen.getByText(/Arabic · Quick/)).toBeVisible()
  expect(screen.queryByRole('combobox', { name: 'Study source' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Word by word' })).toBeNull()
})

async function openSearch() {
  const user = openExplorer()
  await act(() => vi.dynamicImportSettled())
  await user.click(await screen.findByRole('tab', { name: 'Search' }))

  return {
    user,
    field: screen.getByRole('searchbox', { name: 'Search Quran' }),
  }
}

it('shows an English advanced match, attribution and the Reader response for the query', async () => {
  const match = alFatihah[1]

  if (!match) throw new Error('Missing opening chapter')

  const response = {
    status: 'ready',
    coverage: 'limited',
    nextCursor: null,
    items: [
      {
        chapter: 1,
        verse: match.number,
        chapterName: chapters[0].name,
        arabic: match.arabic,
        translation: match.translation,
        translationName: 'The Clear Quran',
      },
    ],
  }

  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams

      return params.get('language') === 'english' &&
        params.get('query') === 'praise'
        ? HttpResponse.json(response)
        : HttpResponse.error()
    }),
  )

  const { user, field } = await openSearch()
  await user.type(field, 'praise{Enter}')

  expect(await screen.findByText(match.translation)).toBeVisible()
  expect(screen.getByText(match.arabic)).toBeVisible()
  expect(screen.getByText('The Clear Quran')).toBeVisible()
  expect(screen.getByText(/English · Advanced/)).toBeVisible()
  expect(screen.getByText(/Limited coverage/)).toBeVisible()

  await user.click(screen.getByText('API response'))

  expect(
    screen.getByText('GET /v3/search?query=praise&language=english'),
  ).toBeVisible()

  const json = screen.getByText(/"nextCursor"/)

  expect(json).toBeVisible()
  expect(JSON.parse(json.textContent ?? '')).toEqual(response)
})
