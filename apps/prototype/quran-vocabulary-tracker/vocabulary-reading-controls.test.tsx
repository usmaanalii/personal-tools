import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { HttpResponse, http } from 'msw'
import { server } from '../src/test-server'
import {
  buildOpeningVerse,
  buildVersePageFixture,
} from '../src/features/quran/quran-fixtures.test-data'
import {
  buildFontResponse,
  buildQulPageResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import userEvent from '@testing-library/user-event'
import { mockVocabularyPage } from './test-utils/vocabulary-learning'
import {
  openReadingSettings,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

describe('Vocabulary reader', () => {
  it('shows the translation, moves focus at both word limits and returns to the aayah number', async () => {
    const user = userEvent.setup()
    const { number, arabic, translation, words } = buildOpeningVerse()
    mockVocabularyPage({ meanings: {} })

    server.use(
      http.get(
        '*/functions/v1/quran-reader/v3/chapters/1/verses',
        ({ request }) => {
          const params = new URL(request.url).searchParams

          if (params.get('page') !== '1' || params.get('include') !== 'words')
            return new HttpResponse(null, { status: 400 })

          return HttpResponse.json(
            buildVersePageFixture(1, {
              verses: [{ number, arabic, translationHtml: translation, words }],
              translationName: 'Translator',
              nextPage: null,
            }),
          )
        },
      ),
    )

    renderAtPath('/personal-tools/quran-vocabulary-tracker/?page=1')
    const marker = await screen.findByRole('button', { name: 'Aayah 1:1' })

    await user.click(marker)

    const dialog = within(
      await screen.findByRole('dialog', { name: 'Aayah 1:1' }),
    )

    expect(await dialog.findByText(translation)).toBeVisible()
    expect(dialog.getByText('Translator')).toBeVisible()
    expect(dialog.getByRole('status')).toHaveTextContent('In (the) name')
    expect(dialog.getByRole('button', { name: 'Previous word' })).toBeDisabled()

    await user.click(dialog.getByRole('button', { name: /اللَّهِ/ }))

    expect(dialog.getByRole('status')).toHaveTextContent('of Allah')

    await user.click(dialog.getByRole('button', { name: 'Next word' }))

    expect(dialog.getByRole('status')).toHaveTextContent('the Most Gracious')

    await user.click(dialog.getByRole('button', { name: 'Next word' }))

    expect(dialog.getByRole('button', { name: 'Next word' })).toBeDisabled()
    expect(dialog.getByRole('button', { name: 'Previous word' })).toHaveFocus()

    await user.keyboard('{Enter}{Enter}{Enter}')

    expect(dialog.getByRole('button', { name: 'Next word' })).toHaveFocus()
    expect(dialog.getByRole('status')).toHaveTextContent('In (the) name')

    await user.keyboard('{Escape}')

    expect(marker).toHaveFocus()
  })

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
    'keeps page 1 readable and warns when storage blocks %s',
    async (method) => {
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

      expect(
        await screen.findByRole('region', { name: 'Page 1' }),
      ).toBeVisible()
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

    expect(screen.getByRole('button', { name: 'Next page' })).toHaveFocus()

    await user.tab({ shift: true })

    expect(second).toHaveFocus()

    await user.keyboard('{ArrowRight}')

    expect(first).toHaveFocus()

    await user.keyboard('{ArrowRight}')

    expect(first).toHaveFocus()
  })

  it('keeps plain text readable until retrying the Mushaf font succeeds', async () => {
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

    await user.click(screen.getByRole('button', { name: 'Read plain text' }))

    expect(
      await screen.findByText('You can keep reading the plain text.'),
    ).toBeVisible()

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

  it('opens the first page without a lookup banner or dismiss button', async () => {
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath('/personal-tools/quran-vocabulary-tracker/')

    await screen.findByRole('button', { name: 'بِسۡمِ' })

    expect(
      screen.queryByText(/Tap a word for its meaning/),
    ).not.toBeInTheDocument()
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

    const paging = within(
      screen.getByRole('navigation', { name: 'Page navigation' }),
    )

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

  it('focuses Close in the reading controls without a visible heading or Read button', async () => {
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

    const controls = within(
      screen.getByRole('region', { name: 'Reading controls' }),
    )

    expect(
      controls.getByRole('button', { name: 'Close reading controls' }),
    ).toHaveFocus()
    expect(controls.queryByText('Reading controls')).not.toBeInTheDocument()
    expect(
      controls.queryByRole('button', { name: 'Read' }),
    ).not.toBeInTheDocument()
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

  it('opens the printed page for an old aayah layout link and omits the layout switch', async () => {
    const user = userEvent.setup()
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(document, 'fonts')
    })

    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath(
      '/personal-tools/quran-vocabulary-tracker/?page=1&layout=aayah',
    )

    expect(await screen.findByRole('region', { name: 'Page 1' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Show controls' }))

    expect(screen.queryByText('Aayah view')).not.toBeInTheDocument()

    await openReadingSettings(user)

    expect(screen.getByText('Reading layout')).toBeVisible()
    expect(screen.queryByText('Reading view')).not.toBeInTheDocument()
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
