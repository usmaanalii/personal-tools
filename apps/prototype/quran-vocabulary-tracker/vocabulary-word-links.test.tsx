import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import App from '../src/app/app'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  buildFontResponse,
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import userEvent from '@testing-library/user-event'
import {
  buildSecondPageResponse,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

describe('Vocabulary reader', () => {
  it('keeps the reader control focused when the destination word loads', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    const request = vi.fn(() => response.promise)
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(buildQulPageResponse())
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), request),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
    )
    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary-tracker/?page=2&view=word&word=2%3A1%3A1',
    )
    render(<App />)
    await screen.findByText('Surah 2, aayah 1')
    window.history.back()
    await waitFor(() => expect(request).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Close word details' }))
    await user.tab()
    const control = screen.getByRole('button', {
      name: 'Dismiss word lookup hint',
    })
    expect(control).toHaveFocus()

    await act(async () => response.resolve(buildQulPageResponse()))
    await screen.findByRole('button', { name: 'بِسۡمِ' })

    expect(control).toHaveFocus()
  })

  it('returns focus to the destination word when closing while its page loads', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    const request = vi.fn(() => response.promise)
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(buildQulPageResponse())
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), request),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
    )
    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary-tracker/?page=2&view=word&word=2%3A1%3A1',
    )
    render(<App />)
    await screen.findByText('Surah 2, aayah 1')
    window.history.back()
    await waitFor(() => expect(request).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Close word details' }))
    expect(
      screen.getByRole('heading', { name: 'Quran Vocabulary Tracker' }),
    ).toHaveFocus()

    await act(async () => response.resolve(buildQulPageResponse()))

    expect(await screen.findByRole('button', { name: 'بِسۡمِ' })).toHaveFocus()
  })

  it('shows a loading message while the linked word’s page opens from history', async () => {
    const response = Promise.withResolvers<Response>()
    const request = vi.fn(() => response.promise)
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(buildQulPageResponse())
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), request),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
    )
    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary-tracker/?page=2&view=word&word=2%3A1%3A1',
    )
    render(<App />)
    await screen.findByText('Surah 2, aayah 1')

    window.history.back()

    await waitFor(() => expect(request).toHaveBeenCalled())
    expect(await screen.findByText('Loading word…')).toBeVisible()
    expect(screen.queryByText('Surah 2, aayah 1')).not.toBeInTheDocument()
  })

  it('opens reading when a word link has an invalid view', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=invalid&word=1%3A1%3A1',
    )

    expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens reading when a word link has an invalid reference', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=invalid',
    )

    expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens a word from a direct link', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
    )

    expect(await screen.findByText('In the name')).toBeVisible()
    expect(
      screen.getByRole('dialog', { name: 'Word meaning' }),
    ).toHaveTextContent('بِسۡمِ')
  })
})

it('returns from a shared word to the saved reading position', async () => {
  const user = userEvent.setup()
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
    localStorage.removeItem('quran-vocabulary-page')
  })

  localStorage.setItem('quran-vocabulary-page', '2')
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get('*/qul/english-wbw-translation.json', () => HttpResponse.json({})),
  )
  renderAtPath(
    '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
  )
  await screen.findByRole('dialog', { name: 'Word meaning' })

  await user.click(
    screen.getByRole('button', { name: 'Return to saved place' }),
  )

  expect(await screen.findByRole('region', { name: 'Page 2' })).toBeVisible()
  expect(
    screen.queryByRole('dialog', { name: 'Word meaning' }),
  ).not.toBeInTheDocument()
})

it('explains an unavailable saved occurrence and offers a route back to Vocabulary', async () => {
  mockPageFontAndGetRegistry()
  onTestFinished(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'fonts')
  })
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

  renderAtPath(
    '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A2&origin=1',
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Original occurrence unavailable. Your known word is still saved.',
  )
  expect(
    screen.getByRole('link', { name: 'Back to Vocabulary' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/library/`,
  )
})
