import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { http } from 'msw'
import { server } from '../test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
} from '../features/mushaf/mushaf.test-data'
import App from './app'

function renderAtPath(path: string) {
  window.history.pushState({}, '', path)
  render(<App />)
}

afterEach(() => window.history.pushState({}, '', '/'))

describe('Prototype navigation', () => {
  it('returns focus to the page menu when its close icon is activated', async () => {
    const user = userEvent.setup()
    renderAtPath(import.meta.env.BASE_URL)
    const menu = screen.getByRole('button', { name: 'Page menu' })
    await user.click(menu)
    const close = screen.getByRole('button', { name: 'Close' })

    expect(close).not.toHaveTextContent(/\S/)

    await user.click(close)

    expect(menu).toHaveFocus()
  })

  it('links guests from the prototype home menu to sign in', async () => {
    renderAtPath(import.meta.env.BASE_URL)
    await userEvent.click(screen.getByRole('button', { name: 'Page menu' }))

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}sign-in/`,
    )
  })

  it('links from the prototype home to the Study Library', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(screen.getByRole('link', { name: /Study Library/ })).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}study-library/`,
    )
  })

  it('links from the prototype home to the Recitation Book', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(
      screen.getByRole('link', { name: /Recitation Book/ }),
    ).toHaveAttribute('href', `${import.meta.env.BASE_URL}quran-hifz/`)
  })

  it('reveals Home and Sign in from the Recitation Book menu and returns focus on Escape', async () => {
    const user = userEvent.setup()
    renderAtPath(`${import.meta.env.BASE_URL}quran-hifz/`)
    const menu = await screen.findByRole('button', { name: 'Page menu' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()

    await user.click(menu)

    expect(menu).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Home' })).toBeVisible()
    const signIn = screen.getByRole('link', { name: 'Sign in' })
    expect(signIn).toBeVisible()
    signIn.focus()

    await user.keyboard('{Escape}')

    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveFocus()
    expect(
      screen.queryByRole('link', { name: 'Sign in' }),
    ).not.toBeInTheDocument()
  })

  it('returns to the Search Quran results from sign-in', () => {
    const results = `${import.meta.env.BASE_URL}quran-vocabulary/search/?q=peace&language=english&page=2`
    const search = new URLSearchParams({ returnTo: results })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to search' }),
    ).toHaveAttribute('href', results)
  })

  it('returns to the chapter browser from sign-in', () => {
    const chapters = `${import.meta.env.BASE_URL}quran-vocabulary/surahs/`
    const search = new URLSearchParams({ returnTo: chapters })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to page' }),
    ).toHaveAttribute('href', chapters)
  })

  it('links from sign-in back to the Recitation Book', () => {
    const book = `${import.meta.env.BASE_URL}quran-hifz/`
    const search = new URLSearchParams({ returnTo: book })

    renderAtPath(`${import.meta.env.BASE_URL}sign-in/?${search}`)

    expect(
      screen.getByRole('link', { name: 'Return to page' }),
    ).toHaveAttribute('href', book)
  })

  it('reveals Home and Sign in on a directly opened prototype page', async () => {
    renderAtPath(`${import.meta.env.BASE_URL}quran-data-coverage/`)

    expect(screen.getByRole('status')).toHaveTextContent('Loading coverage…')
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      import.meta.env.BASE_URL,
    )
    const menu = await screen.findByRole('button', { name: 'Page menu' })

    await userEvent.click(menu)

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      import.meta.env.BASE_URL,
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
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

  it('shows Google, a visible email field and a way home on the dedicated sign-in screen', () => {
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

  it('offers sign-out and the enabled deletion action in Profile configuration', () => {
    const label = 'reader@example.test'
    window.history.pushState({}, '', `${import.meta.env.BASE_URL}profile/`)
    render(
      <App
        auth={{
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
        }}
      />,
    )

    const configuration = screen.getByRole('region', {
      name: 'Account configuration',
    })

    expect(screen.getByText(label)).toBeVisible()
    expect(
      within(configuration).getByRole('button', { name: 'Sign out' }),
    ).toBeVisible()
    expect(
      within(configuration).getByRole('button', { name: 'Delete account' }),
    ).toBeVisible()
  })

  it('announces that Profile is loading while the account session is unresolved', () => {
    window.history.pushState({}, '', `${import.meta.env.BASE_URL}profile/`)
    render(<App authLoading />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading profile…')
    expect(
      screen.queryByRole('link', { name: 'Continue to sign in' }),
    ).not.toBeInTheDocument()
  })

  it('links to the privacy policy and terms of use', () => {
    vi.stubEnv('VITE_PROTOTYPE_POLICY_EFFECTIVE_DATE', '2026-12-09')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })

    renderAtPath(import.meta.env.BASE_URL)

    expect(
      screen.getByRole('link', { name: 'Privacy Policy' }),
    ).toHaveAttribute('href', `${import.meta.env.BASE_URL}privacy/`)
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}terms/`,
    )
  })

  it('shows the Quran reader page menu while loading and reveals its account links', async () => {
    renderAtPath('/personal-tools/quran/')

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading Quran reader…',
    )
    expect(screen.getByRole('heading', { name: 'Quran reader' })).toBeVisible()
    expect(
      screen.getByRole('region', { name: 'Current chapter' }),
    ).toHaveAttribute('aria-busy', 'true')

    expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
    expect(
      await screen.findByRole('heading', { name: 'Al-Fātiḥah' }),
    ).toBeVisible()
    expect(screen.queryByText('Loading Quran reader…')).not.toBeInTheDocument()
    const controls = screen.getByRole('navigation', { name: 'Reader controls' })

    await userEvent.click(
      within(controls).getByRole('button', { name: 'Page menu' }),
    )

    expect(screen.getByRole('link', { name: 'Home' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  it('offers Profile with the current reader’s initial and no inline sign-out action', async () => {
    window.history.pushState({}, '', `${import.meta.env.BASE_URL}quran/`)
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

    await screen.findByRole('heading', { name: 'Al-Fātiḥah' })
    await userEvent.click(screen.getByRole('button', { name: 'Page menu' }))

    const profile = screen.getByRole('link', { name: 'Profile' })
    expect(within(profile).getByText('R')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Sign out' }),
    ).not.toBeInTheDocument()
  })

  it('groups five prototypes separately from coverage and Storybook', () => {
    renderAtPath(import.meta.env.BASE_URL)

    const destinations = (name: string) =>
      within(screen.getByRole('navigation', { name }))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))

    expect(destinations('Prototypes')).toEqual(
      [
        'mushaf/',
        'quran/',
        'quran-vocabulary/',
        'quran-hifz/',
        'study-library/',
      ].map((path) => import.meta.env.BASE_URL + path),
    )
    expect(destinations('Developer tools')).toEqual([
      `${import.meta.env.BASE_URL}quran-data-coverage/`,
      `${import.meta.env.BASE_URL}storybook/`,
    ])
  })

  it.each([
    ['quran-vocabulary/?page=42', 'Return to reader'],
    ['https://elsewhere.example/', 'Back to prototypes'],
  ])('offers the expected return link for %s', (target, name) => {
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
      returnTo: `${base}quran-vocabulary/library/`,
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

  it('shows the selected Arabic word and its return link during vocabulary sign-in', async () => {
    const base = import.meta.env.BASE_URL
    const returnTo = `${base}quran-vocabulary/?page=1&view=word&word=1%3A1%3A1`
    server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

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
  })

  it('shows the submitted address and lets the reader change it after requesting a sign-in link', async () => {
    const user = userEvent.setup()
    const base = import.meta.env.BASE_URL
    const returnTo = `${base}quran-vocabulary/?page=1&view=word&word=1%3A1%3A1`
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
    const returnTo = `${base}quran-vocabulary/library/`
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
    const target = `${base}quran-vocabulary/?page=50&start=3:1:1&extra=ignored`
    const params = new URLSearchParams({ returnTo: target })

    renderAtPath(`${base}sign-in/?${params}`)

    expect(
      screen.getByRole('link', { name: 'Return to reader' }),
    ).toHaveAttribute(
      'href',
      `${base}quran-vocabulary/?page=50&start=3%3A1%3A1`,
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

  it('reveals the shared sign-in link over directly opened policy HTML', async () => {
    const base = import.meta.env.BASE_URL
    const params = new URLSearchParams({ returnTo: `${base}privacy/` })

    renderAtPath(`${base}privacy/index.html`)
    await userEvent.click(screen.getByRole('button', { name: 'Page menu' }))

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `${base}sign-in/?${params}`,
    )
    expect(screen.queryByRole('main')).not.toBeInTheDocument()
  })

  it('links to the Mushaf Reader', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(screen.getByRole('link', { name: /Mushaf Reader/ })).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}mushaf/`,
    )
  })

  it('links to the Qur’an data coverage page and renders it at that path', async () => {
    renderAtPath(import.meta.env.BASE_URL)
    const destination = screen.getByRole('link', {
      name: /Qur’an data coverage/i,
    })

    const href = destination.getAttribute('href')

    expect(href).toBe(`${import.meta.env.BASE_URL}quran-data-coverage/`)

    window.history.pushState({}, '', href)
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: 'Qur’an data coverage' }),
    ).toBeVisible()
  })
})
