// @vitest-environment jsdom
import { takeAuthCallback } from '@scratch-pages/auth'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest'
import { createOwnerClient } from './owner.ts'
import { SignIn } from './sign-in.tsx'

const origin = 'https://workset-auth.example'
const destination = location.origin + '/workset/'
const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  localStorage.clear()
  history.replaceState({}, '', '/')
})
afterAll(() => server.close())

function start() {
  history.replaceState({}, '', '/workset/?next=https://outside.example#history')
  const navigate = vi.fn<(url: string) => void>()
  const client = createOwnerClient(origin, 'public-key', navigate)
  const user = userEvent.setup()
  render(<SignIn client={client} />)
  return { user, navigate }
}

test('email sign-in uses the existing owner account and a fixed PKCE destination', async () => {
  const sent = vi.fn()
  server.use(
    http.post(origin + '/auth/v1/otp', async ({ request }) => {
      sent(
        new URL(request.url).searchParams.get('redirect_to'),
        await request.json(),
      )
      return HttpResponse.json({})
    }),
  )
  const { user } = start()
  expect(screen.queryByLabelText('Password')).toBeNull()
  await user.type(screen.getByLabelText('Email address'), 'owner@example.test')
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))
  const heading = await screen.findByRole('heading', {
    name: 'Check your email',
  })
  expect(document.activeElement).toBe(heading)
  expect(sent).toHaveBeenCalledExactlyOnceWith(
    destination,
    expect.objectContaining({
      email: 'owner@example.test',
      create_user: false,
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
      code_challenge_method: 's256',
    }),
  )
  expect(
    screen.queryByRole('button', { name: 'Sign in with Google' }),
  ).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Change email' }))
  expect(document.activeElement).toBe(screen.getByLabelText('Email address'))
})

test('a callback consumes the code once and checks owner access before opening local data', async () => {
  const exchange = vi.fn()
  server.use(
    http.post(origin + '/auth/v1/otp', () => HttpResponse.json({})),
    http.post(origin + '/auth/v1/token', async ({ request }) => {
      exchange(location.href, await request.json())
      return HttpResponse.json({
        access_token: 'test-access',
        refresh_token: 'test-refresh',
        expires_in: 3600,
        user: { id: 'other' },
      })
    }),
    http.get(origin + '/rest/v1/prototype_workset__sync', () =>
      HttpResponse.json([]),
    ),
  )
  const client = createOwnerClient(origin, 'public-key')
  await client.requestEmailLink('other@example.test')
  history.replaceState({}, '', '/workset/?code=callback-fixture')
  const callback = takeAuthCallback()
  if (!callback) throw new Error('Missing code')
  expect(takeAuthCallback()).toBeUndefined()
  expect(await client.finish(callback)).toBe('complete')
  expect(exchange).toHaveBeenCalledExactlyOnceWith(destination, {
    auth_code: 'callback-fixture',
    code_verifier: expect.any(String),
  })
  expect(await client.open()).toBe('denied')
})

test('Google uses the same callback and ignores inbound return targets', async () => {
  const { user, navigate } = start()
  await user.click(screen.getByRole('button', { name: 'Sign in with Google' }))
  await vi.waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))
  const [url] = navigate.mock.calls[0] ?? []
  if (!url) throw new Error('No redirect')
  const target = new URL(url)
  expect(target.origin + target.pathname).toBe(origin + '/auth/v1/authorize')
  expect(target.searchParams.get('provider')).toBe('google')
  expect(target.searchParams.get('redirect_to')).toBe(destination)
  expect(target.searchParams.get('code_challenge_method')).toBe('s256')
})

test('a throttled email request offers retry without claiming a message was sent', async () => {
  server.use(
    http.post(origin + '/auth/v1/otp', () =>
      HttpResponse.json({ msg: 'throttled' }, { status: 429 }),
    ),
  )
  const { user } = start()
  await user.type(screen.getByLabelText('Email address'), 'owner@example.test')
  await user.click(screen.getByRole('button', { name: 'Send sign-in link' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /Wait a minute/,
  )
  expect(screen.queryByText('Check your email')).toBeNull()
})
