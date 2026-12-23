import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import userEvent from '@testing-library/user-event'
import App from '../../src/app/app'
import { mockVocabularyPage } from '../test-utils/vocabulary-learning'
import { http, HttpResponse } from 'msw'
import { server, chapterCatalogueEndpoint } from '../../src/test-server'
import { chapters } from '../../quran/quran-fixtures.test-data'

afterEach(() => window.history.replaceState({}, '', '/'))

test('shows the chapter list at the Surah browser address', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('heading', { name: /chapters/i }),
  ).toBeVisible()
  expect(await screen.findByText('Al-Fātiḥah')).toBeVisible()
  expect(screen.getByText('Al-Baqarah')).toBeVisible()
})

test('filters chapters by number', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('searchbox', { name: /search chapters/i }),
    '2',
  )

  expect(screen.getByText('Al-Baqarah')).toBeVisible()
  expect(screen.queryByText('Al-Fātiḥah')).not.toBeInTheDocument()
})

test('names chapter links in Arabic before the transliteration', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: /^الفاتحة\s*Al-Fātiḥah/ }),
  ).toBeVisible()
})

test('shows the number of matching chapters when searching', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('searchbox', { name: /search chapters/i }),
    'baqarah',
  )

  expect(screen.getByRole('heading', { name: 'Chapters 1' })).toBeVisible()
})

test('finds chapters by transliterated and Arabic names', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)
  const search = await screen.findByRole('searchbox', {
    name: /search chapters/i,
  })

  await user.type(search, 'baqarah')
  expect(screen.getByText('Al-Baqarah')).toBeVisible()
  await user.clear(search)
  await user.type(search, 'الفاتحة')

  expect(screen.getByText('Al-Fātiḥah')).toBeVisible()
  expect(screen.queryByText('Al-Baqarah')).not.toBeInTheDocument()
})

test('shows the opening page and links to the exact chapter start', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )
  render(<App />)

  const chapter = await screen.findByRole('link', { name: /Al-Baqarah/ })

  expect(within(chapter).getByText('Page 2')).toBeVisible()
  expect(chapter).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=2&start=2%3A1%3A1`,
  )
})

test('marks the linked starting word in the reader', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1&start=1%3A1%3A1`,
  )

  render(<App />)

  expect(
    await screen.findByRole('button', { name: 'بِسۡمِ', pressed: true }),
  ).toBeVisible()
})

test('explains the highlighted chapter starting word', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1&start=1%3A1%3A1`,
  )

  render(<App />)

  expect(
    await screen.findByText(
      'The highlighted word marks the start of the chapter.',
    ),
  ).toBeVisible()
})

test('offers chapter browsing from the reader controls', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/?page=1`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(await screen.findByRole('button', { name: 'Show controls' }))

  expect(screen.getByRole('button', { name: 'Find' })).toHaveAttribute(
    'aria-haspopup',
    'dialog',
  )
})

test('announces when no chapter matches the search', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('searchbox', { name: /search chapters/i }),
    'no-such-chapter',
  )

  expect(screen.getByRole('status')).toHaveTextContent(
    'No chapters match this search',
  )
})

test('retries loading chapters after a request fails', async () => {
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
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(
    await screen.findByRole('button', { name: 'Retry chapters' }),
  )

  expect(await screen.findByText('Al-Fātiḥah')).toBeVisible()
})

test('shows chapters in canonical order when the response is unordered', async () => {
  server.use(
    http.get(chapterCatalogueEndpoint, () =>
      HttpResponse.json({ items: [...chapters].reverse() }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )

  render(<App />)

  const first = await screen.findByRole('link', { name: /Al-Fātiḥah/ })
  const second = screen.getByRole('link', { name: /Al-Baqarah/ })
  expect(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('finds a transliterated name without diacritics', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.type(
    await screen.findByRole('searchbox', { name: /search chapters/i }),
    'fatihah',
  )

  expect(screen.getByText('Al-Fātiḥah')).toBeVisible()
})

test('offers a return to the reader from chapter browsing', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: 'Back to reader' }),
  ).toHaveAttribute('href', `${import.meta.env.BASE_URL}quran-vocabulary/`)
})

test('shows 114 chapter links with the first and last in order', async () => {
  const completeChapters = Array.from({ length: 114 }, (_, index) => ({
    ...chapters[0],
    id: index + 1,
    name: `Chapter ${index + 1}`,
  }))
  server.use(
    http.get(chapterCatalogueEndpoint, () =>
      HttpResponse.json({ items: completeChapters }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`,
  )

  render(<App />)

  const list = await screen.findByRole('region', { name: 'Chapter browsing' })
  const links = within(list).getAllByRole('link')
  expect(links).toHaveLength(114)
  expect(links[0]).toHaveTextContent('Chapter 1')
  expect(links[113]).toHaveTextContent('Chapter 114')
})
