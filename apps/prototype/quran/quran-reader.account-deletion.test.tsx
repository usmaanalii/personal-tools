import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import App from '../src/app/app'
import { createSupabaseAuth } from '../src/app/supabase-auth'
import { server } from '../src/test-server'

const deletionIntent = 'fd9f47dd-9ae2-4e04-afbb-f15b3465c24b'

async function signInForAccountDeletion() {
  const config = {
    supabaseUrl: 'https://auth.example',
    supabasePublishableKey: 'fixture-key',
    redirectTo: new URL('/quran-translation-grammar/', window.location.origin)
      .href,
    accountDeletionEnabled: true,
  }
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, () =>
      HttpResponse.json({
        access_token: 'access-fixture',
        refresh_token: 'refresh-fixture',
        expires_in: 3600,
        user: {
          id: 'cde32903-8a24-4ade-9c2c-9c31cdee3a91',
          email: 'reader@example.test',
        },
      }),
    ),
  )
  await createSupabaseAuth({ ...config, navigate: () => {} }).signIn()
  window.history.replaceState(
    {},
    '',
    '/quran-translation-grammar/?code=sign-in-fixture',
  )
  expect(await createSupabaseAuth(config).callback).toBe('complete')
  window.history.replaceState({}, '', '/profile/')
  return config
}

function verifiedDeletion(supabaseUrl: string) {
  return http.post(
    `${supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/verify`,
    async ({ request }) => {
      const body: unknown = await request.json()
      expect(body).toEqual({ code: 'proof-fixture' })

      return HttpResponse.json({ status: 'verified' })
    },
  )
}

afterEach(() => {
  window.history.replaceState({}, '', '/')
  localStorage.clear()
})

it('asks the signed-in reader to open the deletion link in this browser', async () => {
  const config = await signInForAccountDeletion()
  const requested = vi.fn()
  server.use(
    http.post(
      `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents`,
      async ({ request }) => {
        requested(request.headers.get('authorization'), await request.json())
        return HttpResponse.json(
          { status: 'sent', intent: deletionIntent },
          { status: 201 },
        )
      },
    ),
  )
  const user = userEvent.setup()
  render(<App auth={createSupabaseAuth(config)} />)

  await user.click(
    await screen.findByRole('button', { name: 'Delete account' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Delete account' })
  expect(within(dialog).getByText(/reader@example.test/)).toBeVisible()
  await user.click(
    within(dialog).getByRole('button', { name: 'Send verification link' }),
  )

  expect(await within(dialog).findByRole('status')).toHaveTextContent(
    'Open the link in this browser',
  )
  expect(requested).toHaveBeenCalledExactlyOnceWith('Bearer access-fixture', {
    app: 'prototype',
  })
  expect(
    within(dialog).queryByRole('button', {
      name: 'Permanently delete account',
    }),
  ).not.toBeInTheDocument()
})

it('asks the reader to wait a minute before requesting another deletion link', async () => {
  const config = await signInForAccountDeletion()
  server.use(
    http.post(
      `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents`,
      () => new HttpResponse(null, { status: 429 }),
    ),
  )
  const user = userEvent.setup()
  render(<App auth={createSupabaseAuth(config)} />)

  await user.click(
    await screen.findByRole('button', { name: 'Delete account' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Delete account' })
  await user.click(
    within(dialog).getByRole('button', { name: 'Send verification link' }),
  )

  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Wait a minute before requesting another verification link.',
  )
})

it('returns as a guest after confirming deletion from a verified link', async () => {
  const config = await signInForAccountDeletion()
  const commands = vi.fn()
  server.use(
    http.post(
      `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/verify`,
      async ({ request }) => {
        commands(await request.json())
        return HttpResponse.json({ status: 'verified' })
      },
    ),
    http.post(
      `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/confirm`,
      async ({ request }) => {
        commands(await request.text())
        return new HttpResponse(null, { status: 204 })
      },
    ),
    http.post(
      `${config.supabaseUrl}/auth/v1/logout`,
      () => new HttpResponse(null, { status: 403 }),
    ),
  )
  window.history.replaceState(
    {},
    '',
    `/quran-translation-grammar/?deletion_intent=${deletionIntent}&code=proof-fixture`,
  )
  const user = userEvent.setup()
  render(<App auth={createSupabaseAuth(config)} />)

  const dialog = await screen.findByRole('dialog', { name: 'Delete account' })
  expect(commands).toHaveBeenCalledExactlyOnceWith({
    code: 'proof-fixture',
  })
  await user.click(
    within(dialog).getByRole('button', { name: 'Permanently delete account' }),
  )

  expect(await screen.findByText('Account deleted.')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  ).toBeEnabled()
  expect(screen.queryByText('reader@example.test')).not.toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Arabic word' })).toBeVisible()
  expect(commands).toHaveBeenLastCalledWith('')
  expect(commands).toHaveBeenCalledTimes(2)
})

it('reports a sent link as cancelled and keeps the reader signed in', async () => {
  const config = await signInForAccountDeletion()
  const commands = vi.fn()
  server.use(
    http.post(
      `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents`,
      async ({ request }) => {
        commands(await request.json())
        return HttpResponse.json(
          { status: 'sent', intent: deletionIntent },
          { status: 201 },
        )
      },
    ),
    http.post(
      `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/cancel`,
      async ({ request }) => {
        commands(await request.text())
        return HttpResponse.json({ status: 'cancelled' })
      },
    ),
  )
  const user = userEvent.setup()
  render(<App auth={createSupabaseAuth(config)} />)

  await user.click(
    await screen.findByRole('button', { name: 'Delete account' }),
  )
  const dialog = screen.getByRole('dialog', { name: 'Delete account' })
  await user.click(
    within(dialog).getByRole('button', { name: 'Send verification link' }),
  )
  expect(
    await within(dialog).findByText(/open the link in this browser/i),
  ).toBeVisible()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

  expect(await screen.findByText('Account deletion cancelled.')).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('reader@example.test')).toBeVisible()
  expect(commands.mock.calls).toEqual([[{ app: 'prototype' }], ['']])
})

it('reports a pending deletion without offering another confirmation', async () => {
  const config = await signInForAccountDeletion()
  const confirmation = vi.fn()
  server.use(
    verifiedDeletion(config.supabaseUrl),
    http.post(
      `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/confirm`,
      async ({ request }) => {
        confirmation(await request.text())
        return HttpResponse.json({ status: 'pending' }, { status: 202 })
      },
    ),
  )
  window.history.replaceState(
    {},
    '',
    `/quran-translation-grammar/?deletion_intent=${deletionIntent}&code=proof-fixture`,
  )
  const user = userEvent.setup()
  render(<App auth={createSupabaseAuth(config)} />)

  const dialog = await screen.findByRole('dialog', { name: 'Delete account' })
  await user.click(
    within(dialog).getByRole('button', { name: 'Permanently delete account' }),
  )

  expect(
    await within(dialog).findByText('Account deletion is still pending.'),
  ).toBeVisible()
  expect(
    within(dialog).queryByRole('button', {
      name: 'Permanently delete account',
    }),
  ).not.toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(screen.getByText('Account deletion is still pending.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Delete account' })).toBeDisabled()
  expect(screen.getByText('reader@example.test')).toBeVisible()
  expect(confirmation).toHaveBeenCalledExactlyOnceWith('')
})

it.each([
  [
    503,
    'We couldn’t verify this deletion link. Request a new link from your account later.',
  ],
  [
    429,
    'Too many verification attempts. Wait before requesting a new link from your account.',
  ],
])(
  'shows recovery advice when deletion verification fails with status %i',
  async (status, message) => {
    const config = await signInForAccountDeletion()
    server.use(
      http.post(
        `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/verify`,
        () => HttpResponse.json({ status: 'verified' }, { status }),
      ),
    )

    window.history.replaceState(
      {},
      '',
      `/quran-translation-grammar/?deletion_intent=${deletionIntent}&code=proof-fixture`,
    )

    render(<App auth={createSupabaseAuth(config)} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.location.search).toBe('')
  },
)

it.each(['missing session', 'HTTP 401'])(
  'points to the requesting browser without offering confirmation for a deletion link with %s',
  async (failure) => {
    const config = await signInForAccountDeletion()

    if (failure === 'missing session') localStorage.clear()

    server.use(
      http.post(
        `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/verify`,
        () => new HttpResponse(null, { status: 401 }),
      ),
    )

    window.history.replaceState(
      {},
      '',
      `/quran-translation-grammar/?deletion_intent=${deletionIntent}&code=proof-fixture`,
    )

    render(<App auth={createSupabaseAuth(config)} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Open this link in the browser where you requested it. If you signed out, sign in and request a new link.',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.location.search).toBe('')
  },
)

it('offers a fresh request when a deletion link has expired', async () => {
  const config = await signInForAccountDeletion()
  window.history.replaceState(
    {},
    '',
    `/quran-translation-grammar/?deletion_intent=${deletionIntent}&error_code=otp_expired`,
  )
  render(<App auth={createSupabaseAuth(config)} />)

  expect(
    await screen.findByText(
      'This deletion link is invalid or expired. Request a new link from your account.',
    ),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: 'Delete account' })).toBeEnabled()
  expect(screen.getByText('reader@example.test')).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(window.location.search).toBe('')
})

it.each(['Permanently delete account', 'Cancel'])(
  'offers a new verification link when the request expires before %s',
  async (button) => {
    const config = await signInForAccountDeletion()
    server.use(
      verifiedDeletion(config.supabaseUrl),
      http.post(
        button === 'Cancel'
          ? `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/cancel`
          : `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/confirm`,
        () => new HttpResponse(null, { status: 409 }),
      ),
    )
    window.history.replaceState(
      {},
      '',
      `/quran-translation-grammar/?deletion_intent=${deletionIntent}&code=proof-fixture`,
    )
    const user = userEvent.setup()
    render(<App auth={createSupabaseAuth(config)} />)

    const dialog = await screen.findByRole('dialog', { name: 'Delete account' })
    await user.click(within(dialog).getByRole('button', { name: button }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This deletion request is no longer valid.',
    )
    expect(
      within(dialog).queryByRole('button', {
        name: 'Permanently delete account',
      }),
    ).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    expect(
      screen.getByRole('button', { name: 'Send verification link' }),
    ).toBeEnabled()
  },
)

it.each([200, 503])(
  'offers Retry cancellation after an unconfirmed response (HTTP %i)',
  async (status) => {
    const config = await signInForAccountDeletion()
    server.use(
      verifiedDeletion(config.supabaseUrl),
      http.post(
        `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${deletionIntent}/cancel`,
        () => HttpResponse.json({ status: 'unavailable' }, { status }),
      ),
    )
    window.history.replaceState(
      {},
      '',
      `/quran-translation-grammar/?deletion_intent=${deletionIntent}&code=proof-fixture`,
    )
    const user = userEvent.setup()
    render(<App auth={createSupabaseAuth(config)} />)

    const dialog = await screen.findByRole('dialog', { name: 'Delete account' })

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The verification link may still be valid.',
    )

    await user.click(within(dialog).getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Arabic word' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Delete account' }))

    expect(
      screen.getByRole('button', { name: 'Retry cancellation' }),
    ).toBeEnabled()
  },
)
