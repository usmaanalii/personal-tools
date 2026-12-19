import { fireEvent, render, screen } from '@testing-library/react'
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

afterEach(() => {
  localStorage.removeItem('quran-vocabulary-page')
  window.history.pushState({}, '', '/')
})

describe('Vocabulary reader', () => {
  it('turns to the next page when swiping right across the Mushaf', async () => {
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

    fireEvent.touchStart(page, { touches: [{ clientX: 100, clientY: 100 }] })
    fireEvent.touchEnd(page, {
      touches: [],
      changedTouches: [{ clientX: 200, clientY: 105 }],
    })

    expect(
      await screen.findByRole('region', { name: 'Mushaf page 2' }),
    ).toBeVisible()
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

  it('hides page navigation until the reader reveals it again', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary/')
    await screen.findByLabelText('Mushaf page 1')

    await user.click(screen.getByRole('button', { name: 'Hide page controls' }))

    expect(
      screen.queryByRole('button', { name: 'Next page' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show page controls' }))

    expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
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

  it('shows the current page and navigation in a header', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary/?page=1')

    const header = await screen.findByRole('banner')
    expect(header).toHaveTextContent('Page 1 of 604')
    expect(header).toContainElement(
      screen.getByRole('button', { name: 'Next page' }),
    )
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
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary/')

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

    await user.click(screen.getByRole('button', { name: 'Previous page' }))

    expect(await screen.findByLabelText('Mushaf page 1')).toBeVisible()
    expect(window.location.search).toContain('page=1')
  })

  it('disables next page at the end of the Mushaf', async () => {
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
