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
import {
  buildSecondPageResponse,
  renderAtPath,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

describe('Vocabulary reader', () => {
  it('opens the requested Mushaf page from the page number control', async () => {
    const user = userEvent.setup()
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

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(
      await screen.findByRole('button', { name: 'Show controls' }),
    )

    await user.click(screen.getByRole('button', { name: 'Page 1 / 604' }))
    const dialog = screen.getByRole('dialog', { name: 'Go to page' })
    const input = within(dialog).getByRole('spinbutton', {
      name: 'Page number',
    })
    await user.clear(input)
    await user.type(input, '2{Enter}')

    expect(
      await screen.findByRole('region', { name: 'Mushaf page 2' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Page 2 / 604' })).toHaveFocus()
  })

  it('keeps an out-of-range page in the jump field and explains the valid range', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/?page=1')
    await user.click(
      await screen.findByRole('button', { name: 'Page 1 / 604' }),
    )
    const dialog = within(screen.getByRole('dialog', { name: 'Go to page' }))
    const input = dialog.getByRole('spinbutton', { name: 'Page number' })
    await user.clear(input)

    await user.type(input, '605{Enter}')

    expect(dialog.getByRole('alert')).toHaveTextContent(
      'Enter a page number from 1 to 604.',
    )
    expect(input).toHaveValue(605)
    expect(input).toHaveAccessibleDescription(
      'Enter a page number from 1 to 604.',
    )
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

  it('closes the previous word when Back reaches a failed Aayah page and opens the requested word on retry', async () => {
    const user = userEvent.setup()
    const path = '/personal-tools/quran-vocabulary/?layout=aayah&view=word'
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
      '/personal-tools/quran-vocabulary/?layout=aayah&page=1&view=word&word=1%3A1%3A1',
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

  it('turns to the next page and closes reading controls when swiping right', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Show controls' }))
    expect(
      screen.getByRole('region', { name: 'Reading controls' }),
    ).toBeVisible()
    fireEvent.touchStart(page, { touches: [{ clientX: 100, clientY: 100 }] })
    fireEvent.touchEnd(page, {
      touches: [],
      changedTouches: [{ clientX: 200, clientY: 105 }],
    })

    expect(
      await screen.findByRole('region', { name: 'Mushaf page 2' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('region', { name: 'Reading controls' }),
    ).not.toBeInTheDocument()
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
      await screen.findByRole('button', { name: 'Show controls' }),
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

    await user.click(screen.getByRole('button', { name: 'Show controls' }))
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
      await screen.findByRole('button', { name: 'Show controls' }),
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

    await user.click(screen.getByRole('button', { name: 'Show controls' }))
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

    await user.click(screen.getByRole('button', { name: 'Show controls' }))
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
