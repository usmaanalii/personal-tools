import { screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server, quranEndpoint } from '../src/test-server'
import { renderReader } from './quran-reader.test-render'

afterEach(() => window.history.pushState({}, '', '/'))

it('opens a separate Quran search destination', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  expect(
    screen.getByRole('heading', { name: 'Search', level: 1 }),
  ).toHaveFocus()
  expect(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
  ).toBeVisible()
  expect(
    screen.queryByRole('region', { name: 'Verses' }),
  ).not.toBeInTheDocument()
})

it('focuses Search when returning after using reader navigation', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.click(screen.getByRole('button', { name: 'Read' }))
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  expect(
    screen.getByRole('heading', { name: 'Search', level: 1 }),
  ).toHaveFocus()
})

it('focuses Search when opened from Chapters', async () => {
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  expect(
    screen.getByRole('heading', { name: 'Search', level: 1 }),
  ).toHaveFocus()
})

it('restores the saved Search scroll offset when returning from Read', async () => {
  const scrollingElement = document.documentElement
  const original = Object.getOwnPropertyDescriptor(document, 'scrollingElement')
  Object.defineProperty(document, 'scrollingElement', {
    configurable: true,
    value: scrollingElement,
  })
  const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0)
  try {
    const { user } = await renderReader()
    await user.click(screen.getByRole('button', { name: /^Search$/ }))
    await user.type(
      screen.getByRole('textbox', { name: 'Search the Quran' }),
      '1:3',
    )
    scrollY.mockReturnValue(250)
    await user.click(screen.getByRole('button', { name: 'Search Quran' }))
    await screen.findByText('1:3')
    expect(scrollingElement.scrollTop).toBe(0)
    scrollY.mockReturnValue(40)

    await user.click(screen.getByRole('button', { name: /^Search$/ }))

    expect(scrollingElement.scrollTop).toBe(250)
  } finally {
    scrollY.mockRestore()
    if (original) Object.defineProperty(document, 'scrollingElement', original)
    else Reflect.deleteProperty(document, 'scrollingElement')
    scrollingElement.scrollTop = 0
  }
})

it('shows attributed, limited results without displaying the broader provider total', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      expect(new URL(request.url).searchParams.get('query')).toBe('mercy')
      return HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fatihah',
            arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
            translation: 'the Lord of Mercy',
            translationName: 'M.A.S. Abdel Haleem',
          },
        ],
        nextPage: null,
        coverage: 'limited',
        matchingAyahs: 95,
      })
    }),
  )
  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    'mercy',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  expect(
    await screen.findByRole('button', { name: /Al-Fatihah 1:3/ }),
  ).toBeVisible()
  expect(screen.getByText('الرَّحْمَٰنِ الرَّحِيمِ')).toBeVisible()
  expect(screen.getByText('the Lord of Mercy')).toBeVisible()
  expect(screen.getByText('M.A.S. Abdel Haleem')).toBeVisible()
  expect(
    screen.getByText('Search is limited to chapters available in the reader.'),
  ).toBeVisible()
  expect(screen.queryByText(/matching ayat/)).not.toBeInTheDocument()
})

it('identifies unknown coverage when a search page is empty', async () => {
  server.use(
    http.get(`${quranEndpoint}/search`, () =>
      HttpResponse.json({
        status: 'ready',
        results: [],
        nextPage: null,
        coverage: 'unknown',
        matchingAyahs: 95,
      }),
    ),
  )
  const { user } = await renderReader()

  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    'ضيزاز',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'No matches on this page. Search coverage could not be verified.',
  )
  expect(screen.queryByText(/matching ayat/)).not.toBeInTheDocument()
})

it('reports no matching ayat without a limited-coverage notice for a complete search', async () => {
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
  const { user } = await renderReader()

  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    'ضيزاز',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  expect(await screen.findByText('No matching ayat.')).toHaveRole('status')
  expect(
    screen.queryByText(
      'Search is limited to chapters available in the reader.',
    ),
  ).not.toBeInTheDocument()
})

it('shows the matching ayah total and restores the Arabic query and result focus on return', async () => {
  const query = 'العالمين'
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      const params = new URL(request.url).searchParams
      const results =
        params.get('query') === query && params.get('language') === 'arabic'
          ? [
              {
                chapter: 1,
                verse: 2,
                chapterName: 'Al-Fātiḥah',
                arabic: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ',
                translation: 'Praise belongs to God',
                translationName: 'M.A.S. Abdel Haleem',
              },
            ]
          : []
      return HttpResponse.json({
        status: 'ready',
        results,
        nextPage: null,
        coverage: 'complete',
        matchingAyahs: results.length,
      })
    }),
  )

  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    query,
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  const result = await screen.findByRole('button', { name: /Al-Fātiḥah 1:2/ })
  expect(screen.getByRole('status')).toHaveTextContent('1 matching aayah')
  await user.click(result)

  expect((await screen.findByText('1:2')).closest('article')).toHaveFocus()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  expect(screen.getByRole('textbox', { name: 'Search the Quran' })).toHaveValue(
    query,
  )
  expect(screen.getByRole('button', { name: /Al-Fātiḥah 1:2/ })).toHaveFocus()
})

it('marks the matching Arabic word with its diacritics and keeps the full ayah text', async () => {
  const query = 'العالمين'
  const prefix = 'ٱلْحَمْدُ لِلَّهِ رَبِّ '
  const word = 'ٱلْعَـٰلَمِينَ'
  const arabic = `${prefix}${word}`
  server.use(
    http.get(`${quranEndpoint}/search`, () =>
      HttpResponse.json({
        status: 'ready',
        nextPage: null,
        coverage: 'limited',
        results: [
          {
            chapter: 1,
            verse: 2,
            chapterName: 'Al-Fātiḥah',
            arabic,
            arabicMatches: [{ start: prefix.length, end: arabic.length }],
            translation: 'Praise belongs to God',
            translationName: 'M.A.S. Abdel Haleem',
          },
        ],
      }),
    ),
  )
  const { user } = await renderReader()

  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    query,
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  const result = await screen.findByRole('button', { name: /Al-Fātiḥah 1:2/ })
  const mark = within(result).getByRole('mark')
  expect(mark.textContent).toBe(word)
  expect(mark.parentElement?.textContent).toBe(arabic)
  expect(mark.parentElement).toHaveAttribute('dir', 'rtl')
  expect(mark.parentElement).toHaveAttribute('lang', 'ar')
})

it('keeps an ayah unmarked when a match range cuts through a word', async () => {
  const arabic = 'ٱلرَّحْمَٰنُ'
  server.use(
    http.get(`${quranEndpoint}/search`, () =>
      HttpResponse.json({
        status: 'ready',
        nextPage: null,
        coverage: 'limited',
        results: [
          {
            chapter: 55,
            verse: 1,
            chapterName: 'Ar-Raḥmān',
            arabic,
            arabicMatches: [{ start: 0, end: arabic.length - 1 }],
            translation: 'The Lord of Mercy',
            translationName: 'M.A.S. Abdel Haleem',
          },
        ],
      }),
    ),
  )
  const { user } = await renderReader()

  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    'الرحمن',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))

  const result = await screen.findByRole('button', { name: /Ar-Raḥmān 55:1/ })
  expect(within(result).queryByRole('mark')).not.toBeInTheDocument()
  expect(within(result).getByText(arabic).textContent).toBe(arabic)
})

it('opens a search result in a later chapter and restores focus to the result on return', async () => {
  const resultName = /Ar-Raḥmān 55:1/
  server.use(
    http.get(`${quranEndpoint}/search`, () =>
      HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 55,
            verse: 1,
            chapterName: 'Ar-Raḥmān',
            arabic: 'ٱلرَّحْمَٰنُ',
            translation: 'The Lord of Mercy',
            translationName: 'M.A.S. Abdel Haleem',
          },
        ],
        nextPage: null,
        coverage: 'complete',
      }),
    ),
  )

  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    'mercy',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await user.click(await screen.findByRole('button', { name: resultName }))

  expect((await screen.findByText('55:1')).closest('article')).toHaveFocus()

  await user.click(screen.getByRole('button', { name: /^Search$/ }))

  expect(screen.getByRole('button', { name: resultName })).toHaveFocus()
})

it('keeps the ayah total and keyboard focus through pagination and return from Read', async () => {
  const query = 'الرحمن'
  server.use(
    http.get(`${quranEndpoint}/search`, ({ request }) => {
      const secondPage = new URL(request.url).searchParams.get('page') === '2'

      return HttpResponse.json({
        status: 'ready',
        coverage: 'complete',
        matchingAyahs: 21,
        nextPage: secondPage ? null : '2',
        results: [
          {
            chapter: 1,
            verse: secondPage ? 3 : 2,
            chapterName: 'Al-Fātiḥah',
            arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
            translation: secondPage ? 'Second page' : 'First page',
            translationName: 'Translator',
          },
        ],
      })
    }),
  )
  const { user } = await renderReader()

  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    query,
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  const next = await screen.findByRole('button', { name: 'Next results' })
  expect(screen.getByRole('status')).toHaveTextContent('21 matching ayat')
  await user.tab()
  await user.tab()
  expect(next).toHaveFocus()
  await user.keyboard('{Enter}')

  const result = await screen.findByRole('button', { name: /Al-Fātiḥah 1:3/ })
  expect(screen.getByRole('region', { name: 'Search results' })).toHaveFocus()
  expect(screen.getByRole('status')).toHaveTextContent('21 matching ayat')
  expect(screen.queryByText('First page')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Next results' }),
  ).not.toBeInTheDocument()

  await user.tab()
  expect(result).toHaveFocus()
  await user.keyboard('{Enter}')
  await screen.findByText('1:3')
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  expect(screen.getByRole('textbox', { name: 'Search the Quran' })).toHaveValue(
    query,
  )
  expect(result).toHaveFocus()
})

it('clears a result navigation error after selecting an available verse', async () => {
  server.use(
    http.get(`${quranEndpoint}/chapters`, () =>
      HttpResponse.json({
        chapters: [
          {
            id: 1,
            name: 'Al-Fātiḥah',
            arabic: 'الفاتحة',
            meaning: 'The Opening',
            verses: 7,
            place: 'Meccan',
          },
        ],
      }),
    ),
    http.get(`${quranEndpoint}/search`, () =>
      HttpResponse.json({
        status: 'ready',
        results: [
          {
            chapter: 2,
            verse: 255,
            chapterName: 'Al-Baqarah',
            arabic: 'نص',
            translation: 'Unavailable result',
            translationName: 'Translator',
          },
          {
            chapter: 1,
            verse: 3,
            chapterName: 'Al-Fātiḥah',
            arabic: 'نص',
            translation: 'Available result',
            translationName: 'Translator',
          },
        ],
        nextPage: null,
        coverage: 'limited',
      }),
    ),
  )

  const { user } = await renderReader()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  await user.type(
    screen.getByRole('textbox', { name: 'Search the Quran' }),
    'mercy',
  )
  await user.click(screen.getByRole('button', { name: 'Search Quran' }))
  await user.click(
    await screen.findByRole('button', { name: /Al-Baqarah 2:255/ }),
  )
  expect(screen.getByRole('alert')).toHaveTextContent(
    'This chapter is unavailable in the current content.',
  )
  await user.click(screen.getByRole('button', { name: /Al-Fātiḥah 1:3/ }))
  expect((await screen.findByText('1:3')).closest('article')).toHaveFocus()
  await user.click(screen.getByRole('button', { name: /^Search$/ }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
