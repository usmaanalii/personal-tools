import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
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
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

describe('Vocabulary reader', () => {
  async function openWordWithNavigationError() {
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

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
    await user.click(word)
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load the next word',
    )

    return { user, word }
  }

  it('clears a navigation error when reopening word details', async () => {
    const { user, word } = await openWordWithNavigationError()
    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    await user.click(word)

    expect(screen.getByRole('dialog', { name: 'Word meaning' })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('restores the word without the old navigation error on Forward', async () => {
    await openWordWithNavigationError()
    window.history.back()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )

    window.history.forward()

    expect(await screen.findByText('Surah 1, aayah 1')).toBeVisible()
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

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    expect(await screen.findByText('of Allah')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Previous word' }))

    expect(await screen.findByText('In the name')).toBeVisible()
    expect(window.location.search).toContain('page=1')
  })

  it.each([
    {
      failure: 'returns a server error',
      respond: () => new HttpResponse(null, { status: 503 }),
    },
    {
      failure: 'contains no selectable words',
      respond: () =>
        HttpResponse.json({
          page: 2,
          fontIntegrity,
          lines: [{ type: 'surah_name', centered: true, surah: 2 }],
        }),
    },
  ])(
    'shows an error and reaches the next word on retry when page 2 $failure',
    async ({ respond }) => {
      const user = userEvent.setup()
      mockPageFontAndGetRegistry()
      onTestFinished(() => {
        vi.unstubAllGlobals()
        Reflect.deleteProperty(document, 'fonts')
      })

      server.use(
        http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
        http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
        http.get(getQulAssetUrl('p2.json'), respond, { once: true }),
        http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
        http.get('*/qul/english-wbw-translation.json', () =>
          HttpResponse.json({}),
        ),
      )

      renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
      await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
      await user.click(screen.getByRole('button', { name: 'Next word' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Unable to load the next word',
      )

      await user.click(screen.getByRole('button', { name: 'Next word' }))

      expect(await screen.findByText('Surah 2, aayah 1')).toBeVisible()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    },
  )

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

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=604')
    await user.click(await screen.findByRole('button', { name: 'النَّاسِ' }))

    expect(screen.getByRole('button', { name: 'Next word' })).toBeDisabled()
  })

  it('keeps word details closed on the original page when the next page arrives late', async () => {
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

  it('shows the previous page’s last word when moving back across pages', async () => {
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

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=2')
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

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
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

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
    await user.click(screen.getByRole('button', { name: 'Next word' }))
    await screen.findByText('Surah 2, aayah 1')

    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    expect(await screen.findByRole('button', { name: 'الم' })).toHaveFocus()
  })

  it('shows the next page’s first word when moving forward across pages', async () => {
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

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    await user.click(screen.getByRole('button', { name: 'Next word' }))

    expect(await screen.findByText('Alif Lam Meem')).toBeVisible()
    expect(
      screen.getByRole('dialog', { name: 'Word meaning' }),
    ).toHaveTextContent('الم')
    expect(window.location.search).toContain('page=2')
  })

  it('returns focus to the selected word after closing its details', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    const word = await screen.findByRole('button', { name: 'بِسۡمِ' })
    await user.click(word)

    await user.click(screen.getByRole('button', { name: 'Close word details' }))

    expect(
      screen.queryByRole('dialog', { name: 'Word meaning' }),
    ).not.toBeInTheDocument()
    expect(word).toHaveFocus()
  })

  it('keeps the selected Mushaf word accessible while its details are open', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')

    const word = await screen.findByRole('button', { name: 'بِسۡمِ' })

    await user.click(word)

    expect(
      screen.getByRole('dialog', { name: 'Word meaning' }),
    ).toHaveTextContent('بِسۡمِ')
    expect(screen.getByRole('button', { name: 'بِسۡمِ' })).toBe(word)
  })

  it('shows the selected word’s Surah, aayah and word position', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')

    await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

    expect(
      screen.getByRole('dialog', { name: 'Word meaning' }),
    ).toHaveTextContent('Surah 1, aayah 1 · Word 1')
  })
})
