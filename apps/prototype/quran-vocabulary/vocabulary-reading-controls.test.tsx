import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { http } from 'msw'
import { server } from '../src/test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import userEvent from '@testing-library/user-event'
import {
  renderAtPath,
  resetVocabularyReader,
} from './test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

describe('Vocabulary reader', () => {
  it('reveals page navigation and puts sign-in behind More', async () => {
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
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'More' }))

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

    expect(screen.getByRole('link', { name: 'Browse chapters' })).toHaveFocus()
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
    await user.click(screen.getByRole('button', { name: 'More' }))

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
    await user.click(screen.getByRole('button', { name: 'More' }))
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
    await user.click(screen.getByRole('button', { name: 'More' }))

    expect(screen.getByRole('button', { name: 'Next page' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  it('shows the current page and navigation in a separate footer when controls are revealed', async () => {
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

    const footer = screen.getByRole('contentinfo')
    expect(
      within(footer).getByRole('button', { name: 'Page 1 of 604' }),
    ).toBeVisible()
    expect(
      within(footer).getByRole('button', { name: 'Next page' }),
    ).toBeVisible()
  })
})
