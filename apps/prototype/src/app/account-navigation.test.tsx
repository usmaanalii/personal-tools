import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { http } from 'msw'
import { server } from '../test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../features/mushaf/mushaf.test-data'
import App from './app'
import { renderAtPath } from './test-utils/render-at-path'

afterEach(() => window.history.pushState({}, '', '/'))

describe('Prototype navigation', () => {
  it('returns from sign in to the selected recitation without unrelated parameters', () => {
    const base = import.meta.env.BASE_URL
    const target = `${base}recitation-library/?ref=2%3A255`
    const search = new URLSearchParams({ returnTo: `${target}&other=1` })

    renderAtPath(`${base}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to recitations' }),
    ).toHaveAttribute('href', target)
  })

  it('offers guest sign-in through the study menu with a return link to the page', async () => {
    const user = userEvent.setup()
    const base = import.meta.env.BASE_URL
    const path = `${base}quran-questions-recall/?page=1`
    mockPageFontAndGetRegistry()
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

    renderAtPath(`${path}&source=qul-1421h`)
    await act(() => vi.dynamicImportSettled())

    await screen.findByRole('region', { name: 'Page 1' })
    expect(
      screen.queryByRole('link', { name: /Sign in/ }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Page menu' }))

    const link = screen.getByRole('link', { name: 'Sign in' })

    expect(link).toHaveAttribute(
      'href',
      `${base}sign-in/?${new URLSearchParams({ returnTo: path })}`,
    )
  })

  it('links from sign-in back to the page number in a legacy study link', () => {
    const returnTo = `${import.meta.env.BASE_URL}quran-questions-recall/?page=121&source=qul-1405h`
    const search = new URLSearchParams({ returnTo })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to reader' }),
    ).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}quran-questions-recall/?page=121`,
    )
  })

  it('links from sign-in back to the Search Quran results', () => {
    const results = `${import.meta.env.BASE_URL}quran-vocabulary-tracker/search/?q=peace&language=english&page=2`
    const search = new URLSearchParams({ returnTo: results })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to search' }),
    ).toHaveAttribute('href', results)
  })

  it('links from sign-in back to the chapter browser', () => {
    const chapters = `${import.meta.env.BASE_URL}quran-vocabulary-tracker/surahs/`
    const search = new URLSearchParams({ returnTo: chapters })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to page' }),
    ).toHaveAttribute('href', chapters)
  })

  it('links from sign-in back to Hifdh Companion', () => {
    const companion = `${import.meta.env.BASE_URL}hifdh-companion/`
    const search = new URLSearchParams({ returnTo: companion })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to page' }),
    ).toHaveAttribute('href', companion)
  })

  it('keeps only the linked Study question when returning to the planner from sign-in', () => {
    const base = import.meta.env.BASE_URL
    const target = `${base}hifz-revision-planner/?question=${crypto.randomUUID()}`
    const search = new URLSearchParams({ returnTo: `${target}&note=private` })

    renderAtPath(`${base}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to page' }),
    ).toHaveAttribute('href', target)
  })

  it('links from sign-in back to Hifz Revision Planner', () => {
    const book = `${import.meta.env.BASE_URL}hifz-revision-planner/`
    const search = new URLSearchParams({ returnTo: book })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to page' }),
    ).toHaveAttribute('href', book)
  })

  it('explains when sign-in is unavailable and offers a way home', () => {
    renderAtPath(`${import.meta.env.BASE_URL}sign-in/`)

    expect(screen.getByRole('status')).toHaveTextContent(
      'Sign-in is currently unavailable.',
    )
    expect(
      screen.getByRole('link', { name: 'Back to prototypes' }),
    ).toBeVisible()
  })

  it('shows Google and email sign-in with a link back to Prototypes', () => {
    window.history.pushState({}, '', `${import.meta.env.BASE_URL}sign-in/`)
    render(
      <App
        auth={{
          observeSession: (listener) => {
            listener({ status: 'guest' })
            return () => {}
          },
          signIn: async () => {},
          signOut: async () => {},
          requestEmailLink: async () => 'accepted',
        }}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Sign in with Google' }),
    ).toBeVisible()
    expect(screen.getByRole('textbox', { name: /email/i })).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Back to prototypes' }),
    ).toHaveAttribute('href', import.meta.env.BASE_URL)
  })

  it('moves focus from Return to reader to Sign out on Tab in Profile', async () => {
    const user = userEvent.setup()
    const label = 'reader@example.test'
    const reader = `${import.meta.env.BASE_URL}mushaf-reader/?page=19`
    const search = new URLSearchParams({ returnTo: reader })

    renderAtPath(`${import.meta.env.BASE_URL}profile/?${search}`, {
      observeSession(listener) {
        listener({
          status: 'authenticated',
          identity: { id: 'reader', label },
        })

        return () => {}
      },
      signIn: async () => {},
      signOut: async () => {},
      deletion: {
        begin: async () => ({ status: 'sent', intent: 'intent' }),
        confirm: async () => 'deleted',
        cancel: async () => 'cancelled',
      },
    })

    const back = screen.getByRole('link', { name: 'Return to reader' })
    back.focus()

    await user.tab()

    const account = within(screen.getByRole('region', { name: 'Account' }))

    expect(back).toHaveAttribute('href', reader)
    expect(screen.getByText(label)).toBeVisible()
    expect(account.getByRole('button', { name: 'Sign out' })).toHaveFocus()
    expect(
      account.getByRole('button', { name: 'Delete account' }),
    ).toBeVisible()
  })

  it.each(['profile', 'sign-in', 'mushaf-reader', 'quran-translation-grammar'])(
    'leaves the opening screen in place while %s waits for the account',
    async (route) => {
      window.history.pushState({}, '', `${import.meta.env.BASE_URL}${route}/`)

      const { container } = render(<App authLoading />)
      await act(() => vi.dynamicImportSettled())

      expect(container).toBeEmptyDOMElement()
    },
  )

  it('shows the reader’s initial in the Profile link', async () => {
    window.history.pushState(
      {},
      '',
      `${import.meta.env.BASE_URL}quran-translation-grammar/`,
    )
    render(
      <App
        auth={{
          observeSession(listener) {
            listener({
              status: 'authenticated',
              identity: { id: 'reader', label: 'reader@example.test' },
            })
            return () => {}
          },
          signIn: async () => {},
          signOut: async () => {},
        }}
      />,
    )

    await screen.findByRole('textbox', { name: 'Arabic word' })
    await userEvent.click(screen.getByRole('button', { name: 'Page menu' }))

    const profile = screen.getByRole('link', { name: 'Profile' })
    expect(within(profile).getByText('R')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Sign out' }),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['quran-vocabulary-tracker/?page=42', 'Return to reader'],
    ['quran-com-content-explorer/?page=19', 'Return to reader'],
    ['digitalkhatt/?page=3', 'Return to reader'],
    ['https://elsewhere.example/', 'Back to prototypes'],
  ])('links back from sign-in for %s using “%s”', (target, name) => {
    const base = import.meta.env.BASE_URL
    const returnTo = target.startsWith('https:') ? target : `${base}${target}`
    const params = new URLSearchParams({ returnTo })

    renderAtPath(`${base}sign-in/?${params}`)

    expect(screen.getByRole('link', { name })).toHaveAttribute(
      'href',
      name === 'Return to reader' ? returnTo : base,
    )
  })

  it('offers Home without a second sign-in link in the vocabulary account menu', async () => {
    const base = import.meta.env.BASE_URL
    const params = new URLSearchParams({
      returnTo: `${base}quran-vocabulary-tracker/library/`,
    })
    renderAtPath(`${base}sign-in/?${params}`)

    await userEvent.click(screen.getByRole('button', { name: 'Page menu' }))

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      base,
    )
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()
  })

  it.each(['previous device choice', 'new device'])(
    'shows the selected Arabic word and its return link during vocabulary sign-in for %s',
    async (device) => {
      const base = import.meta.env.BASE_URL
      const returnTo = `${base}quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1`
      if (device === 'previous device choice')
        localStorage.setItem('quran-vocabulary-edition', 'qul-1421h')

      onTestFinished(() => localStorage.removeItem('quran-vocabulary-edition'))
      server.use(http.get(`${base}qul-1405h/p1.json`, buildQulPageResponse))

      renderAtPath(`${base}sign-in/?${new URLSearchParams({ returnTo })}`)

      expect(
        await screen.findByRole('heading', { name: 'Sign in to track words' }),
      ).toBeVisible()
      expect(await screen.findByText('بِسۡمِ')).toBeVisible()
      expect(
        await screen.findByText('Al-Fātiḥah', { exact: false }),
      ).toHaveTextContent('Al-Fātiḥah · 1:1')
      expect(
        screen.getByRole('link', { name: 'Back to the word' }),
      ).toHaveAttribute('href', returnTo)
    },
  )

  it('shows the submitted address and lets the reader change it after requesting a sign-in link', async () => {
    const user = userEvent.setup()
    const base = import.meta.env.BASE_URL
    const returnTo = `${base}quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1`
    const address = 'reader@example.test'
    const requestEmailLink = vi.fn(async () => 'accepted' as const)
    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
    window.history.pushState(
      {},
      '',
      `${base}sign-in/?${new URLSearchParams({ returnTo })}`,
    )
    render(
      <App
        auth={{
          observeSession(listener) {
            listener({ status: 'guest' })
            return () => {}
          },
          signIn: async () => {},
          signOut: async () => {},
          requestEmailLink,
        }}
      />,
    )

    await user.type(
      screen.getByRole('textbox', { name: 'Email address' }),
      address,
    )
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

    expect(
      await screen.findByRole('heading', { name: 'Check your email' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('heading', { name: 'Sign in to track words' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Sign in with Google' }),
    ).not.toBeInTheDocument()
    expect(await screen.findByText('بِسۡمِ')).toBeVisible()
    expect(screen.getByText(address)).toBeVisible()
    expect(requestEmailLink).toHaveBeenCalledExactlyOnceWith(address)

    await user.click(screen.getByRole('button', { name: 'Change email' }))

    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveFocus()
  })

  it('keeps an invalid email address in place and explains what to fix', async () => {
    const user = userEvent.setup()
    const base = import.meta.env.BASE_URL
    const returnTo = `${base}quran-vocabulary-tracker/library/`
    const requestEmailLink = vi.fn(async () => 'accepted' as const)
    window.history.pushState(
      {},
      '',
      `${base}sign-in/?${new URLSearchParams({ returnTo })}`,
    )
    render(
      <App
        auth={{
          observeSession(listener) {
            listener({ status: 'guest' })
            return () => {}
          },
          signIn: async () => {},
          signOut: async () => {},
          requestEmailLink,
        }}
      />,
    )
    const email = screen.getByRole('textbox', { name: 'Email address' })

    await user.type(email, 'reader@')
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a valid email address.',
    )
    expect(email).toHaveValue('reader@')
    expect(email).toHaveFocus()
    expect(requestEmailLink).not.toHaveBeenCalled()
  })

  it('links back to the selected vocabulary chapter start and page without unrelated parameters', () => {
    const base = import.meta.env.BASE_URL
    const target = `${base}quran-vocabulary-tracker/?page=50&start=3:1:1&extra=ignored`
    const params = new URLSearchParams({ returnTo: target })

    renderAtPath(`${base}sign-in/?${params}`)

    expect(
      screen.getByRole('link', { name: 'Return to reader' }),
    ).toHaveAttribute(
      'href',
      `${base}quran-vocabulary-tracker/?page=50&start=3%3A1%3A1`,
    )
  })

  it('links back to Privacy Policy from the account screen', () => {
    const base = import.meta.env.BASE_URL
    const params = new URLSearchParams({
      returnTo: `${base}privacy/?ignored=1`,
    })

    renderAtPath(`${base}sign-in/?${params}`)

    expect(
      screen.getByRole('link', { name: 'Return to page' }),
    ).toHaveAttribute('href', `${base}privacy/`)
  })
})
