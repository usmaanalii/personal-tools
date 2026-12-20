import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import App from '../src/app/app'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  buildFontResponse,
  buildQulPageResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import userEvent from '@testing-library/user-event'

function renderAtPath(path: string) {
  window.history.pushState({}, '', path)
  render(<App />)
}

function buildSecondPageResponse() {
  return HttpResponse.json({
    page: 2,
    fontIntegrity,
    lines: [
      {
        type: 'ayah',
        centered: true,
        tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
      },
    ],
  })
}

afterEach(() => {
  localStorage.removeItem('quran-vocabulary-page')
  window.history.pushState({}, '', '/')
})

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
      '/personal-tools/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1',
    )
    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary/?page=2&view=word&word=2%3A1%3A1',
    )
    render(<App />)
    await screen.findByText('Surah 2, ayah 1')
    window.history.back()
    await waitFor(() => expect(request).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Close word details' }))
    await user.tab()
    const control = screen.getByRole('button', { name: 'Show page controls' })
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
      '/personal-tools/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1',
    )
    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary/?page=2&view=word&word=2%3A1%3A1',
    )
    render(<App />)
    await screen.findByText('Surah 2, ayah 1')
    window.history.back()
    await waitFor(() => expect(request).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Close word details' }))
    expect(
      screen.getByRole('heading', { name: 'Quran vocabulary reader' }),
    ).toHaveFocus()

    await act(async () => response.resolve(buildQulPageResponse()))

    expect(await screen.findByRole('button', { name: 'بِسۡمِ' })).toHaveFocus()
  })

  it('shows word loading when history opens a word on an unloaded page', async () => {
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
      '/personal-tools/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1',
    )
    window.history.pushState(
      {},
      '',
      '/personal-tools/quran-vocabulary/?page=2&view=word&word=2%3A1%3A1',
    )
    render(<App />)
    await screen.findByText('Surah 2, ayah 1')

    window.history.back()

    await waitFor(() => expect(request).toHaveBeenCalled())
    expect(await screen.findByText('Loading word…')).toBeVisible()
    expect(screen.queryByText('Surah 2, ayah 1')).not.toBeInTheDocument()
  })

  it('opens reading when a word link has an invalid view', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath(
      '/personal-tools/quran-vocabulary/?page=1&view=invalid&word=1%3A1%3A1',
    )

    expect(
      await screen.findByRole('region', { name: 'Mushaf page 1' }),
    ).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not navigate after the reader unmounts during a word move', async () => {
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

    window.history.pushState({}, '', '/personal-tools/quran-vocabulary/?page=1')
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

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')

    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(
      screen.getByRole('heading', { name: 'Quran vocabulary reader' }),
    ).toHaveFocus()
  })

  it('loads one translation file while moving between words', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    const request = vi.fn(() => response.promise)
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(HttpResponse.json({}))
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), () =>
        HttpResponse.json({
          page: 1,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [
                { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
                { glyph: '', ref: '1:1:2', text: 'ٱللَّهِ' },
              ],
            },
          ],
        }),
      ),
      http.get('*/qul/english-wbw-translation.json', request),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await within(
      screen.getByRole('dialog', { name: 'Word details' }),
    ).findByText('ٱللَّهِ')

    expect(request).toHaveBeenCalledTimes(1)

    await act(async () =>
      response.resolve(HttpResponse.json({ '1:1:2': 'of Allah' })),
    )
    expect(await screen.findByText('of Allah')).toBeVisible()
  })

  it('announces while the selected word meaning loads', async () => {
    const user = userEvent.setup()
    const response = Promise.withResolvers<Response>()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      response.resolve(HttpResponse.json({}))
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () => response.promise),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(screen.getByRole('status')).toHaveTextContent('Loading meaning…')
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
      '/personal-tools/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1',
    )
    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('stays on the reading page when Back precedes a pending word navigation', async () => {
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

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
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

  it('opens reading when a word link has an invalid reference', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath(
      '/personal-tools/quran-vocabulary/?page=1&view=word&word=invalid',
    )

    expect(
      await screen.findByRole('region', { name: 'Mushaf page 1' }),
    ).toBeVisible()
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
      '/personal-tools/quran-vocabulary/?page=1&view=word&word=1%3A1%3A1',
    )

    expect(await screen.findByText('In the name')).toBeVisible()
    expect(
      screen.getByRole('dialog', { name: 'Word details' }),
    ).toHaveTextContent('بِسۡمِ')
  })

  it('clears a navigation error when reopening word details', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(
        getQulAssetUrl('p2.json'),
        () => new HttpResponse(null, { status: 503 }),
      ),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
    await user.click(word)
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    await user.click(word)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('moves between words on the same page', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), () =>
        HttpResponse.json({
          page: 1,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [
                { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
                { glyph: '', ref: '1:1:2', text: 'ٱللَّهِ' },
              ],
            },
          ],
        }),
      ),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name', '1:1:2': 'of Allah' }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    expect(await screen.findByText('of Allah')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Previous word' }))

    expect(await screen.findByText('In the name')).toBeVisible()
    expect(window.location.search).toContain('page=1')
  })

  it('retries word navigation after the next page fails to load', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(
        getQulAssetUrl('p2.json'),
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load the next word',
    )

    await user.click(screen.getByRole('button', { name: 'Next word' }))

    expect(await screen.findByText('Surah 2, ayah 1')).toBeVisible()
  })

  it('disables next word at the end of the Mushaf', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p604.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p604.json'), () =>
        HttpResponse.json({
          page: 604,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '114:6:3', text: 'النَّاسِ' }],
            },
          ],
        }),
      ),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=604')
    await user.click(await screen.findByRole('button', { name: 'النَّاسِ' }))

    expect(screen.getByRole('button', { name: 'Next word' })).toBeDisabled()
  })

  it('keeps the dialog closed and page unchanged when a pending next page loads', async () => {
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

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await waitFor(() => expect(request).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    await act(async () => {
      response.resolve(buildSecondPageResponse())
    })
    await waitFor(() =>
      expect(registerFont.mock.calls.length).toBeGreaterThanOrEqual(2),
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.location.search).toContain('page=1')
  })

  it('shows the previous word and its page across a page boundary', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=2')
    await user.click(await screen.findByRole('button', { name: 'الم' }))

    await user.click(screen.getByRole('button', { name: 'Previous word' }))

    expect(await screen.findByText('In the name')).toBeVisible()
    expect(window.location.search).toContain('page=1')
  })

  it('disables previous word at the beginning of the Mushaf', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(screen.getByRole('button', { name: 'Previous word' })).toBeDisabled()
  })

  it('returns focus to the destination word after moving to the next page', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await screen.findByText('Surah 2, ayah 1')

    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    expect(await screen.findByRole('button', { name: 'الم' })).toHaveFocus()
  })

  it('shows the next word and its page across a page boundary', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name', '2:1:1': 'Alif Lam Meem' }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    await user.click(screen.getByRole('button', { name: 'Next word' }))

    expect(await screen.findByText('Alif Lam Meem')).toBeVisible()
    expect(
      screen.getByRole('dialog', { name: 'Word details' }),
    ).toHaveTextContent('الم')
    expect(window.location.search).toContain('page=2')
  })

  it('turns to the next page and hides the account toolbar when swiping right', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), () =>
        HttpResponse.json({
          page: 2,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
            },
          ],
        }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    const page = await screen.findByRole('region', { name: 'Mushaf page 1' })

    fireEvent.click(screen.getByRole('button', { name: 'Show page controls' }))
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
    fireEvent.touchStart(page, { touches: [{ clientX: 100, clientY: 100 }] })
    fireEvent.touchEnd(page, {
      touches: [],
      changedTouches: [{ clientX: 200, clientY: 105 }],
    })

    expect(
      await screen.findByRole('region', { name: 'Mushaf page 2' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()
  })

  it('reuses the loaded translation when reopening a word', async () => {
    const user = userEvent.setup()
    const requests = vi.fn(() => HttpResponse.json({ '1:1:1': 'In the name' }))
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', requests),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')
    const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
    await user.click(word)
    await screen.findByText('In the name')
    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    await user.click(word)

    expect(await screen.findByText('In the name')).toBeVisible()
    expect(requests).toHaveBeenCalledTimes(1)
  })

  it('reports a translation request failure', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(
        '*/qul/english-wbw-translation.json',
        () => new HttpResponse(null, { status: 503 }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(await screen.findByText('Unable to load meaning')).toBeVisible()
  })

  it('retries loading a meaning after a request failure', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(
        '*/qul/english-wbw-translation.json',
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({ '1:1:1': 'In the name' }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await screen.findByText('Unable to load meaning')

    await user.click(screen.getByRole('button', { name: 'Retry meaning' }))

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('shows the contextual English meaning for the selected word', async () => {
    const user = userEvent.setup()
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

    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(await screen.findByText('In the name')).toBeVisible()
  })

  it('links to the source of the English word translation', async () => {
    const user = userEvent.setup()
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

    renderAtPath('/personal-tools/quran-vocabulary/')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(
      screen.getByRole('link', {
        name: 'English Word by Word Translation, via QUL',
      }),
    ).toHaveAttribute(
      'href',
      'https://qul.tarteel.ai/resources/translation/english-word-by-word-translation?tab=licence',
    )
  })

  it('reveals page controls from the Mushaf background', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    await screen.findByRole('region', { name: 'Mushaf page 1' })
    const main = screen.getByRole('main')

    await user.click(
      within(main).getByRole('button', { name: 'Show page controls' }),
    )

    expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  it('moves keyboard focus into the revealed controls', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    const toggle = await screen.findByRole('button', {
      name: 'Show page controls',
    })
    toggle.focus()

    await user.keyboard('{Enter}')

    expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus()
  })

  it('returns focus to the reading surface after closing page controls', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    await user.click(
      await screen.findByRole('button', { name: 'Show page controls' }),
    )

    await user.click(
      screen.getByRole('button', { name: 'Close page controls' }),
    )

    expect(
      screen.getByRole('button', { name: 'Show page controls' }),
    ).toHaveFocus()
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()
  })

  it('returns to reading mode when the page is restored from browser history', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    await user.click(
      await screen.findByRole('button', { name: 'Show page controls' }),
    )
    screen.getByRole('link', { name: 'Home' }).focus()

    fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))

    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Show page controls' }),
    ).toHaveFocus()
  })

  it('hides and reveals page navigation and sign-in together', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    await screen.findByLabelText('Mushaf page 1')

    await user.click(screen.getByRole('button', { name: 'Show page controls' }))

    expect(
      screen.getByRole('button', { name: 'Hide page controls' }),
    ).toHaveAttribute('aria-expanded', 'true')

    await user.click(screen.getByRole('button', { name: 'Hide page controls' }))

    expect(
      screen.getByRole('button', { name: 'Show page controls' }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('button', { name: 'Next page' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show page controls' }))

    expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  it('returns focus to the selected word after closing its details', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
    await user.click(word)

    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    expect(
      screen.queryByRole('dialog', { name: 'Word details' }),
    ).not.toBeInTheDocument()
    expect(word).toHaveFocus()
  })

  it('shows the page and navigation only when controls are revealed', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')

    await screen.findByRole('region', { name: 'Mushaf page 1' })

    expect(screen.queryByRole('banner')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show page controls' }))

    const header = screen.getByRole('banner')
    expect(header).toHaveTextContent('Page 1 of 604')
    expect(header).toContainElement(
      screen.getByRole('button', { name: 'Next page' }),
    )
  })

  it('places the reader heading inside the main landmark', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    await screen.findByRole('region', { name: 'Mushaf page 1' })
    const main = screen.getByRole('main')

    expect(
      within(main).getByRole('heading', { name: 'Quran vocabulary reader' }),
    ).toBeInTheDocument()
  })

  it('resumes the saved page when no page is in the URL', async () => {
    localStorage.setItem('quran-vocabulary-page', '2')
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      localStorage.removeItem('quran-vocabulary-page')
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), () =>
        HttpResponse.json({
          page: 2,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
            },
          ],
        }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')

    expect(await screen.findByLabelText('Mushaf page 2')).toBeVisible()
  })

  it('disables previous page at the beginning of the Mushaf', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(
      await screen.findByRole('button', { name: 'Show page controls' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Previous page' }),
    ).toBeDisabled()
  })

  it('turns to the previous Mushaf page', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), () =>
        HttpResponse.json({
          page: 2,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
            },
          ],
        }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=2')
    await screen.findByLabelText('Mushaf page 2')

    await user.click(screen.getByRole('button', { name: 'Show page controls' }))
    await user.click(screen.getByRole('button', { name: 'Previous page' }))

    expect(await screen.findByLabelText('Mushaf page 1')).toBeVisible()
    expect(window.location.search).toContain('page=1')
  })

  it('disables next page at the end of the Mushaf', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p604.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p604.json'), () =>
        HttpResponse.json({
          page: 604,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '114:6:3', text: 'النَّاسِ' }],
            },
          ],
        }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=604')

    await user.click(
      await screen.findByRole('button', { name: 'Show page controls' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Next page' }),
    ).toBeDisabled()
  })

  it('turns to the next Mushaf page', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), () =>
        HttpResponse.json({
          page: 2,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
            },
          ],
        }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')
    await screen.findByLabelText('Mushaf page 1')

    await user.click(screen.getByRole('button', { name: 'Show page controls' }))
    await user.click(screen.getByRole('button', { name: 'Next page' }))

    expect(await screen.findByLabelText('Mushaf page 2')).toBeVisible()
    expect(window.location.search).toContain('page=2')
  })

  it('saves the page after navigating to it', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      localStorage.removeItem('quran-vocabulary-page')
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), () =>
        HttpResponse.json({
          page: 2,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
            },
          ],
        }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await screen.findByLabelText('Mushaf page 1')

    await user.click(screen.getByRole('button', { name: 'Show page controls' }))
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByLabelText('Mushaf page 2')

    expect(localStorage.getItem('quran-vocabulary-page')).toBe('2')
  })

  it('opens the page specified by the vocabulary reader URL', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), () =>
        HttpResponse.json({
          page: 2,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: '', ref: '2:1:1', text: 'الم' }],
            },
          ],
        }),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=2')

    expect(await screen.findByLabelText('Mushaf page 2')).toBeVisible()
  })

  it('opens page 1 when the URL page is out of range', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary/?page=605')

    expect(await screen.findByLabelText('Mushaf page 1')).toBeVisible()
  })

  it('opens the selected Arabic word in a details dialog', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(
      screen.getByRole('dialog', { name: 'Word details' }),
    ).toHaveTextContent('بِسۡمِ')
  })

  it('shows the selected word’s surah and ayah reference', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(
      screen.getByRole('dialog', { name: 'Word details' }),
    ).toHaveTextContent('Surah 1, ayah 1')
  })

  it('explains when a word meaning is unavailable', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get('*/qul/english-wbw-translation.json', () =>
        HttpResponse.json({}),
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(await screen.findByText('Meaning unavailable')).toBeVisible()
  })

  it('shows the first Mushaf page in the vocabulary reader', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary/')

    expect(await screen.findByLabelText('Mushaf page 1')).toBeVisible()
  })
})
