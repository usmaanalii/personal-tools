import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import App from '../../src/app/app'
import {
  buildFontResponse,
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import {
  buildSecondPageResponse,
  mockNativeDialog,
} from '../test-utils/vocabulary-reader'
import { mockVocabularyPage } from '../test-utils/vocabulary-learning'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { chapterCatalogueEndpoint, server } from '../../src/test-server'

afterEach(() => window.history.replaceState({}, '', '/'))

test('offers chapter diagnostics in the Search Quran tab of Find', async () => {
  const user = userEvent.setup()
  mockNativeDialog()
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })

  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(chapterCatalogueEndpoint, () => HttpResponse.error()),
  )

  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1`,
  )

  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Find' }))
  await user.click(
    await screen.findByRole('button', { name: 'Search Quran tab' }),
  )

  expect(
    await screen.findByRole('button', { name: 'Copy diagnostics' }),
  ).toBeVisible()
})

test('shows Find as a dialog trigger in the reader controls', async () => {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1`,
  )
  const user = userEvent.setup()
  render(<App />)

  await user.click(await screen.findByRole('button', { name: 'Show controls' }))

  const find = screen.getByRole('button', { name: 'Find' })

  expect(find).toBeVisible()
  expect(find).toHaveAttribute('aria-haspopup', 'dialog')
})

test('restores the Find query and the selected result’s focus on browser Back', async () => {
  const user = userEvent.setup()
  mockNativeDialog()

  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1`,
  )
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Find' }))
  await user.click(
    await screen.findByRole('button', { name: 'Search Quran tab' }),
  )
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

test('previews the referenced aayah with Arabic and its page', async () => {
  const user = userEvent.setup()
  mockNativeDialog()
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1`,
  )
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Find' }))
  await user.click(
    await screen.findByRole('button', { name: 'Search Quran tab' }),
  )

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
  mockNativeDialog()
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
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?page=1`,
  )
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Find' }))

  await user.click(await screen.findByRole('button', { name: /^Page$/ }))
  const input = screen.getByRole('spinbutton', { name: 'Page number' })
  await user.clear(input)
  await user.type(input, '2{Enter}')

  expect(await screen.findByRole('region', { name: 'Page 2' })).toBeVisible()
  expect(screen.queryByRole('dialog', { name: 'Find' })).not.toBeInTheDocument()
})
