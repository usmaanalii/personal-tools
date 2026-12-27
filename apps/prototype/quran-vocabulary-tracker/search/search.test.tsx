import { render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import App from '../../src/app/app'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server, searchEndpoint } from '../../src/test-server'

afterEach(() => window.history.replaceState({}, '', '/'))

test('shows Search Quran when opened directly', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('heading', { name: 'Search Quran' }),
  ).toBeVisible()
})

test('links an English search result to its aayah', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (
        params.get('query') !== 'mercy' ||
        params.get('language') !== 'english'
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    'mercy',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(await screen.findByText('The Most Merciful')).toBeVisible()
  expect(screen.getByRole('link', { name: /Al-Fatihah 1:3/ })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1&ayah=1%3A3`,
  )
})

test('saves the search terms and language in the URL', async () => {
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    'mercy',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(new URLSearchParams(window.location.search).get('q')).toBe('mercy')
  expect(new URLSearchParams(window.location.search).get('language')).toBe(
    'english',
  )
})

test('clears a shared search and returns focus to the query when Reset is used', async () => {
  const user = userEvent.setup()
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=1%3A3&language=english`,
  )
  render(<App />)
  const query = await screen.findByRole('textbox', { name: 'Search the Quran' })
  await screen.findByRole('link', { name: 'Open 1:3 in the reader' })

  await user.click(screen.getByRole('button', { name: 'Reset search' }))

  expect(query).toHaveValue('')
  expect(query).toHaveFocus()
  expect(
    screen.queryByRole('link', { name: 'Open 1:3 in the reader' }),
  ).not.toBeInTheDocument()
  expect(window.location.search).toBe('')
})

test('offers a return to the reader from Quran search', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: 'Back to reader' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/`,
  )
})

test('shows the next results and updates the page number for a restored search', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('language') !== 'english')
        return new HttpResponse(null, { status: 400 })
      const nextPage = params.get('cursor') === '2'
      return HttpResponse.json({
        status: 'ready',
        items: [
          {
            chapter: 1,
            verse: nextPage ? 4 : 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: nextPage ? 'Second result' : 'First result',
            translationName: 'Translation',
          },
        ],
        nextCursor: nextPage ? null : '2',
        coverage: 'complete',
      })
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=رحمة&language=english`,
  )
  const user = userEvent.setup()
  render(<App />)

  await screen.findByText('First result')
  await user.click(screen.getByRole('button', { name: 'Next results' }))

  expect(await screen.findByText('Second result')).toBeVisible()
  expect(new URLSearchParams(window.location.search).get('page')).toBe('2')
})

test('sets the search field’s text direction to automatic for Arabic input', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  const input = await screen.findByRole('textbox', { name: 'Search the Quran' })
  await user.type(input, 'رحمة')

  expect(input).toHaveAttribute('dir', 'auto')
})

test('shows Arabic text in the result link and sets language=arabic in the URL', async () => {
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('query') !== 'رحمة' || params.get('language') !== 'arabic')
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    'رحمة',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(
    await screen.findByRole('link', { name: /Al-Fatihah 1:3/ }),
  ).toHaveTextContent('الرَّحْمَٰنِ')
  expect(new URLSearchParams(window.location.search).get('language')).toBe(
    'arabic',
  )
})

test('focuses the complete results after retrying a partial search', async () => {
  const user = userEvent.setup()
  const result = {
    chapter: 1,
    verse: 3,
    chapterName: 'Al-Fatihah',
    arabic: 'الرَّحْمَٰنِ',
    translation: 'The Most Merciful',
    translationName: 'Translation',
  }
  server.use(
    http.get(searchEndpoint, () =>
      HttpResponse.json({
        status: 'ready',
        items: [result],
        nextCursor: null,
        coverage: 'limited',
      }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  render(<App />)
  const query = await screen.findByRole('textbox', { name: 'Search the Quran' })
  await user.type(query, 'mercy')
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(await screen.findByText('The Most Merciful')).toBeVisible()
  server.use(
    http.get(searchEndpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('query') !== 'mercy')
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json({
        status: 'ready',
        items: [result],
        nextCursor: null,
        coverage: 'complete',
        matchingAyahs: 1,
      })
    }),
  )

  await user.click(
    screen.getByRole('button', { name: 'Retry search for complete results' }),
  )

  expect(await screen.findByText('1 matching aayah')).toBeVisible()
  expect(query).toHaveValue('mercy')
  expect(screen.getByRole('region', { name: 'Search results' })).toHaveFocus()
})
