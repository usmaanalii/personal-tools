import { render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import App from '../../src/app/app'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { quranEndpoint, server } from '../../src/test-server'

afterEach(() => window.history.replaceState({}, '', '/'))

test('restores a search from the address', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (
        params.get('query') !== 'mercy' ||
        params.get('language') !== 'english'
      )
        return new HttpResponse(null, { status: 400 })
      return HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: 'The Most Merciful',
            translationName: 'Translation',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      })
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=mercy&language=english`,
  )

  render(<App />)

  expect(await screen.findByDisplayValue('mercy')).toBeVisible()
  expect(await screen.findByText('The Most Merciful')).toBeVisible()
})

test('restores the previous search when browser history changes', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      const query = new URL(request.url).searchParams.get('query')
      return HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: query,
            translationName: 'Translation',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      })
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=mercy&language=english`,
  )
  render(<App />)
  await screen.findByText('mercy')

  window.history.pushState({}, '', '?q=peace&language=english')
  window.dispatchEvent(new PopStateEvent('popstate'))

  expect(await screen.findByDisplayValue('peace')).toBeVisible()
  expect(await screen.findByText('peace')).toBeVisible()
})

test('restores an ayah reference from the address', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=1%3A3&language=english`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: 'Open 1:3 in the reader' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1&ayah=1%3A3`,
  )
})

test('removes an ayah destination when history returns to a text search', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, () =>
      HttpResponse.json({
        status: 'ready',
        results: [],
        nextPage: null,
        coverage: 'complete',
        matchingAyahs: 0,
      }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=1%3A3&language=english`,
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

test('restores the original search after a later search', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      const query = new URL(request.url).searchParams.get('query')
      return HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: query,
            translationName: 'Translation',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      })
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=mercy&language=english`,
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
