import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAtPath } from './test-utils/render-at-path'
import { afterEach, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../test-server'
import { createSupabaseAuth } from './supabase-auth'
import type { Session } from '@scratch-pages/auth'

const config = {
  supabaseUrl: 'https://auth.example',
  supabasePublishableKey: 'fixture-key',
  redirectTo: new URL('/app/account/', window.location.origin).href,
}
const accountId = 'cde32903-8a24-4ade-9c2c-9c31cdee3a91'

function tokenResponse() {
  return HttpResponse.json({
    access_token: 'access-fixture',
    refresh_token: 'refresh-fixture',
    expires_in: 3600,
    user: { id: accountId, email: 'reader@example.test' },
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.replaceState({}, '', '/')
  localStorage.clear()
  sessionStorage.clear()
})

const previewOrigin =
  'https://personal-tools-preview-git-test-usyyys-projects.vercel.app'
const previewConfig = {
  supabaseUrl: 'https://bponobzvbmaxxawybiac.supabase.co',
  supabasePublishableKey: 'fixture-key',
  redirectTo: `${previewOrigin}${import.meta.env.BASE_URL}quran-translation-grammar/`,
}
const previewProbe = `${previewConfig.supabaseUrl}/functions/v1/quran-reader/v3/chapters`
const previewPage = new URL(
  `${import.meta.env.BASE_URL}mushaf-reader/?page=19`,
  previewOrigin,
)

it('requests Google without prompting on a registered QA preview using the branch callback and PKCE', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
  )

  const navigate = vi.fn<(url: string) => void>()
  const auth = createSupabaseAuth({ ...previewConfig, navigate })

  const started = await auth.tryPreviewSignIn(previewPage)

  expect(started).toBe(true)
  const [href] = navigate.mock.calls[0] ?? []
  if (!href) throw new Error('Missing preview redirect')
  const url = new URL(href)

  expect(url.origin + url.pathname).toBe(
    `${previewConfig.supabaseUrl}/auth/v1/authorize`,
  )
  expect(url.searchParams.get('prompt')).toBe('none')
  expect(url.searchParams.get('provider')).toBe('google')
  expect(url.searchParams.get('redirect_to')).toBe(previewConfig.redirectTo)
  expect(url.searchParams.get('code_challenge_method')).toBe('s256')
})

it('skips automatic sign-in outside the QA backend and exact branch origin without probing', async () => {
  const probe = vi.fn()
  server.use(
    http.options('*', () => {
      probe()
      return new HttpResponse(null, { status: 204 })
    }),
  )

  const navigate = vi.fn()
  for (const [supabaseUrl, origin] of [
    [config.supabaseUrl, previewOrigin],
    [previewConfig.supabaseUrl, 'https://usmaanalii.github.io'],
    [
      previewConfig.supabaseUrl,
      'https://personal-tools-preview-test-usyyys-projects.vercel.app',
    ],
    [previewConfig.supabaseUrl, previewOrigin + '.example.com'],
    [previewConfig.supabaseUrl, 'http://localhost:5173'],
  ] as const) {
    const location = new URL(previewPage.pathname, origin)
    const auth = createSupabaseAuth({
      ...previewConfig,
      supabaseUrl,
      navigate,
      redirectTo: new URL(new URL(previewConfig.redirectTo).pathname, origin)
        .href,
    })

    expect(await auth.tryPreviewSignIn(location)).toBe(false)
  }

  expect(probe).not.toHaveBeenCalled()
  expect(navigate).not.toHaveBeenCalled()
})

it('refuses a callback on a different branch or path', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
  )

  const navigate = vi.fn()
  for (const redirectTo of [
    previewConfig.redirectTo.replace('git-test-', 'git-other-'),
    previewPage.href,
  ]) {
    const auth = createSupabaseAuth({ ...previewConfig, redirectTo, navigate })

    expect(await auth.tryPreviewSignIn(previewPage)).toBe(false)
  }

  expect(navigate).not.toHaveBeenCalled()
})

it('keeps manual sign-in available when the preview is denied or the registration check is unreachable', async () => {
  const navigate = vi.fn<(url: string) => void>()
  const auth = createSupabaseAuth({ ...previewConfig, navigate })

  for (const response of [
    new HttpResponse(null, { status: 403 }),
    HttpResponse.error(),
  ]) {
    server.use(http.options(previewProbe, () => response))

    expect(await auth.tryPreviewSignIn(previewPage)).toBe(false)
  }

  expect(navigate).not.toHaveBeenCalled()

  await auth.signIn()

  expect(navigate).toHaveBeenCalledOnce()
  expect(navigate.mock.calls[0]?.[0]).not.toContain('prompt=')
})

it('skips offline, insecure and callback visits without prompting', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
  )

  const navigate = vi.fn()
  const auth = createSupabaseAuth({ ...previewConfig, navigate })
  const callback = createSupabaseAuth({
    ...previewConfig,
    navigate,
    incoming: { kind: 'error', result: 'cancelled' },
  })

  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValueOnce(false)
  expect(await auth.tryPreviewSignIn(previewPage)).toBe(false)
  vi.stubGlobal('crypto', {})
  expect(await auth.tryPreviewSignIn(previewPage)).toBe(false)
  vi.unstubAllGlobals()
  expect(await callback.tryPreviewSignIn(previewPage)).toBe(false)
  expect(navigate).not.toHaveBeenCalled()
})

it('leaves an existing session alone and stays signed out after explicit sign-out', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
    http.post(`${previewConfig.supabaseUrl}/auth/v1/token`, () =>
      tokenResponse(),
    ),
    http.post(
      `${previewConfig.supabaseUrl}/auth/v1/logout`,
      () => new HttpResponse(null, { status: 204 }),
    ),
  )

  const outbound = createSupabaseAuth({ ...previewConfig, navigate: () => {} })
  await outbound.signIn()
  const returning = createSupabaseAuth({
    ...previewConfig,
    incoming: { kind: 'code', code: 'fixture' },
  })
  expect(await returning.callback).toBe('complete')
  const navigate = vi.fn()
  const auth = createSupabaseAuth({ ...previewConfig, navigate })

  expect(await auth.tryPreviewSignIn(previewPage)).toBe(false)
  await auth.signOut()
  expect(await auth.tryPreviewSignIn(previewPage)).toBe(false)
  expect(navigate).not.toHaveBeenCalled()
})

it('starts at most one automatic attempt across visits on the same branch', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
  )

  const navigate = vi.fn()
  const options = { ...previewConfig, navigate }

  expect(await createSupabaseAuth(options).tryPreviewSignIn(previewPage)).toBe(
    true,
  )
  expect(await createSupabaseAuth(options).tryPreviewSignIn(previewPage)).toBe(
    false,
  )
  expect(navigate).toHaveBeenCalledOnce()
})

it('returns a guest to the original page after Google declines silent sign-in without forwarding private parameters', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
  )

  const navigate = vi.fn()
  const options = { ...previewConfig, navigate }
  const first = createSupabaseAuth(options)
  await first.tryPreviewSignIn(
    new URL(previewPage.href + '&source=private&next=https://other.example'),
  )
  const returning = createSupabaseAuth({
    ...options,
    incoming: { kind: 'error', result: 'failed' },
  })

  const redirected = await returning.tryPreviewSignIn(
    new URL(options.redirectTo),
  )

  expect(redirected).toBe(true)
  expect(navigate).toHaveBeenLastCalledWith(previewPage.pathname + '?page=19')
  expect(await returning.tryPreviewSignIn(new URL(options.redirectTo))).toBe(
    false,
  )
})

it('keeps explicit sign-in and unsupported paths manual', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
  )

  const navigate = vi.fn()
  const auth = createSupabaseAuth({ ...previewConfig, navigate })

  for (const path of ['unknown/', 'sign-in/']) {
    const location = new URL(import.meta.env.BASE_URL + path, previewOrigin)
    expect(await auth.tryPreviewSignIn(location)).toBe(false)
  }

  expect(navigate).not.toHaveBeenCalled()
})

it('continues as a guest if preview storage is unavailable', async () => {
  const navigate = vi.fn()
  const auth = createSupabaseAuth({ ...previewConfig, navigate })
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('Storage unavailable')
  })

  expect(await auth.tryPreviewSignIn(previewPage)).toBe(false)
  expect(navigate).not.toHaveBeenCalled()
})

it('does not replace an explicit sign-in started on the sign-in page with an automatic attempt', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
  )

  const navigate = vi.fn()
  const options = { ...previewConfig, navigate }
  const manual = createSupabaseAuth(options)
  await manual.tryPreviewSignIn(
    new URL(import.meta.env.BASE_URL + 'sign-in/', previewOrigin),
  )
  await manual.signIn()

  const started =
    await createSupabaseAuth(options).tryPreviewSignIn(previewPage)

  expect(started).toBe(false)
  expect(navigate).toHaveBeenCalledOnce()
})

it('restores the signed-in page after the automatic code exchange', async () => {
  server.use(
    http.options(previewProbe, () => new HttpResponse(null, { status: 204 })),
    http.post(`${previewConfig.supabaseUrl}/auth/v1/token`, () =>
      tokenResponse(),
    ),
  )

  const navigate = vi.fn()
  const options = { ...previewConfig, navigate }
  await createSupabaseAuth(options).tryPreviewSignIn(previewPage)
  const returning = createSupabaseAuth({
    ...options,
    incoming: { kind: 'code', code: 'qa-code' },
  })

  const redirected = await returning.tryPreviewSignIn(
    new URL(options.redirectTo),
  )

  expect(redirected).toBe(true)
  expect(navigate).toHaveBeenLastCalledWith(
    previewPage.pathname + previewPage.search,
  )
  expect(await returning.callback).toBe('complete')
  expect(await returning.getAccountAccessToken(accountId)).toBe(
    'access-fixture',
  )
})

it('rejects offline sign-in before redirecting the reader', async () => {
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
  const navigate = vi.fn()
  const auth = createSupabaseAuth({ ...config, navigate })

  await expect(auth.signIn()).rejects.toThrow('Could not start sign-in.')
  expect(navigate).not.toHaveBeenCalled()
})

it('rejects Google sign-in when the browser cannot create an S256 challenge', async () => {
  vi.stubGlobal('crypto', {
    getRandomValues: window.crypto.getRandomValues.bind(window.crypto),
  })
  const navigate = vi.fn()
  const auth = createSupabaseAuth({ ...config, navigate })

  await expect(auth.signIn()).rejects.toThrow('Could not start sign-in.')
  expect(navigate).not.toHaveBeenCalled()
})

it('uses the configured Google sign-in destination even with a redirect in the URL', async () => {
  const navigate = vi.fn<(url: string) => void>()
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?next=https://outside.example',
  )
  const auth = createSupabaseAuth({
    ...config,
    navigate,
  })

  await auth.signIn()

  const [redirect] = navigate.mock.calls[0] ?? []
  if (!redirect)
    throw new Error('The browser did not receive an authorization URL.')
  const url = new URL(redirect)
  expect(url.origin + url.pathname).toBe(
    'https://auth.example/auth/v1/authorize',
  )
  expect(url.searchParams.get('provider')).toBe('google')
  expect(url.searchParams.get('redirect_to')).toBe(config.redirectTo)
  expect(url.searchParams.get('code_challenge_method')).toBe('s256')
})

it('requests a magic link with PKCE for the configured reader destination', async () => {
  const delivered = vi.fn()
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/otp`, async ({ request }) => {
      delivered(
        new URL(request.url).searchParams.get('redirect_to'),
        await request.json(),
      )
      return HttpResponse.json({})
    }),
  )
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?next=https://outside.example',
  )
  const auth = createSupabaseAuth(config)

  await expect(auth.requestEmailLink('reader@example.test')).resolves.toBe(
    'accepted',
  )

  expect(delivered).toHaveBeenCalledExactlyOnceWith(
    config.redirectTo,
    expect.objectContaining({
      email: 'reader@example.test',
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
      code_challenge_method: 's256',
    }),
  )
})

it('returns rate-limited when the email provider throttles requests', async () => {
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/otp`, () =>
      HttpResponse.json(
        { code: 'over_email_send_rate_limit', msg: 'private' },
        { status: 429 },
      ),
    ),
  )
  const auth = createSupabaseAuth(config)
  await expect(auth.requestEmailLink('reader@example.test')).resolves.toBe(
    'rate-limited',
  )
})

it('rejects the email link request when S256 is unavailable', async () => {
  vi.stubGlobal('crypto', {
    getRandomValues: window.crypto.getRandomValues.bind(window.crypto),
  })
  const send = vi.fn()
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/otp`, () => {
      send()
      return HttpResponse.json({})
    }),
  )
  await expect(
    createSupabaseAuth(config).requestEmailLink('reader@example.test'),
  ).rejects.toThrow('Could not request an email sign-in link.')
  expect(send).not.toHaveBeenCalled()
})

it('exchanges a callback once, with the code removed from the URL before the request', async () => {
  const tokenRequest = vi.fn()
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, async ({ request }) => {
      tokenRequest(window.location.search, await request.json())
      return tokenResponse()
    }),
  )
  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?code=callback-fixture',
  )
  const returning = createSupabaseAuth(config)

  expect(await returning.callback).toBe('complete')
  const sessions = vi.fn()
  const unsubscribe = returning.observeSession(sessions)
  await vi.waitFor(() =>
    expect(sessions).toHaveBeenLastCalledWith({
      status: 'authenticated',
      identity: { id: accountId, label: 'reader@example.test' },
    }),
  )
  expect(tokenRequest).toHaveBeenCalledExactlyOnceWith('', {
    auth_code: 'callback-fixture',
    code_verifier: expect.any(String),
  })
  unsubscribe()
})

it('cleans a denied callback and never exchanges the accompanying code', async () => {
  const tokenRequest = vi.fn()
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, () => {
      tokenRequest()
      return HttpResponse.json({}, { status: 400 })
    }),
  )
  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?code=fixture&chapter=2#error=access_denied&error_description=raw',
  )

  const returning = createSupabaseAuth(config)

  expect(await returning.callback).toBe('cancelled')
  expect(
    window.location.pathname + window.location.search + window.location.hash,
  ).toBe('/personal-tools/quran-translation-grammar/?chapter=2')
  expect(tokenRequest).not.toHaveBeenCalled()
})

it.each([
  {
    input: '?chapter=2&code=first&code=second#verses',
    cleaned: '?chapter=2#verses',
  },
  {
    input: '?chapter=2&code=fixture#refresh_token=fragment-fixture',
    cleaned: '?chapter=2',
  },
])(
  'rejects an ambiguous callback at $input without exchanging a code',
  async ({ input, cleaned }) => {
    const exchange = vi.fn()
    server.use(
      http.post(`${config.supabaseUrl}/auth/v1/token`, () => {
        exchange()
        return tokenResponse()
      }),
    )

    const reader = '/personal-tools/quran-translation-grammar/'
    await createSupabaseAuth({ ...config, navigate: () => {} }).signIn()
    window.history.replaceState({}, '', reader + input)

    const result = await createSupabaseAuth(config).callback

    expect(result).toBe('failed')
    expect(
      window.location.pathname + window.location.search + window.location.hash,
    ).toBe(reader + cleaned)
    expect(exchange).not.toHaveBeenCalled()
  },
)

it.each([
  { providerStatus: 'verified', result: 'verified' },
  { providerStatus: 'pending', result: 'unavailable' },
])(
  'returns $result from the deletion callback when v1 responds 200 with $providerStatus',
  async ({ providerStatus, result }) => {
    const intent = 'fd9f47dd-9ae2-4e04-afbb-f15b3465c24b'
    const verified = vi.fn()
    const signInExchange = vi.fn()
    server.use(
      http.post(`${config.supabaseUrl}/auth/v1/token`, () => {
        signInExchange()
        return tokenResponse()
      }),
      http.post(
        `${config.supabaseUrl}/functions/v1/account-deletion/v1/intents/${intent}/verify`,
        async ({ request }) => {
          verified(
            request.headers.get('authorization'),
            window.location.search,
            await request.json(),
          )
          return HttpResponse.json({ status: providerStatus })
        },
      ),
    )
    const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
    await outbound.signIn()
    window.history.replaceState(
      {},
      '',
      '/personal-tools/quran-translation-grammar/?code=sign-in-fixture',
    )
    expect(await createSupabaseAuth(config).callback).toBe('complete')
    window.history.replaceState(
      {},
      '',
      `/personal-tools/quran-translation-grammar/?chapter=2&deletion_intent=${intent}&code=proof-fixture`,
    )

    const returning = createSupabaseAuth({
      ...config,
      accountDeletionEnabled: true,
    })

    expect(await returning.deletionCallback).toEqual(
      result === 'verified'
        ? { status: result, intent, accountId }
        : { status: result },
    )
    expect(signInExchange).toHaveBeenCalledTimes(1)
    expect(verified).toHaveBeenCalledExactlyOnceWith(
      'Bearer access-fixture',
      '?chapter=2',
      {
        code: 'proof-fixture',
      },
    )
  },
)

it('returns an invalid deletion callback for a non-UUID intent', async () => {
  const deletion = vi.fn()
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, tokenResponse),
    http.post(`${config.supabaseUrl}/functions/v1/account-deletion/*`, () => {
      deletion()
      return HttpResponse.json({ status: 'verified' })
    }),
  )
  await createSupabaseAuth({ ...config, navigate: () => {} }).signIn()
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?code=sign-in-fixture',
  )
  expect(await createSupabaseAuth(config).callback).toBe('complete')
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?deletion_intent=..&code=proof-fixture',
  )

  const result = await createSupabaseAuth({
    ...config,
    accountDeletionEnabled: true,
  }).deletionCallback

  expect(result).toEqual({ status: 'invalid' })
  expect(deletion).not.toHaveBeenCalled()
})

it('clears the browser session after revoking the current session', async () => {
  const logout = vi.fn()
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, tokenResponse),
    http.post(`${config.supabaseUrl}/auth/v1/logout`, ({ request }) => {
      logout(
        new URL(request.url).searchParams.get('scope'),
        request.headers.get('authorization'),
      )
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?code=fixture',
  )
  const returning = createSupabaseAuth(config)
  expect(await returning.callback).toBe('complete')
  const sessions = vi.fn()
  const unsubscribe = returning.observeSession(sessions)
  await vi.waitFor(() =>
    expect(sessions).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'authenticated' }),
    ),
  )

  await returning.signOut()

  expect(logout).toHaveBeenCalledExactlyOnceWith(
    'local',
    'Bearer access-fixture',
  )
  expect(sessions).toHaveBeenLastCalledWith({ status: 'guest' })
  unsubscribe()
})

it('reports a guest session when the identity expires without a refresh', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date('2026-11-15T12:00:00Z'))
  server.use(http.post(`${config.supabaseUrl}/auth/v1/token`, tokenResponse))
  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState(
    {},
    '',
    '/personal-tools/quran-translation-grammar/?code=fixture',
  )
  const returning = createSupabaseAuth(config)
  expect(await returning.callback).toBe('complete')

  const initial = Promise.withResolvers<Session>()
  const sessions = vi.fn((session: Session) => initial.resolve(session))
  const unsubscribe = returning.observeSession(sessions)
  expect(await initial.promise).toMatchObject({ status: 'authenticated' })

  await vi.advanceTimersByTimeAsync(3_600_000)

  expect(sessions).toHaveBeenLastCalledWith({ status: 'guest' })
  unsubscribe()
})

it('rejects a reading preference save after switching to another account', async () => {
  const write = vi.fn()
  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, tokenResponse),
    http.put(`${config.supabaseUrl}/auth/v1/user`, () => {
      write()

      return HttpResponse.json({ id: accountId })
    }),
  )

  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState({}, '', '/personal-tools/profile/?code=fixture')
  const returning = createSupabaseAuth(config)
  expect(await returning.callback).toBe('complete')

  const save = returning.reading.save('another-account', 'qul-1421h', 'strict')

  await expect(save).rejects.toThrow('Account session changed.')
  expect(write).not.toHaveBeenCalled()
})

it('keeps the draft and reports an error when the account response does not confirm the save', async () => {
  const user = userEvent.setup()
  const profile = `${import.meta.env.BASE_URL}profile/`
  const endpoint = `${config.supabaseUrl}/auth/v1/user`
  const pending = Promise.withResolvers<Response>()

  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, tokenResponse),
    http.get(endpoint, () => HttpResponse.json({ id: accountId })),
    http.put(endpoint, () => pending.promise),
  )

  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState({}, '', profile + '?code=fixture')
  const auth = createSupabaseAuth(config)
  expect(await auth.callback).toBe('complete')
  renderAtPath(profile, auth)
  await user.click(await screen.findByRole('button', { name: 'Edit reading' }))
  const selector = screen.getByRole('combobox', {
    name: 'Mushaf edition',
  })

  expect(selector).toHaveValue('qul-1405h')

  await user.selectOptions(selector, 'qul-1421h')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Saving…')
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  expect(selector).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()

  pending.resolve(
    HttpResponse.json({
      id: accountId,
      user_metadata: { reading_edition: 'qul-1405h' },
    }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t save. Your choices are still here.',
  )
  expect(selector).toHaveValue('qul-1421h')
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
})

it('clears the translation without clearing the saved tafsir', async () => {
  const user = userEvent.setup()
  const endpoint = `${config.supabaseUrl}/auth/v1/user`
  const profile = `${import.meta.env.BASE_URL}profile/`

  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, tokenResponse),
    http.get(endpoint, () =>
      HttpResponse.json({
        id: accountId,
        user_metadata: {
          reading_word_sources: { translation: '20', tafsir: '169' },
        },
      }),
    ),
    http.put(endpoint, async ({ request }) => {
      const data = {
        reading_edition: 'qul-1405h',
        reading_layout: 'strict',
        reading_word_sources: { tafsir: '169' },
      }

      if (JSON.stringify(await request.json()) !== JSON.stringify({ data }))
        return new HttpResponse(null, { status: 400 })

      const saved = { id: accountId, user_metadata: data }
      server.use(http.get(endpoint, () => HttpResponse.json(saved)))

      return HttpResponse.json(saved)
    }),
  )

  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState({}, '', profile + '?code=fixture')
  const auth = createSupabaseAuth(config)
  await auth.callback
  const view = renderAtPath(profile, auth)
  const editSources = { name: 'Edit translation and tafsir' }
  await user.click(await screen.findByRole('button', editSources))
  const translation = screen.getByLabelText('Translation')

  expect(translation).toHaveValue('20')

  await user.selectOptions(translation, 'None')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByText('Translation and tafsir saved.')
  view.unmount()
  renderAtPath(profile, auth)
  await user.click(await screen.findByRole('button', editSources))

  expect(screen.getByLabelText('Translation')).toHaveValue('')
  expect(screen.getByLabelText('Tafsir')).toHaveValue('169')
})

it('shows both sets of defaults after saving them separately and reopening Profile', async () => {
  const user = userEvent.setup()
  const profile = `${import.meta.env.BASE_URL}profile/`
  const account = {
    id: accountId,
    user_metadata: {
      reading_edition: 'qul-1421h',
      reading_word_sources: { translation: '20', tafsir: '169' },
    },
  }

  const endpoint = `${config.supabaseUrl}/auth/v1/user`
  const preferences = {
    reading_edition: 'foundation-1441h',
    reading_layout: 'adaptive',
  }

  server.use(
    http.post(`${config.supabaseUrl}/auth/v1/token`, tokenResponse),
    http.get(endpoint, () => HttpResponse.json(account)),
    http.put(
      endpoint,
      async ({ request }) => {
        const data = {
          ...preferences,
          reading_word_sources: account.user_metadata.reading_word_sources,
        }

        if (JSON.stringify(await request.json()) !== JSON.stringify({ data }))
          return new HttpResponse(null, { status: 400 })

        return HttpResponse.json({ ...account, user_metadata: data })
      },
      { once: true },
    ),
    http.put(endpoint, async ({ request }) => {
      const data = {
        ...preferences,
        reading_word_sources: { translation: '20', tafsir: '15' },
      }

      if (
        request.headers.get('authorization') !== 'Bearer access-fixture' ||
        JSON.stringify(await request.json()) !== JSON.stringify({ data })
      )
        return new HttpResponse(null, { status: 403 })

      const saved = { ...account, user_metadata: data }
      server.use(http.get(endpoint, () => HttpResponse.json(saved)))

      return HttpResponse.json(saved)
    }),
  )

  const outbound = createSupabaseAuth({ ...config, navigate: () => {} })
  await outbound.signIn()
  window.history.replaceState({}, '', profile + '?code=fixture')
  const auth = createSupabaseAuth(config)
  expect(await auth.callback).toBe('complete')
  const view = renderAtPath(profile, auth)
  const selector = { name: 'Mushaf edition' }

  expect(await screen.findByText('QUL 1421H')).toBeVisible()
  expect(screen.getByText('Strict Mushaf')).toBeVisible()
  expect(screen.getByText('Saheeh International')).toBeVisible()
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Edit reading' }))

  expect(screen.getByRole('combobox', selector)).toHaveValue('qul-1421h')
  expect(screen.getByRole('radio', { name: 'Strict Mushaf' })).toBeChecked()

  await user.click(screen.getByRole('radio', { name: 'Adaptive' }))
  await user.selectOptions(
    screen.getByRole('combobox', selector),
    'foundation-1441h',
  )
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByText('Reading settings saved.')).toBeVisible()
  expect(screen.getByText('Adaptive')).toBeVisible()
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()

  await user.click(
    screen.getByRole('button', { name: 'Edit translation and tafsir' }),
  )

  expect(
    screen.getByText(
      'Mushaf Reader and Quran Word Sources use both defaults. Hifz Revision Planner shows English translations and Arabic tafsir.',
    ),
  ).toBeVisible()
  expect(screen.getByLabelText('Translation')).toHaveDisplayValue(
    'Saheeh International',
  )

  await user.selectOptions(screen.getByLabelText('Tafsir'), 'الطبري')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByText('Translation and tafsir saved.')
  view.unmount()
  renderAtPath(profile, auth)

  expect(await screen.findByText('Quran Foundation 1441H')).toBeVisible()
  expect(screen.getByText('Adaptive')).toBeVisible()
  expect(screen.getByText('Saheeh International')).toBeVisible()
  expect(screen.getByText('الطبري')).toBeVisible()
})
