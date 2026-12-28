import { delay, HttpResponse, http } from 'msw'
import { expect, it, vi } from 'vitest'
import { createAccountDeletionEndpoint } from '../endpoint'
import { server } from '../../tests/server'
import { mockSignedInAccountAndBuildRequest } from './test-utils/signed-in'

it('returns a private 404 for a confirmation sent to the retired root', async () => {
  const { request, settings, supabaseUrl } =
    mockSignedInAccountAndBuildRequest()
  const claim = vi.fn()
  server.use(
    http.post(`${supabaseUrl}/rest/v1/rpc/claim_account_deletion`, () => {
      claim()
      return HttpResponse.json('pending')
    }),
  )

  const response = await createAccountDeletionEndpoint(settings)(
    request({ action: 'confirm', intent: crypto.randomUUID() }),
  )

  expect(response.status).toBe(404)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toMatchObject({
    status: 404,
    code: 'NOT_FOUND',
  })
  expect(claim).not.toHaveBeenCalled()
})

it('returns 404 for preflight on the retired account deletion root', async () => {
  const { settings, supabaseUrl } = mockSignedInAccountAndBuildRequest()
  const origin = new URL(settings.callbacks.prototype).origin

  const response = await createAccountDeletionEndpoint(settings)(
    new Request(`${supabaseUrl}/functions/v1/account-deletion`, {
      method: 'OPTIONS',
      headers: { origin, 'access-control-request-method': 'POST' },
    }),
  )

  expect(response.status).toBe(404)
  expect(response.headers.has('access-control-allow-methods')).toBe(false)
})

it.each([
  '/v1/unknown',
  `/v1/intents/${crypto.randomUUID()}/unknown`,
  '/v2/intents',
])(
  'returns 404 for the unknown path %s carrying a legacy confirmation command',
  async (suffix) => {
    const { request, settings, supabaseUrl } =
      mockSignedInAccountAndBuildRequest()
    const claim = vi.fn()
    server.use(
      http.post(`${supabaseUrl}/rest/v1/rpc/claim_account_deletion`, () => {
        claim()
        return HttpResponse.json('invalid_intent')
      }),
    )

    const response = await createAccountDeletionEndpoint(settings)(
      request({ action: 'confirm', intent: crypto.randomUUID() }, suffix),
    )

    expect(response.status).toBe(404)
    expect(claim).not.toHaveBeenCalled()
  },
)

it.each([
  { providerStatus: 400, status: 409, code: 'INVALID_INTENT' },
  { providerStatus: 429, status: 429, code: 'VERIFICATION_LIMITED' },
])(
  'returns $code when the proof exchange returns $providerStatus',
  async ({ providerStatus, status, code }) => {
    const { request, settings, supabaseUrl } =
      mockSignedInAccountAndBuildRequest()
    const intent = crypto.randomUUID()
    server.use(
      http.post(
        `${supabaseUrl}/rest/v1/rpc/account_deletion_proof`,
        async ({ request }) => {
          const body = await request.json()
          expect(body).toMatchObject({ operation: 'exchange', intent })

          return HttpResponse.json({
            status: 'exchange',
            verifier: 'a'.repeat(64),
          })
        },
      ),
      http.post(
        `${supabaseUrl}/auth/v1/token`,
        () => new HttpResponse(null, { status: providerStatus }),
      ),
    )

    const response = await createAccountDeletionEndpoint(settings)(
      request({ code: 'example-proof-code' }, `/v1/intents/${intent}/verify`),
    )

    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({ status, code })
  },
)

it('returns 400 when a confirmation URL includes an unexpected query parameter', async () => {
  const { request, settings, supabaseUrl } =
    mockSignedInAccountAndBuildRequest()
  const claim = vi.fn()
  server.use(
    http.post(`${supabaseUrl}/rest/v1/rpc/claim_account_deletion`, () => {
      claim()
      return HttpResponse.json('pending')
    }),
  )

  const response = await createAccountDeletionEndpoint(settings)(
    request(undefined, `/v1/intents/${crypto.randomUUID()}/confirm?mode=other`),
  )

  expect(response.status).toBe(400)
  expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' })
  expect(claim).not.toHaveBeenCalled()
})

it.each([
  { reason: 'a non-UUID intent', path: '/invalid/confirm' },
  {
    reason: 'a confirmation body',
    path: '/{id}/confirm',
    body: { action: 'confirm' },
  },
  { reason: 'a cancellation body', path: '/{id}/cancel', body: {} },
  {
    reason: 'a verification body with an extra field',
    path: '/{id}/verify',
    body: { code: 'proof-code', app: 'next' },
  },
  {
    reason: 'the legacy app value in v1',
    path: '',
    body: { app: 'playground' },
  },
])('returns a private 400 problem for $reason', async ({ path, body }) => {
  const { request, settings } = mockSignedInAccountAndBuildRequest()
  const suffix = path.replace('{id}', crypto.randomUUID())

  const response = await createAccountDeletionEndpoint(settings)(
    request(body, `/v1/intents${suffix}`),
  )

  expect(response.status).toBe(400)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(response.headers.get('content-type')).toBe('application/problem+json')
  expect(await response.json()).toMatchObject({
    status: 400,
    code: 'INVALID_REQUEST',
  })
})

it.each([
  {
    condition: 'without a bearer',
    method: 'POST',
    headers: {},
    status: 401,
    code: 'AUTHENTICATION_REQUIRED',
  },
  {
    condition: 'from an unapproved browser origin',
    method: 'POST',
    headers: { origin: 'https://outside.example' },
    status: 403,
    code: 'ORIGIN_NOT_ALLOWED',
  },
  {
    condition: 'using GET',
    method: 'GET',
    headers: {},
    status: 405,
    code: 'METHOD_NOT_ALLOWED',
  },
])(
  'returns $status $condition with a private problem body',
  async ({ method, headers, status, code }) => {
    const { settings, supabaseUrl } = mockSignedInAccountAndBuildRequest()
    const path = `/functions/v1/account-deletion/v1/intents/${crypto.randomUUID()}/confirm`

    const response = await createAccountDeletionEndpoint(settings)(
      new Request(new URL(path, supabaseUrl), { method, headers }),
    )

    expect(response.status).toBe(status)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
    expect(await response.json()).toMatchObject({ status, code })
  },
)

it.for([
  {
    source: 'Prototype',
    configured: 'https://prototype.example/quran-translation-grammar/',
  },
  { source: 'legacy', configured: undefined },
])(
  'allows only the $source callback origin for v1 preflight',
  async ({ configured }, { onTestFinished }) => {
    const { settings, supabaseUrl } = mockSignedInAccountAndBuildRequest()
    const legacy = settings.callbacks.prototype
    const origin = new URL(configured ?? legacy).origin
    const other = configured ? new URL(legacy).origin : 'https://other.example'
    const environment = new Map([
      ['SUPABASE_URL', supabaseUrl],
      ['SUPABASE_ANON_KEY', settings.publicKey],
      ['SUPABASE_SERVICE_ROLE_KEY', settings.serviceRoleKey],
      ['ACCOUNT_DELETION_PROTOTYPE_CALLBACK', configured],
      ['ACCOUNT_DELETION_PLAYGROUND_CALLBACK', legacy],
    ])

    const serve =
      vi.fn<
        (handler: ReturnType<typeof createAccountDeletionEndpoint>) => void
      >()
    vi.stubGlobal('Deno', { env: environment, serve })
    onTestFinished(() => vi.unstubAllGlobals())
    vi.resetModules()
    await import('../index')
    const [[handle]] = serve.mock.calls

    const preflight = (origin: string) =>
      handle(
        new Request(`${supabaseUrl}/functions/v1/account-deletion/v1/intents`, {
          method: 'OPTIONS',
          headers: { origin, 'access-control-request-method': 'POST' },
        }),
      )

    const allowed = await preflight(origin)
    const rejected = await preflight(other)

    expect(allowed.status).toBe(204)
    expect(allowed.headers.get('access-control-allow-origin')).toBe(origin)
    expect(rejected.status).toBe(403)
    expect(rejected.headers.has('access-control-allow-origin')).toBe(false)
  },
)

it('allows a preflight for v1 from the configured Prototype origin', async () => {
  const { settings, supabaseUrl } = mockSignedInAccountAndBuildRequest()
  const origin = new URL(settings.callbacks.prototype).origin

  const response = await createAccountDeletionEndpoint(settings)(
    new Request(`${supabaseUrl}/functions/v1/account-deletion/v1/intents`, {
      method: 'OPTIONS',
      headers: {
        origin,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,apikey,content-type',
      },
    }),
  )

  expect(response.status).toBe(204)
  expect(response.headers.get('access-control-allow-origin')).toBe(origin)
  expect(response.headers.get('access-control-allow-methods')).toBe('POST')
  expect(response.headers.get('access-control-allow-headers')).toContain(
    'authorization',
  )
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(response.headers.get('vary')).toBe('Origin')
})

it('returns pending for a concurrent confirmation and deleted after reconciliation', async () => {
  const { account, session, settings, supabaseUrl, request } =
    mockSignedInAccountAndBuildRequest()
  const intent = crypto.randomUUID()
  const suffix = `/v1/intents/${intent}/confirm`
  const deleteStarted = Promise.withResolvers<void>()
  const deleteFinished = Promise.withResolvers<void>()
  const deleteAccount = vi.fn()
  const claimUrl = `${supabaseUrl}/rest/v1/rpc/claim_account_deletion`
  server.use(
    http.post(
      claimUrl,
      async ({ request }) => {
        expect(await request.json()).toEqual({ account, session, intent })

        return HttpResponse.json('claimed')
      },
      { once: true },
    ),
    http.post(claimUrl, () => HttpResponse.json('pending')),
    http.delete(`${supabaseUrl}/auth/v1/admin/users/${account}`, async () => {
      deleteAccount()
      deleteStarted.resolve()
      await deleteFinished.promise

      return HttpResponse.error()
    }),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/reconcile_account_deletion`,
      async ({ request }) => {
        expect(await request.json()).toEqual({
          account,
          session,
          intent,
          provider_rejected: false,
        })

        return HttpResponse.json('deleted')
      },
    ),
  )
  const endpoint = createAccountDeletionEndpoint(settings)

  const first = endpoint(request(undefined, suffix))
  await Promise.race([first, deleteStarted.promise])
  const concurrent = await endpoint(request(undefined, suffix)).finally(
    deleteFinished.resolve,
  )
  const completed = await first

  expect(concurrent.status).toBe(202)
  expect(await concurrent.json()).toEqual({ status: 'pending' })
  expect(completed.status).toBe(204)
  expect(await completed.text()).toBe('')
  expect(deleteAccount).toHaveBeenCalledTimes(1)
})

it('returns 503 when active-session verification exceeds the intent deadline', async () => {
  const { request, settings, supabaseUrl } =
    mockSignedInAccountAndBuildRequest()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/account_deletion_session_active`,
      async () => {
        await delay(100)
        return HttpResponse.json(true)
      },
    ),
    http.post(`${supabaseUrl}/rest/v1/rpc/account_deletion_proof`, () =>
      HttpResponse.json({ status: 'cancelled' }),
    ),
  )
  const endpoint = createAccountDeletionEndpoint({ ...settings, timeoutMs: 50 })

  const response = await endpoint(
    request(undefined, `/v1/intents/${crypto.randomUUID()}/cancel`),
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toMatchObject({ code: 'DELETION_UNAVAILABLE' })
})

it('keeps the email reservation rate limit after the provider response times out', async () => {
  const { request, settings, supabaseUrl } =
    mockSignedInAccountAndBuildRequest()
  const reserve = vi
    .fn()
    .mockImplementationOnce(() =>
      HttpResponse.json({ status: 'started', email: 'fixture@example.test' }),
    )
    .mockImplementation(() => HttpResponse.json({ status: 'rate_limited' }))
  const send = vi.fn(async () => {
    await delay(150)
    return HttpResponse.json({})
  })
  server.use(
    http.post(`${supabaseUrl}/rest/v1/rpc/account_deletion_proof`, reserve),
    http.post(`${supabaseUrl}/auth/v1/otp`, send),
  )
  const endpoint = createAccountDeletionEndpoint({ ...settings, timeoutMs: 80 })

  const uncertain = await endpoint(request({ app: 'prototype' }, '/v1/intents'))
  const repeat = await endpoint(request({ app: 'prototype' }, '/v1/intents'))

  expect(uncertain.status).toBe(503)
  expect(await uncertain.json()).toMatchObject({ code: 'DELETION_UNAVAILABLE' })
  expect(repeat.status).toBe(429)
  expect(send).toHaveBeenCalledTimes(1)
})

it('returns pending when Auth deletion is ambiguous and reconciliation times out', async () => {
  const { account, request, settings, supabaseUrl } =
    mockSignedInAccountAndBuildRequest()
  server.use(
    http.post(`${supabaseUrl}/rest/v1/rpc/claim_account_deletion`, () =>
      HttpResponse.json('claimed'),
    ),
    http.delete(
      `${supabaseUrl}/auth/v1/admin/users/${account}`,
      () => new HttpResponse(null, { status: 503 }),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/reconcile_account_deletion`,
      async () => {
        await delay(150)
        return HttpResponse.json('deleted')
      },
    ),
  )
  const endpoint = createAccountDeletionEndpoint({ ...settings, timeoutMs: 80 })

  const response = await endpoint(
    request(undefined, `/v1/intents/${crypto.randomUUID()}/confirm`),
  )

  expect(response.status).toBe(202)
  expect(await response.json()).toEqual({ status: 'pending' })
})
