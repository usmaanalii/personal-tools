import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { fireEvent, screen, within } from '@testing-library/react'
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
  it('opens the entered page and returns focus to its page number', async () => {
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

  it('opens the first Mushaf page with the reader heading in the main landmark', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary/')

    expect(
      await screen.findByRole('region', { name: 'Mushaf page 1' }),
    ).toBeVisible()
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

  it('disables Previous page on the first page', async () => {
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
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
    )

    renderAtPath('/personal-tools/quran-vocabulary/?page=2')
    await screen.findByLabelText('Mushaf page 2')

    await user.click(screen.getByRole('button', { name: 'Show controls' }))
    await user.click(screen.getByRole('button', { name: 'Previous page' }))

    expect(await screen.findByLabelText('Mushaf page 1')).toBeVisible()
    expect(window.location.search).toContain('page=1')
  })

  it('disables Next page on the last page', async () => {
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

  it('opens the next Mushaf page and saves the new reading position', async () => {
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
    )

    renderAtPath('/personal-tools/quran-vocabulary/')
    await screen.findByLabelText('Mushaf page 1')

    await user.click(screen.getByRole('button', { name: 'Show controls' }))
    await user.click(screen.getByRole('button', { name: 'Next page' }))

    expect(await screen.findByLabelText('Mushaf page 2')).toBeVisible()
    expect(window.location.search).toContain('page=2')
    expect(localStorage.getItem('quran-vocabulary-page')).toBe('2')
  })

  it('opens the Mushaf page in the link', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
      http.get(getQulAssetUrl('p2.json'), buildSecondPageResponse),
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
})
