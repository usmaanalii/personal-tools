import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import userEvent from '@testing-library/user-event'
import App from '../../src/app/app'
import { mockVocabularyPage } from '../test-utils/vocabulary-learning'
import { http, HttpResponse } from 'msw'
import { server, chapterCatalogueEndpoint } from '../../src/test-server'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'

afterEach(() => window.history.replaceState({}, '', '/'))

test('shows the chapter list when the Surah browser opens directly', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('heading', { name: /chapters/i }),
  ).toBeVisible()
  expect(await screen.findByText('Al-Fātiḥah')).toBeVisible()
  expect(screen.getByText('Al-Baqarah')).toBeVisible()
})

test('shows Al-Baqarah and hides Al-Fātiḥah when searching for chapter 2', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: /^الفاتحة\s*Al-Fātiḥah/ }),
  ).toBeVisible()
})

test('shows one match for baqarah and updates the list for an Arabic search', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)
  const search = await screen.findByRole('searchbox', {
    name: /search chapters/i,
  })

  await user.type(search, 'baqarah')

  expect(screen.getByRole('heading', { name: 'Chapters 1' })).toBeVisible()
  expect(screen.getByText('Al-Baqarah')).toBeVisible()

  await user.clear(search)
  await user.type(search, 'الفاتحة')

  expect(screen.getByText('Al-Fātiḥah')).toBeVisible()
  expect(screen.queryByText('Al-Baqarah')).not.toBeInTheDocument()
})

test('links the chapter’s opening page to its first word', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )
  render(<App />)

  const chapter = await screen.findByRole('link', { name: /Al-Baqarah/ })

  expect(within(chapter).getByText('Page 2')).toBeVisible()
  expect(chapter).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=2&start=2%3A1%3A1`,
  )
})

test('highlights the first word of a linked chapter and explains the highlight', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1&start=1%3A1%3A1`,
  )

  render(<App />)

  expect(
    await screen.findByRole('button', { name: 'بِسۡمِ', pressed: true }),
  ).toBeVisible()
  expect(
    await screen.findByText(
      'The highlighted word marks the start of the chapter.',
    ),
  ).toBeVisible()
})

test('reports no matches for an unknown chapter name', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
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

test('copies the failed chapter request ID with the displayed local reference and clears the report on retry', async () => {
  const user = userEvent.setup()
  const requestId = crypto.randomUUID()
  server.use(
    http.get(
      chapterCatalogueEndpoint,
      () =>
        HttpResponse.json(
          { error: 'private detail' },
          { status: 503, headers: { 'X-Request-Id': requestId } },
        ),
      { once: true },
    ),
  )

  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )

  render(<App />)
  const copy = await screen.findByRole('button', { name: 'Copy diagnostics' })

  expect(
    screen.getByRole('heading', { level: 1, name: 'Chapters' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText('This report stays in the app until you copy it.'),
  ).toBeVisible()
  expect(await navigator.clipboard.readText()).toBe('')

  await user.click(copy)

  expect(await screen.findByText('Diagnostics copied.')).toBeVisible()
  const report = await navigator.clipboard.readText()
  const reference = report.match(/^Reference ([a-f0-9]{8})-/m)?.[1]

  expect(reference).toBeTruthy()
  expect(screen.getByText('Reference')).toHaveTextContent(
    `Reference ${reference}`,
  )
  expect(report).toContain(`Status 503\nRequest ${requestId}`)
  expect(report).not.toContain('private detail')

  await user.click(screen.getByRole('button', { name: 'Retry chapters' }))

  expect(await screen.findByText('Al-Fātiḥah')).toBeVisible()
  expect(screen.queryByText('Reference')).not.toBeInTheDocument()
})

test('shows the chapter list after a successful retry', async () => {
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(
    await screen.findByRole('button', { name: 'Retry chapters' }),
  )

  expect(await screen.findByText('Al-Fātiḥah')).toBeVisible()
})

test('lists Al-Fātiḥah before Al-Baqarah when chapters arrive in reverse order', async () => {
  server.use(
    http.get(chapterCatalogueEndpoint, () =>
      HttpResponse.json({ items: [...chapters].reverse() }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )

  render(<App />)

  const first = await screen.findByRole('link', { name: /Al-Fātiḥah/ })
  const second = screen.getByRole('link', { name: /Al-Baqarah/ })
  expect(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('matches Al-Fātiḥah when the reader omits diacritics', async () => {
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )

  render(<App />)

  expect(
    await screen.findByRole('link', { name: 'Back to reader' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/`,
  )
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`,
  )

  render(<App />)

  const list = await screen.findByRole('region', { name: 'Chapter browsing' })
  const links = within(list).getAllByRole('link')
  expect(links).toHaveLength(114)
  expect(links[0]).toHaveTextContent('Chapter 1')
  expect(links[113]).toHaveTextContent('Chapter 114')
})
