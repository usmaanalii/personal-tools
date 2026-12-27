import { render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import App from '../../src/app/app'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server, searchEndpoint } from '../../src/test-server'

afterEach(() => window.history.replaceState({}, '', '/'))

test.each([
  { label: 'the first page', cursor: null },
  { label: 'a later page', cursor: 'saved-v3-cursor' },
])(
  'restores the query and results from a link to $label',
  async ({ cursor }) => {
    server.use(
      http.get(searchEndpoint, ({ request }) => {
        const params = new URL(request.url).searchParams
        if (
          params.get('query') !== 'mercy' ||
          params.get('language') !== 'english' ||
          params.get('cursor') !== cursor
        )
          return new HttpResponse(null, { status: 400 })
        return HttpResponse.json({
          status: 'ready',
          items: [
            {
              chapter: 1,
              verse: 3,
              chapterName: 'Al-Fatihah',
              arabic: 'الرَّحْمَٰنِ',
              translation: 'The Most Merciful',
              translationName: 'Translation',
            },
          ],
          nextCursor: null,
          coverage: 'complete',
        })
      }),
    )
    window.history.replaceState(
      {},
      '',
      `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=mercy&language=english${cursor ? `&page=${cursor}` : ''}`,
    )

    render(<App />)

    expect(await screen.findByDisplayValue('mercy')).toBeVisible()
    expect(await screen.findByText('The Most Merciful')).toBeVisible()
  },
)

test('updates the query and results when history points to another search', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const query = new URL(request.url).searchParams.get('query')
      return HttpResponse.json({
        status: 'ready',
        items: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: query,
            translationName: 'Translation',
          },
        ],
        nextCursor: null,
        coverage: 'complete',
      })
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=mercy&language=english`,
  )
  render(<App />)
  await screen.findByText('mercy')

  window.history.pushState({}, '', '?q=peace&language=english')
  window.dispatchEvent(new PopStateEvent('popstate'))

  expect(await screen.findByDisplayValue('peace')).toBeVisible()
  expect(await screen.findByText('peace')).toBeVisible()
})

test('restores the aayah reference from the search URL', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=1%3A3&language=english`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: 'Open 1:3 in the reader' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1&ayah=1%3A3`,
  )
})

test('clears the aayah link when browser history returns to a text search', async () => {
  server.use(
    http.get(searchEndpoint, () =>
      HttpResponse.json({
        status: 'ready',
        items: [],
        nextCursor: null,
        coverage: 'complete',
        matchingAyahs: 0,
      }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=1%3A3&language=english`,
  )
  render(<App />)
  await screen.findByRole('link', { name: 'Open 1:3 in the reader' })

  window.history.pushState({}, '', '?q=mercy&language=english')
  window.dispatchEvent(new PopStateEvent('popstate'))

  await screen.findByText('No matching ayat.')
  expect(
    screen.queryByRole('link', { name: 'Open 1:3 in the reader' }),
  ).not.toBeInTheDocument()
})

test('restores the original query and its result after a second search', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const query = new URL(request.url).searchParams.get('query')
      return HttpResponse.json({
        status: 'ready',
        items: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: query,
            translationName: 'Translation',
          },
        ],
        nextCursor: null,
        coverage: 'complete',
      })
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=mercy&language=english`,
  )
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText('mercy')
  const input = screen.getByRole('textbox', { name: 'Search the Quran' })
  await user.clear(input)
  await user.type(input, 'peace')
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await screen.findByText('peace')

  window.history.replaceState({}, '', '?q=mercy&language=english')
  window.dispatchEvent(new PopStateEvent('popstate'))

  expect(await screen.findByDisplayValue('mercy')).toBeVisible()
  expect(await screen.findByText('mercy')).toBeVisible()
})
