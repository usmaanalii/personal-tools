import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { HttpResponse, http } from 'msw'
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
  openReadingSettings,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

describe('Vocabulary reader', () => {
  it('shows the default page layout in the menu without an edition picker despite a previous device choice', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
      localStorage.removeItem('quran-vocabulary-edition')
    })

    const path = '/personal-tools/quran-vocabulary-tracker/'
    const directory = `${import.meta.env.BASE_URL}qul/`
    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(`${directory}p1.woff2`, buildFontResponse),
      http.get(`${directory}p1.json`, () =>
        HttpResponse.json({
          page: 1,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: true,
              tokens: [{ glyph: 'ﭒ', ref: '1:1:2', text: 'ٱللَّهِ' }],
            },
          ],
        }),
      ),
    )

    localStorage.setItem('quran-vocabulary-edition', 'qul-1421h')
    renderAtPath(path)
    await screen.findByRole('button', { name: 'بِسۡمِ' })
    await user.click(screen.getByRole('button', { name: 'Show controls' }))
    expect(
      screen.queryByRole('button', { name: /Reading settings/ }),
    ).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Page menu' }))
    const menu = within(screen.getByRole('dialog', { name: 'Menu' }))
    await user.click(
      menu.getByRole('button', { name: 'Reading settings Strict Mushaf' }),
    )

    expect(
      menu.getByRole('button', { name: 'Strict Mushaf', pressed: true }),
    ).toBeVisible()
    expect(screen.queryByLabelText('Mushaf edition')).not.toBeInTheDocument()
  })

  it.each(['getItem', 'setItem'] as const)(
    'keeps page 1 readable after dismissing the hint when storage blocks %s',
    async (method) => {
      const user = userEvent.setup()
      mockPageFontAndGetRegistry()
      const blocked = vi
        .spyOn(Storage.prototype, method)
        .mockImplementation(() => {
          throw new DOMException('Storage unavailable', 'SecurityError')
        })

      onTestFinished(() => {
        blocked.mockRestore()
        vi.unstubAllGlobals()
        Reflect.deleteProperty(document, 'fonts')
      })

      server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

      renderAtPath('/personal-tools/quran-vocabulary-tracker/')
      await user.click(
        await screen.findByRole('button', { name: 'Dismiss word lookup hint' }),
      )

      expect(
        await screen.findByRole('region', { name: 'Page 1' }),
      ).toBeVisible()
      expect(
        screen.queryByRole('button', { name: 'Dismiss word lookup hint' }),
      ).not.toBeInTheDocument()
      expect(
        screen.getByText(/Reading preferences are unavailable/),
      ).toBeVisible()
    },
  )

  it('uses one Tab stop and keeps arrow key focus within the page’s words', async () => {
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
    )
    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    const page = within(await screen.findByRole('region', { name: 'Page 1' }))
    const first = page.getByRole('button', { name: 'بِسۡمِ' })
    const second = page.getByRole('button', { name: 'ٱللَّهِ' })
    first.focus()

    await user.keyboard('{ArrowLeft}')

    expect(second).toHaveFocus()

    await user.keyboard('{ArrowLeft}')

    expect(second).toHaveFocus()

    await user.tab()

    expect(
      screen.getByRole('button', { name: 'Dismiss word lookup hint' }),
    ).toHaveFocus()

    await user.tab({ shift: true })

    expect(second).toHaveFocus()

    await user.keyboard('{ArrowRight}')

    expect(first).toHaveFocus()

    await user.keyboard('{ArrowRight}')

    expect(first).toHaveFocus()
  })

  it('keeps Aayah text readable until retrying the Mushaf font succeeds', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(
      http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
      http.get(
        getQulAssetUrl('p1.woff2'),
        () => new HttpResponse(null, { status: 503 }),
      ),
    )
    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Page 1 could not be loaded.',
    )

    await user.click(screen.getByRole('button', { name: 'Read in Aayah view' }))

    const aayah = within(
      await screen.findByRole('region', { name: 'Aayah 1:1' }),
    )
    expect(aayah.getByRole('button', { name: 'بِسۡمِ' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Retry page' }))
    expect(
      await screen.findByText('The printed page is still unavailable.'),
    ).toBeVisible()
    expect(aayah.getByRole('button', { name: 'بِسۡمِ' })).toBeVisible()
    server.use(http.get(getQulAssetUrl('p1.woff2'), buildFontResponse))

    await user.click(screen.getByRole('button', { name: 'Retry page' }))

    expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()
  })

  it('groups the word lookup instructions and dismiss button in a named landmark', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary-tracker/')

    const hint = await screen.findByRole('complementary', {
      name: 'Word lookup hint',
    })

    expect(hint).toHaveTextContent('Tap a word for its meaning')
    expect(
      within(hint).getByRole('button', { name: 'Dismiss word lookup hint' }),
    ).toBeVisible()
  })

  it('keeps the word lookup hint dismissed when reopening the reader', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      localStorage.removeItem('quran-vocabulary-word-hint-dismissed')
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    const { unmount } = renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/',
    )

    await user.click(
      await screen.findByRole('button', { name: 'Dismiss word lookup hint' }),
    )
    unmount()

    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    await screen.findByRole('region', { name: 'Page 1' })

    expect(
      screen.queryByRole('button', { name: 'Dismiss word lookup hint' }),
    ).not.toBeInTheDocument()
  })

  it('groups Find and Vocabulary in page navigation when reading controls open', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    vi.stubEnv('VITE_QURAN_VOCABULARY_LEARNING', 'true')
    onTestFinished(() => {
      vi.unstubAllEnvs()
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')

    await user.click(
      await screen.findByRole('button', { name: 'Show controls' }),
    )

    const controls = within(
      screen.getByRole('region', { name: 'Reading controls' }),
    )
    const paging = within(
      screen.getByRole('navigation', { name: 'Page navigation' }),
    )

    expect(controls.getByRole('button', { name: 'Read' })).toBeVisible()
    const find = paging.getByRole('button', { name: 'Find' })

    expect(find).toBeVisible()
    expect(find).not.toHaveTextContent(/\S/)
    expect(paging.getByRole('link', { name: 'Vocabulary' })).toHaveTextContent(
      'Vocabulary',
    )
  })

  it('shows Home and Sign in when the reading controls open', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    await screen.findByRole('region', { name: 'Page 1' })

    await user.click(screen.getByRole('button', { name: 'Show controls' }))

    expect(screen.getByRole('link', { name: 'Home' })).toBeVisible()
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
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    const toggle = await screen.findByRole('button', {
      name: 'Show controls',
    })
    toggle.focus()

    await user.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: /^Read$/ })).toHaveFocus()
  })

  it('returns focus to Show controls when Escape closes the reading controls', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    const toggle = await screen.findByRole('button', {
      name: 'Show controls',
    })
    toggle.focus()
    await user.keyboard('{Enter}')

    await user.keyboard('{Escape}')

    expect(screen.getByRole('button', { name: 'Show controls' })).toHaveFocus()
  })

  it('keeps the same word open when switching between Aayah view and Mushaf', async () => {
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
    renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
    )
    await screen.findByText('In the name')
    await user.click(screen.getByRole('button', { name: 'Show controls' }))

    await user.click(screen.getByRole('button', { name: 'Aayah view' }))

    const aayah = await screen.findByRole('region', { name: 'Aayah 1:1' })
    expect(within(aayah).getByRole('button', { name: 'بِسۡمِ' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      within(screen.getByRole('dialog', { name: 'Word meaning' })).getByText(
        'In the name',
      ),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Show controls' }))
    await user.click(screen.getByRole('button', { name: 'Page view' }))

    expect(
      within(await screen.findByRole('region', { name: 'Page 1' })).getByRole(
        'button',
        { name: 'بِسۡمِ' },
      ),
    ).toBeVisible()
    expect(
      within(screen.getByRole('dialog', { name: 'Word meaning' })).getByText(
        'In the name',
      ),
    ).toBeVisible()
  })

  it('returns focus to the reading surface after closing page controls', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    await user.click(
      await screen.findByRole('button', { name: 'Show controls' }),
    )
    await openReadingSettings(user)

    await user.click(screen.getByRole('button', { name: 'Back to reading' }))

    expect(screen.getByRole('button', { name: 'Show controls' })).toHaveFocus()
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
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    await user.click(
      await screen.findByRole('button', { name: 'Show controls' }),
    )
    screen.getByRole('link', { name: 'Home' }).focus()

    fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))

    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show controls' })).toHaveFocus()
  })

  it('keeps page navigation visible after hiding controls', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    renderAtPath('/personal-tools/quran-vocabulary-tracker/')
    await screen.findByLabelText('Page 1')

    await user.click(screen.getByRole('button', { name: 'Show controls' }))

    expect(
      screen.getByRole('button', { name: 'Hide controls' }),
    ).toHaveAttribute('aria-expanded', 'true')

    await user.click(screen.getByRole('button', { name: 'Hide controls' }))

    expect(
      screen.getByRole('button', { name: 'Show controls' }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show controls' }))
    await openReadingSettings(user)

    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
  })

  it('shows the current page and navigation before opening controls', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')

    await screen.findByRole('region', { name: 'Page 1' })

    expect(screen.queryByRole('banner')).not.toBeInTheDocument()

    const footer = screen.getByRole('contentinfo')
    expect(
      within(footer).getByRole('button', { name: 'Page 1 / 604' }),
    ).toHaveTextContent('1 / 604')
    expect(
      within(footer).getByRole('button', { name: 'Next page' }),
    ).toBeVisible()
  })
})
