import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import App from '../src/app/app'
import {
  createAuthenticatedSession,
  type Auth,
  type EmailLinkAuth,
  type Session,
} from '@scratch-pages/auth'
import type { CallbackResult } from '../src/app/auth-callback'
import { createSupabaseAuth } from '../src/app/supabase-auth'
import { server, chapterCatalogueEndpoint } from '../src/test-server'

function renderWithSession(
  initial: Session,
  {
    signIn = vi.fn(async () => {}),
    callback,
    signOut,
    requestEmailLink,
    path = '/sign-in/',
  }: {
    signIn?: Auth['signIn']
    callback?: Promise<CallbackResult>
    signOut?: Auth['signOut']
    requestEmailLink?: EmailLinkAuth['requestEmailLink']
    path?:
      | '/sign-in/'
      | `/sign-in/?${string}`
      | '/profile/'
      | '/quran-translation-grammar/'
  } = {},
) {
  const listeners = new Set<(session: Session) => void>()
  const publish = (session: Session) =>
    listeners.forEach((listener) => {
      listener(session)
    })
  const user = userEvent.setup()
  window.history.pushState({}, '', path)
  render(
    <App
      auth={{
        callback,
        requestEmailLink,
        observeSession(listener) {
          listeners.add(listener)
          listener(initial)
          return () => {
            listeners.delete(listener)
          }
        },
        signIn,
        signOut: signOut ?? (async () => publish({ status: 'guest' })),
      }}
    />,
  )
  return { user, signIn, publish }
}

afterEach(() => {
  window.history.replaceState({}, '', '/')
  localStorage.clear()
})

it('starts Google sign-in from the dedicated sign-in page', async () => {
  const signIn = vi.fn(async () => {})
  const { user } = renderWithSession({ status: 'guest' }, { signIn })
  await user.click(screen.getByRole('button', { name: 'Sign in with Google' }))

  expect(signIn).toHaveBeenCalledOnce()
})

it('says “if a link can be sent” after an email sign-in request', async () => {
  const requestEmailLink = vi
    .fn<EmailLinkAuth['requestEmailLink']>()
    .mockResolvedValue('accepted')
  const { user } = renderWithSession({ status: 'guest' }, { requestEmailLink })
  await user.type(
    screen.getByRole('textbox', { name: 'Email address' }),
    'reader@example.test',
  )
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(requestEmailLink).toHaveBeenCalledExactlyOnceWith(
    'reader@example.test',
  )
  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
})

it('clears the Google error when the reader requests a sign-in link by email', async () => {
  const { user } = renderWithSession(
    { status: 'guest' },
    {
      signIn: vi.fn<Auth['signIn']>().mockRejectedValue(new Error('Offline')),
      requestEmailLink: async () => 'accepted',
    },
  )

  await user.click(screen.getByRole('button', { name: 'Sign in with Google' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not start sign-in',
  )

  await user.type(
    screen.getByRole('textbox', { name: 'Email address' }),
    'reader@example.test',
  )

  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('replaces the expired link warning with confirmation of the new request', async () => {
  const { user } = renderWithSession(
    { status: 'guest' },
    {
      path: '/quran-translation-grammar/',
      callback: Promise.resolve('link-expired'),
      requestEmailLink: async () => 'accepted',
    },
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This sign-in link is invalid or expired',
  )

  await user.click(screen.getByRole('button', { name: 'Sign in with email' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Email address' }),
    'reader@example.test',
  )

  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(await screen.findByText(/if a link can be sent/i)).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('cleans an expired email link and offers a new request without interrupting reading', async () => {
  window.history.pushState(
    {},
    '',
    '/quran-translation-grammar/?error=access_denied&error_code=otp_expired&error_description=provider-details',
  )
  const auth = createSupabaseAuth({
    supabaseUrl: 'https://auth.example',
    supabasePublishableKey: 'fixture-key',
    redirectTo: new URL('/quran-translation-grammar/', window.location.origin)
      .href,
  })
  render(<App auth={auth} />)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This sign-in link is invalid or expired. Request a new link.',
  )
  expect(window.location.search).toBe('')
  expect(
    await screen.findByRole('button', { name: 'Sign in with email' }),
  ).toBeEnabled()
  expect(await screen.findByRole('region', { name: 'Verses' })).toBeVisible()
})

it('replaces the prior identity when the active account changes', async () => {
  const { publish } = renderWithSession(
    {
      status: 'authenticated',
      identity: { id: 'first', label: 'First reader' },
    },
    { path: '/profile/' },
  )
  expect(await screen.findByText('First reader')).toBeVisible()

  act(() =>
    publish({
      status: 'authenticated',
      identity: { id: 'second', label: 'Second reader' },
    }),
  )

  expect(screen.getByText('Second reader')).toBeVisible()
  expect(screen.queryByText('First reader')).not.toBeInTheDocument()
})

it('keeps Sign out enabled and hides the previous account’s late sign-out error', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<void>()
  onTestFinished(() => pending.resolve())
  const { user, publish } = renderWithSession(
    createAuthenticatedSession({ id: 'first' }),
    { path: '/profile/', signOut: () => pending.promise },
  )

  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  act(() => publish(createAuthenticatedSession({ id: 'second' })))

  expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()

  await act(async () => {
    pending.reject(new Error('First account sign-out failed'))
  })

  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
})

it('clears the current identity after signing out from Profile', async () => {
  const { user } = renderWithSession(
    {
      status: 'authenticated',
      identity: { id: 'reader', label: 'Reader account' },
    },
    { path: '/profile/' },
  )
  await user.click(await screen.findByRole('button', { name: 'Sign out' }))

  expect(
    screen.getByRole('link', { name: 'Continue to sign in' }),
  ).toBeVisible()
  expect(screen.queryByText('Reader account')).not.toBeInTheDocument()
})

it('restores the vocabulary sign-in heading and Google button after an email confirmation and session change', async () => {
  const params = new URLSearchParams({
    returnTo: `${import.meta.env.BASE_URL}quran-vocabulary-tracker/library/`,
  })

  const { user, publish } = renderWithSession(
    { status: 'guest' },
    { path: `/sign-in/?${params}`, requestEmailLink: async () => 'accepted' },
  )

  await user.type(
    screen.getByRole('textbox', { name: 'Email address' }),
    'reader@example.test',
  )

  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))

  expect(
    await screen.findByRole('heading', { name: 'Check your email' }),
  ).toBeVisible()

  act(() => publish(createAuthenticatedSession({ id: 'reader' })))
  await user.click(screen.getByRole('button', { name: 'Sign out' }))

  expect(
    screen.getByRole('heading', { name: 'Sign in to track words' }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeEnabled()
})

it('offers Google sign-in without the previous attempt’s error after a session ends', async () => {
  const { user, publish } = renderWithSession(
    { status: 'guest' },
    { signIn: vi.fn().mockRejectedValue(new Error('Sign-in failed')) },
  )

  await user.click(screen.getByRole('button', { name: 'Sign in with Google' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not start sign-in',
  )

  act(() => publish(createAuthenticatedSession({ id: 'reader' })))
  await user.click(screen.getByRole('button', { name: 'Sign out' }))

  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeEnabled()
})

it('offers a retry when sign-in fails without showing provider details', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<void>()
  onTestFinished(() => pending.resolve(undefined))
  const signIn = vi.fn(() => pending.promise)
  const { user } = renderWithSession({ status: 'guest' }, { signIn })
  const signInButton = await screen.findByRole('button', {
    name: 'Sign in with Google',
  })
  await user.click(signInButton)
  expect(signInButton).toBeDisabled()

  await act(async () => {
    pending.reject(new Error('private provider details'))
    await pending.promise.catch(() => {})
  })

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not start sign-in. Try again.',
  )
  expect(screen.queryByText(/private provider details/)).not.toBeInTheDocument()
  expect(signInButton).toBeEnabled()
})

it('keeps the verses visible and offers Google sign-in again after cancellation', async ({
  onTestFinished,
}) => {
  const incoming = Promise.withResolvers<CallbackResult>()
  onTestFinished(() => incoming.resolve('cancelled'))
  renderWithSession(
    { status: 'guest' },
    { callback: incoming.promise, path: '/quran-translation-grammar/' },
  )
  expect(await screen.findByText('Finishing sign-in…')).toBeVisible()

  await act(() => incoming.resolve('cancelled'))

  expect(screen.getByText('Sign-in was cancelled.')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeEnabled()
  expect(await screen.findByRole('region', { name: 'Verses' })).toBeVisible()
})

it('keeps the current account and offers retry when sign-out fails', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<void>()
  onTestFinished(() => pending.resolve(undefined))
  const { user } = renderWithSession(
    {
      status: 'authenticated',
      identity: { id: 'reader', label: 'Reader account' },
    },
    { signOut: () => pending.promise, path: '/profile/' },
  )
  const signOut = await screen.findByRole('button', { name: 'Sign out' })
  await user.click(signOut)
  expect(signOut).toBeDisabled()
  await act(async () => {
    pending.reject(new Error('provider details'))
    await pending.promise.catch(() => {})
  })

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not sign out. Try again.',
  )
  expect(screen.getByText('Reader account')).toBeVisible()
  expect(signOut).toBeEnabled()
})

it('offers another sign-in attempt and Retry chapters when both fail', async () => {
  server.use(
    http.get(chapterCatalogueEndpoint, () =>
      HttpResponse.json({}, { status: 503 }),
    ),
  )
  renderWithSession(
    { status: 'guest' },
    {
      callback: Promise.resolve('failed'),
      path: '/quran-translation-grammar/',
    },
  )

  expect(
    await screen.findByText('Could not finish sign-in. Try again.'),
  ).toHaveAttribute('role', 'alert')
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeEnabled()
  const retry = await screen.findByRole('button', { name: 'Retry chapters' })

  expect(retry).toHaveTextContent('Retry chapters')
  expect(retry.querySelector('svg')).toBeVisible()
})

it('re-enables Google sign-in when browser history restores the page', async () => {
  const { user } = renderWithSession({ status: 'guest' })
  const signIn = await screen.findByRole('button', {
    name: 'Sign in with Google',
  })
  await user.click(signIn)
  expect(signIn).toBeDisabled()

  act(() => {
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    )
  })

  expect(signIn).toBeEnabled()
})
