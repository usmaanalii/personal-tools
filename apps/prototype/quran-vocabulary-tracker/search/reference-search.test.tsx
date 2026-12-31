import { serveStudyEditions } from '../../quran-questions-recall/test-utils/study-editions'
import { onTestFinished, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import App from '../../src/app/app'
import {
  mockVocabularyPage,
  readerAuth,
} from '../test-utils/vocabulary-learning'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import {
  server,
  chapterCatalogueEndpoint,
  searchEndpoint,
} from '../../src/test-server'

afterEach(() => window.history.replaceState({}, '', '/'))

test('marks the matching aayah number and leaves the first word unselected', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1&ayah=1%3A1`,
  )

  render(<App />)

  expect(
    await screen.findByRole('button', { name: 'Aayah 1:1', pressed: true }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'بِسۡمِ', pressed: false }),
  ).toBeVisible()
  expect(screen.getByText('Search result: 1:1')).toBeVisible()
})

test('links to the requested aayah and saves its reference in the search URL', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1&ayah=1%3A3`,
  )
  expect(new URLSearchParams(window.location.search).get('q')).toBe('1:3')
})

test('shows the valid aayah range and keeps the invalid reference', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    '1:99',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Surah 1 has aayahs 1–7.',
  )
  expect(screen.getByRole('textbox', { name: 'Search the Quran' })).toHaveValue(
    '1:99',
  )
})

test('shows the link to the requested aayah after retrying the chapter list', async () => {
  server.use(
    http.get(
      chapterCatalogueEndpoint,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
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

test('marks the matching aayah number after the page loads on retry', async () => {
  mockVocabularyPage({ meanings: {} })
  server.use(
    http.get(
      '*/qul-1405h/p1.json',
      () => new HttpResponse(null, { status: 503 }),
      {
        once: true,
      },
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1&ayah=1%3A1`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(await screen.findByRole('button', { name: 'Retry' }))

  expect(
    await screen.findByRole('button', { name: 'Aayah 1:1', pressed: true }),
  ).toBeVisible()
})

test('shows chapter loading while checking a reference', async ({
  onTestFinished,
}) => {
  const response = Promise.withResolvers<Response>()
  onTestFinished(() =>
    response.resolve(new HttpResponse(null, { status: 503 })),
  )
  server.use(http.get(chapterCatalogueEndpoint, () => response.promise))
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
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

test('shows the valid aayah range when a result falls outside the Surah', async () => {
  server.use(
    http.get(searchEndpoint, () =>
      HttpResponse.json({
        status: 'ready',
        items: [
          {
            chapter: 1,
            verse: 99,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ',
            translation: 'The Most Merciful',
            translationName: 'Translation',
          },
        ],
        nextCursor: null,
        coverage: 'complete',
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
  await user.click(
    await screen.findByRole('button', { name: /Al-Fatihah 1:99/ }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Surah 1 has aayahs 1–7.',
  )
})

test('offers diagnostics and restores focus to Search Quran on retry', async () => {
  server.use(
    http.get(
      chapterCatalogueEndpoint,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  const user = userEvent.setup()
  render(<App />)

  expect(
    await screen.findByRole('button', { name: 'Copy diagnostics' }),
  ).toBeVisible()

  await user.click(
    await screen.findByRole('button', { name: 'Retry chapters' }),
  )

  expect(screen.getByRole('heading', { name: 'Search Quran' })).toHaveFocus()
})

test('links a 1421H account’s search for 5:77 to page 120', async () => {
  const user = userEvent.setup()
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/`,
  )
  render(
    <App
      auth={{
        ...readerAuth,
        reading: {
          load: async () => ({ edition: 'qul-1421h', layout: 'strict' }),
          save: async () => {},
        },
      }}
    />,
  )

  await user.type(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
    '5:77',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(
    await screen.findByRole('link', { name: 'Open 5:77 in the reader' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=120&ayah=5%3A77`,
  )
})

test('keeps keyboard focus on Next word when moving through a Foundation page', async () => {
  const user = userEvent.setup()
  serveStudyEditions()
  onTestFinished(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=4&view=word&word=2%3A6%3A1`,
  )
  render(
    <App
      auth={{
        ...readerAuth,
        reading: {
          load: async () => ({ edition: 'foundation-1441h', layout: 'strict' }),
          save: async () => {},
        },
      }}
    />,
  )

  const next = { name: 'Next word' }
  await user.click(await screen.findByRole('button', next))

  expect(
    await screen.findByRole('button', { name: 'ٱلَّذِينَ', pressed: true }),
  ).toBeVisible()
  expect(screen.getByRole('button', next)).toHaveFocus()
})

test('opens a linked aayah on its verified Foundation page after the account preference changes', async () => {
  serveStudyEditions()
  onTestFinished(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=3&ayah=2%3A6`,
  )

  render(
    <App
      auth={{
        ...readerAuth,
        reading: {
          load: async () => ({ edition: 'foundation-1441h', layout: 'strict' }),
          save: async () => {},
        },
      }}
    />,
  )

  expect(await screen.findByRole('region', { name: 'Page 4' })).toBeVisible()
  expect(screen.getByText('Search result: 2:6')).toBeVisible()
})

test('opens a previously shared 5:77 link on page 120 for a 1421H account', async () => {
  const {
    mockPageFontAndGetRegistry,
    getQulAssetUrl,
    buildFontResponse,
    fontIntegrity,
  } = await import('../../src/features/mushaf/mushaf.test-data')
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  server.use(
    http.get(getQulAssetUrl('p120.json', 'qul'), () =>
      HttpResponse.json({
        page: 120,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', ref: '5:77:1', text: 'قُلۡ' }],
          },
        ],
      }),
    ),
    http.get(getQulAssetUrl('p120.woff2', 'qul'), buildFontResponse),
  )

  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=121&ayah=5%3A77`,
  )

  render(
    <App
      auth={{
        ...readerAuth,
        reading: {
          load: async () => ({ edition: 'qul-1421h', layout: 'strict' }),
          save: async () => {},
        },
      }}
    />,
  )

  expect(await screen.findByRole('region', { name: 'Page 120' })).toBeVisible()
})
