import { render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import App from '../../src/app/app'
import { mockVocabularyPage } from '../test-utils/vocabulary-learning'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { quranEndpoint, server } from '../../src/test-server'

afterEach(() => window.history.replaceState({}, '', '/'))

test('shows Quran search at its direct address', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('heading', { name: 'Search Quran' }),
  ).toBeVisible()
})

test('shows an English result linked to its ayah', async () => {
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
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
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
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1&ayah=1%3A3`,
  )
})

test('marks the searched ayah number without selecting its words', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1&ayah=1%3A1`,
  )

  render(<App />)

  expect(
    await screen.findByRole('img', { name: 'Search result: 1:1' }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'بِسۡمِ', pressed: false }),
  ).toBeVisible()
  expect(screen.getByText('Search result: 1:1')).toBeVisible()
})

test('offers the requested ayah in the reader', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(
    await screen.findByRole('link', { name: 'Open 1:3 in the reader' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1&ayah=1%3A3`,
  )
})

test('puts the submitted query and language in the address', async () => {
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
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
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

test('offers Quran search from the reader controls', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(
    await screen.findByRole('button', { name: 'Show page controls' }),
  )

  expect(screen.getByRole('link', { name: 'Search Quran' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
})

test('shows an error for an invalid ayah reference', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    '1:99',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter a valid chapter and aayah',
  )
})

test('retries loading chapter data for a reference', async () => {
  server.use(
    http.get(
      `${quranEndpoint}/chapters`,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(
    await screen.findByRole('button', { name: 'Retry chapters' }),
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(
    await screen.findByRole('link', { name: 'Open 1:3 in the reader' }),
  ).toBeVisible()
})

test('offers a return to the reader from Quran search', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: 'Back to reader' }),
  ).toHaveAttribute('href', `${import.meta.env.BASE_URL}quran-vocabulary/`)
})

test('continues a restored search using its language and next page', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('language') !== 'english')
        return new HttpResponse(null, { status: 400 })
      const nextPage = params.get('page') === '2'
      return HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: nextPage ? 4 : 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: nextPage ? 'Second result' : 'First result',
            translationName: 'Translation',
          },
        ],
        nextPage: nextPage ? null : '2',
        coverage: 'complete',
      })
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=رحمة&language=english`,
  )
  const user = userEvent.setup()
  render(<App />)

  await screen.findByText('First result')
  await user.click(screen.getByRole('button', { name: 'Next results' }))

  expect(await screen.findByText('Second result')).toBeVisible()
  expect(new URLSearchParams(window.location.search).get('page')).toBe('2')
})

test('puts a submitted ayah reference in the address', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(new URLSearchParams(window.location.search).get('q')).toBe('1:3')
})

test('marks the searched ayah number after retrying a failed page', async () => {
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.get('*/qul/p1.json', () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1&ayah=1%3A1`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(await screen.findByRole('button', { name: 'Retry' }))

  expect(
    await screen.findByRole('img', { name: 'Search result: 1:1' }),
  ).toBeVisible()
})

test('shows chapter loading while checking a reference', async ({
  onTestFinished,
}) => {
  const response = Promise.withResolvers<Response>()
  onTestFinished(() =>
    response.resolve(new HttpResponse(null, { status: 503 })),
  )
  server.use(http.get(`${quranEndpoint}/chapters`, () => response.promise))
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    '1:3',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(screen.getByRole('status')).toHaveTextContent('Loading chapters')
})

test('rejects a search result whose ayah is outside the chapter', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, () =>
      HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 99,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: 'The Most Merciful',
            translationName: 'Translation',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    'mercy',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await user.click(
    await screen.findByRole('button', { name: /Al-Fatihah 1:99/ }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter a valid chapter and aayah',
  )
})

test('sets automatic direction for the search input', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  const input = await screen.findByRole('textbox', { name: 'Search the Quran' })
  await user.type(input, 'رحمة')

  expect(input).toHaveAttribute('dir', 'auto')
})

test('moves focus to search when retrying chapter data', async () => {
  server.use(
    http.get(
      `${quranEndpoint}/chapters`,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(
    await screen.findByRole('button', { name: 'Retry chapters' }),
  )

  expect(screen.getByRole('heading', { name: 'Search Quran' })).toHaveFocus()
})

test('shows an Arabic search result linked to its ayah', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('query') !== 'رحمة' || params.get('language') !== 'arabic')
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
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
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
