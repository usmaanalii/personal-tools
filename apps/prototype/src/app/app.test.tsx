import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import App from './app'

function renderAtPath(path: string) {
  window.history.pushState({}, '', path)
  render(<App />)
}

afterEach(() => window.history.pushState({}, '', '/'))

describe('Prototype navigation', () => {
  it('links guests from the prototype home to sign in', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}sign-in/`,
    )
  })

  it('shows the default account toolbar on a directly opened prototype page', async () => {
    renderAtPath(`${import.meta.env.BASE_URL}supabase/`)

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading Supabase demo…',
    )
    await screen.findByRole('heading', { name: 'Quran chapters from Supabase' })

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

  it('opens the dedicated sign-in screen with Google, email and a way home', async () => {
    const user = userEvent.setup()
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

    await user.click(screen.getByRole('button', { name: 'Sign in with email' }))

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

  it('keeps Home and Sign in available as the Quran reader loads', async () => {
    renderAtPath('/personal-tools/quran/')

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading Quran reader…',
    )
    expect(screen.getByRole('heading', { name: 'Quran reader' })).toBeVisible()
    expect(
      screen.getByRole('region', { name: 'Current chapter' }),
    ).toHaveAttribute('aria-busy', 'true')

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      import.meta.env.BASE_URL,
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
    expect(
      await screen.findByRole('heading', { name: 'Al-Fātiḥah' }),
    ).toBeVisible()
    expect(screen.queryByText('Loading Quran reader…')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  it('offers Profile from the Quran reader without inline account actions', async () => {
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

    expect(screen.getByRole('link', { name: 'Profile' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Sign out' }),
    ).not.toBeInTheDocument()
  })

  it('offers separate destinations for the Quran reader and Supabase demo', () => {
    renderAtPath('/')

    expect(screen.getByRole('heading', { name: 'Prototypes' })).toBeVisible()
    expect(
      screen.getByRole('link', { name: /Quran reader/i }).getAttribute('href'),
    ).toMatch(/quran\/$/)
    expect(
      screen
        .getByRole('link', { name: /Supabase API demo/i })
        .getAttribute('href'),
    ).toMatch(/supabase\/$/)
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

  it('links back to vocabulary page 42 with only the page parameter', () => {
    const base = import.meta.env.BASE_URL
    const target = `${base}quran-vocabulary/?page=42&extra=ignored`
    const params = new URLSearchParams({ returnTo: target })

    renderAtPath(`${base}sign-in/?${params}`)

    expect(
      screen.getByRole('link', { name: 'Return to reader' }),
    ).toHaveAttribute('href', `${base}quran-vocabulary/?page=42`)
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

  it('shows only the shared shell when the policy HTML is opened directly', () => {
    const base = import.meta.env.BASE_URL
    const params = new URLSearchParams({ returnTo: `${base}privacy/` })

    renderAtPath(`${base}privacy/index.html`)

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `${base}sign-in/?${params}`,
    )
    expect(screen.queryByRole('main')).not.toBeInTheDocument()
  })

  it('links to the Mushaf layout without a separate Quran.com lab link', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(
      screen.getByRole('link', { name: /Mushaf layout lab/ }),
    ).toHaveAttribute('href', `${import.meta.env.BASE_URL}mushaf/`)
    expect(
      screen.queryByRole('link', { name: /Quran.com Mushaf lab/ }),
    ).toBeNull()
  })

  it('links to the word availability page and renders it at that path', async () => {
    renderAtPath('/')
    const destination = screen.getByRole('link', {
      name: /Quran word availability/i,
    })

    const href = destination.getAttribute('href')

    expect(href).toBe(`${import.meta.env.BASE_URL}quran-word-availability/`)

    window.history.pushState({}, '', href)
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: 'Quran word availability' }),
    ).toBeVisible()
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
