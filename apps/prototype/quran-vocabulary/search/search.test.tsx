import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import App from '../../src/app/app'
import {
  buildFontResponse,
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import { buildSecondPageResponse } from '../test-utils/vocabulary-reader'
import { mockVocabularyPage } from '../test-utils/vocabulary-learning'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import {
  server,
  chapterCatalogueEndpoint,
  searchEndpoint,
} from '../../src/test-server'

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

  await user.click(await screen.findByRole('button', { name: 'Show controls' }))

  expect(screen.getByRole('button', { name: 'Find' })).toBeVisible()
})

test('clears a shared search and returns focus to the query when Reset is used', async () => {
  const user = userEvent.setup()
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=1%3A3&language=english`,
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

test('shows the valid aayah range and keeps the invalid reference', async () => {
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
    'Surah 1 has aayahs 1–7.',
  )
  expect(screen.getByRole('textbox', { name: 'Search the Quran' })).toHaveValue(
    '1:99',
  )
})

test('retries loading chapter data for a reference', async () => {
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
  server.use(http.get(chapterCatalogueEndpoint, () => response.promise))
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
    'Surah 1 has aayahs 1–7.',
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

test('focuses the Search Quran heading when retrying chapter data', async () => {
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

function mockNativeFindDialog() {
  const dialogPrototype = HTMLDialogElement.prototype
  Object.defineProperties(dialogPrototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false
      },
    },
  })
  onTestFinished(() => {
    Reflect.deleteProperty(dialogPrototype, 'showModal')
    Reflect.deleteProperty(dialogPrototype, 'close')
  })
}

test('restores the Find query and the selected result’s focus on browser Back', async () => {
  const user = userEvent.setup()
  mockNativeFindDialog()

  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1`,
  )
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Find' }))
  await user.click(screen.getByRole('button', { name: 'Search Quran tab' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:1',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await user.click(
    await screen.findByRole('button', { name: 'Open aayah 1:1 in the reader' }),
  )
  await screen.findByRole('button', { name: 'Back to results' })

  window.history.back()

  expect(
    await screen.findByRole('textbox', { name: 'Search the Quran' }),
  ).toHaveValue('1:1')
  expect(
    screen.getByRole('button', { name: 'Open aayah 1:1 in the reader' }),
  ).toHaveFocus()
})

test('previews the referenced aayah with Arabic and its Mushaf page', async () => {
  const user = userEvent.setup()
  mockNativeFindDialog()
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1`,
  )
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Find' }))
  await user.click(screen.getByRole('button', { name: 'Search Quran tab' }))

  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    '1:1',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  const find = within(
    await screen.findByRole('region', { name: 'Aayah 1:1 preview' }),
  )
  expect(await find.findByText('بِسۡمِ')).toBeVisible()
  expect(find.getByText('Page 1')).toBeVisible()
  expect(
    find.getByRole('button', { name: 'Open aayah 1:1 in the reader' }),
  ).toBeVisible()
})

test('jumps to the requested page from the Page tab in Find', async () => {
  const user = userEvent.setup()
  mockNativeFindDialog()
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1`,
  )
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Find' }))

  await user.click(screen.getByRole('button', { name: /^Page$/ }))
  const input = screen.getByRole('spinbutton', { name: 'Page number' })
  await user.clear(input)
  await user.type(input, '2{Enter}')

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 2' }),
  ).toBeVisible()
  expect(screen.queryByRole('dialog', { name: 'Find' })).not.toBeInTheDocument()
})

test('focuses complete results after retrying the same partial search', async () => {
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
    `${import.meta.env.BASE_URL}quran-vocabulary/search/`,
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
