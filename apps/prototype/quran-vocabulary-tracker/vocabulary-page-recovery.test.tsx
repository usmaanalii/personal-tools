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
  it('keeps the original page in the URL when the reader closes mid-navigation', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    const request = vi.fn(() => response.promise)
    const fonts = mockPageFontAndGetRegistry()
    const registerFont = vi.spyOn(fonts, 'add')
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), request),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary-tracker/?page=1',
    )
    const reader = render(<App />)
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await waitFor(() => expect(request).toHaveBeenCalled())
    reader.unmount()

    await act(async () => response.resolve(buildSecondPageResponse()))
    await waitFor(() =>
      expect(registerFont.mock.calls.length).toBeGreaterThanOrEqual(2),
    )

    expect(window.location.search).toContain('page=1')
  })

  it('moves focus to the reader heading when retrying a failed page', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(buildQulPageResponse())
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(
        getQulAssetUrl('p1.json'),
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
      http.get(getQulAssetUrl('p1.json'), () => response.promise),
    )

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')

    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(
      screen.getByRole('heading', { name: 'Quran Vocabulary Tracker' }),
    ).toHaveFocus()
  })

  it('opens the requested word on retry after Back reaches an unavailable Aayah page', async () => {
    const user = userEvent.setup()
    const path =
      '/personal-tools/quran-vocabulary-tracker/?layout=aayah&view=word'
    window.history.pushState({}, '', `${path}&page=1&word=1%3A1%3A1`)
    server.use(
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get(
        getQulAssetUrl('p1.json'),
        () => new HttpResponse(null, { status: 503 }),
      ),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name', '2:1:1': 'Alif Lam Meem' }),
      ),
    )

    renderAtPath(`${path}&page=2&word=2%3A1%3A1`)
    await screen.findByText('Alif Lam Meem')

    window.history.back()

    const retry = await screen.findByRole('button', { name: 'Retry' })
    expect(
      screen.queryByRole('dialog', { name: 'Word meaning' }),
    ).not.toBeInTheDocument()

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    await user.click(retry)

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('opens the linked word after retrying a failed Aayah page', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(
        getQulAssetUrl('p1.json'),
        () => new HttpResponse(null, { status: 503 }),
      ),
    )

    renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/?layout=aayah&page=1&view=word&word=1%3A1%3A1',
    )
    const retry = await screen.findByRole('button', { name: 'Retry' })
    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    await user.click(retry)

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('opens the linked word after retrying a failed page', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(
        getQulAssetUrl('p1.json'),
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
    )
    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('stays on the original page when Back interrupts a move to another word', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    const request = vi.fn(() => response.promise)
    const fonts = mockPageFontAndGetRegistry()
    const registerFont = vi.spyOn(fonts, 'add')
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), request),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await waitFor(() => expect(request).toHaveBeenCalled())
    window.history.back()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    await act(async () => {
      response.resolve(buildSecondPageResponse())
    })
    await waitFor(() =>
      expect(registerFont.mock.calls.length).toBeGreaterThanOrEqual(2),
    )

    expect(window.location.search).toContain('page=1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
