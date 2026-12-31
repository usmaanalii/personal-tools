import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import App from './app'
import { renderAtPath } from './test-utils/render-at-path'
import { buildSwitchableReaderAuth } from '../../quran-vocabulary-tracker/test-utils/vocabulary-learning'

afterEach(() => window.history.pushState({}, '', '/'))

describe('Prototype navigation', () => {
  it('keeps the opening screen until reading settings fail, then offers Retry', async () => {
    const { auth } = buildSwitchableReaderAuth()

    const { container } = renderAtPath(
      `${import.meta.env.BASE_URL}mushaf-reader/`,
      {
        ...auth,
        reading: {
          async load() {
            throw new Error('Offline')
          },
          save: vi.fn(),
        },
      },
    )

    expect(container).toBeEmptyDOMElement()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load reading settings.',
    )
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible()
  })

  it('shows the Prototypes heading without a separate Personal Tools label', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Prototypes' }),
    ).toBeVisible()
    expect(screen.queryByText(/^personal tools$/i)).not.toBeInTheDocument()
  })

  it('opens Hifdh Companion from Prototypes with Al-Ikhlas selected', async () => {
    renderAtPath(import.meta.env.BASE_URL)
    const group = screen.getByRole('navigation', { name: 'Prototypes' })
    const link = within(group).getByRole('link', { name: /Hifdh Companion/ })

    window.history.pushState({}, '', link.getAttribute('href'))
    render(<App />)
    await act(() => vi.dynamicImportSettled())

    expect(
      await screen.findByRole('button', { name: /Al-Ikhlas.*Page 604/ }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Prepare offline' }),
    ).toBeVisible()
  })

  it('lists DigitalKhatt under Technology investigations on the home page', () => {
    renderAtPath(import.meta.env.BASE_URL)

    const lab = screen.getByRole('navigation', {
      name: 'Technology investigations',
    })

    expect(
      within(lab).getByRole('link', { name: /DigitalKhatt/ }),
    ).toHaveAttribute('href', `${import.meta.env.BASE_URL}digitalkhatt/`)
  })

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

  it('links from the prototype home to Quran Questions & Recall', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(
      screen.getByRole('link', { name: /Quran Questions & Recall/ }),
    ).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}quran-questions-recall/`,
    )
  })

  it('links from the prototype home to Hifz Revision Planner', () => {
    renderAtPath(import.meta.env.BASE_URL)

    expect(
      screen.getByRole('link', { name: /^Hifz Revision Planner/ }),
    ).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}hifz-revision-planner/`,
    )
  })

  it('opens Hifz Revision Planner, reveals Home and Sign in and returns focus on Escape', async () => {
    const user = userEvent.setup()

    renderAtPath(`${import.meta.env.BASE_URL}hifz-revision-planner/`)

    await act(() => vi.dynamicImportSettled())

    expect(
      await screen.findByRole('navigation', { name: 'Hifz Revision Planner' }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Hifz Revision Planner' }),
    ).toBeVisible()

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

  it('offers Home and Sign in only in the menu once Coverage opens', async () => {
    renderAtPath(`${import.meta.env.BASE_URL}quran-word-root-coverage/`)

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    const menu = await screen.findByRole('button', { name: 'Page menu' })
    await userEvent.click(menu)

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      import.meta.env.BASE_URL,
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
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

  it('opens the word investigation at the previous reader address with account links and a search example', async () => {
    renderAtPath('/personal-tools/quran-translation-grammar/')

    expect(
      screen.queryByRole('heading', { name: 'Quran Word Sources' }),
    ).not.toBeInTheDocument()

    await act(() => vi.dynamicImportSettled())

    expect(
      screen.getByRole('heading', { name: 'Quran Word Sources' }),
    ).toBeVisible()
    expect(screen.getByText('Tech investigation')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Page menu' })).toBeVisible()
    expect(await screen.findByRole('button', { name: 'Try بسم' })).toBeVisible()
    expect(
      screen.queryByRole('navigation', { name: 'Reader controls' }),
    ).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Page menu' }))

    expect(screen.getByRole('link', { name: 'Home' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  it('keeps Home, Profile and Review flags in the signed-in Word Sources menu without the QUL shortcut', async () => {
    const { auth } = buildSwitchableReaderAuth()
    renderAtPath('/personal-tools/quran-translation-grammar/', auth)
    await screen.findByRole('textbox', { name: 'Arabic word' })

    await userEvent.click(screen.getByRole('button', { name: 'Page menu' }))

    const menu = within(screen.getByRole('dialog', { name: 'Menu' }))
    expect(menu.getByRole('button', { name: 'Review flags' })).toBeVisible()
    expect(menu.getByRole('link', { name: 'Home' })).toBeVisible()
    expect(menu.getByRole('link', { name: 'Profile' })).toBeVisible()
    expect(menu.queryByRole('link', { name: /QUL/ })).toBeNull()
  })

  it('groups Word Sources, both explorers and Coverage under Technology investigations and keeps the study tools under Prototypes', () => {
    renderAtPath(import.meta.env.BASE_URL)

    const prototypes = within(
      screen.getByRole('navigation', { name: 'Prototypes' }),
    )

    const investigations = within(
      screen.getByRole('navigation', { name: 'Technology investigations' }),
    )

    expect(
      investigations.getByRole('link', { name: /Quran\.com Explorer/ }),
    ).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}quran-com-content-explorer/`,
    )
    expect(
      investigations.getByRole('link', { name: /Quran Word Sources/ }),
    ).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}quran-translation-grammar/`,
    )
    expect(
      investigations.getByRole('link', { name: /QUL Explorer/ }),
    ).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}qul-resource-browser/`,
    )
    expect(
      investigations.getByRole('link', { name: /Quran Word & Root Coverage/ }),
    ).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}quran-word-root-coverage/`,
    )
    expect(
      prototypes.getAllByRole('link').map((link) => link.getAttribute('href')),
    ).toEqual(
      [
        'mushaf-reader/',
        'quran-vocabulary-tracker/',
        'hifdh-companion/',
        'hifz-revision-planner/',
        'recitation-library/',
        'quran-questions-recall/',
      ].map((path) => import.meta.env.BASE_URL + path),
    )
  })

  it('links to the Next.js connection lab on Vercel under Platform experiments', () => {
    renderAtPath(import.meta.env.BASE_URL)

    const experiments = screen.getByRole('navigation', {
      name: 'Platform experiments',
    })

    expect(
      within(experiments).getByRole('heading', {
        name: 'Platform experiments',
      }),
    ).toBeVisible()
    expect(
      within(experiments).getByRole('link', {
        name: /Next\.js connection lab/,
      }),
    ).toHaveAttribute('href', 'https://next-vercel-supabase-app.vercel.app/')
  })

  it('links to Storybook and API documentation under Developer resources instead of Developer tools', () => {
    renderAtPath(import.meta.env.BASE_URL)

    const resources = within(
      screen.getByRole('navigation', { name: 'Developer resources' }),
    )

    expect(
      resources.getByRole('heading', { name: 'Developer resources' }),
    ).toBeVisible()
    expect(resources.getByRole('link', { name: /Storybook/ })).toHaveAttribute(
      'href',
      `${import.meta.env.BASE_URL}storybook/`,
    )
    expect(
      resources.getByRole('link', { name: /API documentation/ }),
    ).toHaveAttribute('href', `${import.meta.env.BASE_URL}api-docs/`)
    expect(
      screen.queryByRole('heading', { name: 'Developer tools' }),
    ).not.toBeInTheDocument()
  })

  it('links to Sign in from a directly opened policy page', async () => {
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
      `${import.meta.env.BASE_URL}mushaf-reader/`,
    )
  })

  it('links to blank Mushaf practice and opens Al-Ikhlas on page 604', async () => {
    renderAtPath(import.meta.env.BASE_URL)
    const group = screen.getByRole('navigation', {
      name: 'Technology investigations',
    })
    const link = within(group).getByRole('link', { name: /Tilawa Lab/ })

    expect(group).toHaveTextContent('Recite from memory')

    window.history.pushState({}, '', link.getAttribute('href'))
    render(<App />)
    await act(() => vi.dynamicImportSettled())

    expect(
      await screen.findByRole('button', { name: /Al-Ikhlas.*Page 604/ }),
    ).toBeVisible()
  })

  it('links to the Quran Word & Root Coverage page and renders it at that path', async () => {
    renderAtPath(import.meta.env.BASE_URL)
    const destination = screen.getByRole('link', {
      name: /Quran Word & Root Coverage/i,
    })

    const href = destination.getAttribute('href')

    expect(href).toBe(`${import.meta.env.BASE_URL}quran-word-root-coverage/`)

    window.history.pushState({}, '', href)
    render(<App />)

    expect(
      await screen.findByRole('heading', {
        name: 'Quran Word & Root Coverage',
      }),
    ).toBeVisible()
  })
})
