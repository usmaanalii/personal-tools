import { HttpResponse, http } from 'msw'
import { expect, it, vi } from 'vitest'
import { createAccountDeletionEndpoint } from '../endpoint'
import { server } from '../../tests/server'

import { mockSignedInAccountAndBuildRequest } from './test-utils/signed-in'

it.each([
  {
    caller: 'legacy Playground',
    suffix: '',
    body: { action: 'begin', app: 'playground' },
  },
  {
    caller: 'legacy Prototype',
    suffix: '',
    body: { action: 'begin', app: 'prototype' },
  },
  { caller: 'v1 Prototype', suffix: '/v1/intents', body: { app: 'prototype' } },
])(
  'returns 201 with the intent from the emailed proof link for $caller',
  async ({ body, suffix }) => {
    const { account, session, settings, supabaseUrl, request } =
      mockSignedInAccountAndBuildRequest()
    const email = 'verified@example.test'
    const reserved = new Map<string, string>()
    const delivered: string[] = []
    server.use(
      http.post(
        `${supabaseUrl}/rest/v1/rpc/account_deletion_proof`,
        async ({ request }) => {
          const body = (await request.json()) as Record<string, string>
          if (
            body.operation !== 'begin' ||
            body.account !== account ||
            body.session !== session
          ) {
            return HttpResponse.json({ status: 'invalid_intent' })
          }
          reserved.set(body.intent, body.verifier)
          return HttpResponse.json({ status: 'started', email })
        },
      ),
      http.post(`${supabaseUrl}/auth/v1/otp`, async ({ request }) => {
        const callback = new URL(
          new URL(request.url).searchParams.get('redirect_to') ??
            'https://invalid.example',
        )
        const intent = callback.searchParams.get('deletion_intent') ?? ''
        const digest = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(reserved.get(intent)),
        )
        const body = await request.json()
        expect(callback.origin + callback.pathname).toBe(
          settings.callbacks.playground,
        )
        expect(body).toMatchObject({
          email,
          create_user: false,
          code_challenge_method: 's256',
          code_challenge: Buffer.from(digest).toString('base64url'),
        })
        delivered.push(intent)
        return HttpResponse.json({})
      }),
    )

    const response = await createAccountDeletionEndpoint(settings)(
      request(body, suffix),
    )

    expect(response.status).toBe(201)
    expect(delivered).toHaveLength(1)
    expect(await response.json()).toEqual({
      status: 'sent',
      intent: delivered[0],
    })
  },
)

it.each(['legacy', 'v1'])(
  'returns verified after revoking the proof session and recording identity proof ($0)',
  async (version) => {
    const { account, session, settings, supabaseUrl, request } =
      mockSignedInAccountAndBuildRequest()
    const intent = crypto.randomUUID()
    const code = crypto.randomUUID()
    const verifier = 'a'.repeat(64)
    const claims = Buffer.from(
      JSON.stringify({
        sub: account,
        session_id: crypto.randomUUID(),
      }),
    ).toString('base64url')
    const proofToken = `header.${claims}.signature`
    const activeProofSessions = new Set([proofToken])
    const verified = new Set<string>()
    server.use(
      http.post(
        `${supabaseUrl}/rest/v1/rpc/account_deletion_proof`,
        async ({ request }) => {
          const body = (await request.json()) as Record<string, string>
          if (
            body.intent !== intent ||
            body.account !== account ||
            body.session !== session
          ) {
            return HttpResponse.json({ status: 'invalid_intent' })
          }
          if (body.operation === 'exchange')
            return HttpResponse.json({ status: 'exchange', verifier })
          if (
            body.operation === 'verified' &&
            !activeProofSessions.has(proofToken)
          ) {
            verified.add(intent)
            return HttpResponse.json({ status: 'verified' })
          }
          return HttpResponse.json({ status: 'invalid_intent' })
        },
      ),
      http.post(`${supabaseUrl}/auth/v1/token`, async ({ request }) => {
        expect(new URL(request.url).searchParams.get('grant_type')).toBe('pkce')
        expect(await request.json()).toEqual({
          auth_code: code,
          code_verifier: verifier,
        })
        return HttpResponse.json({
          access_token: proofToken,
          user: { id: account },
        })
      }),
      http.post(`${supabaseUrl}/auth/v1/logout`, ({ request }) => {
        const token =
          request.headers.get('authorization')?.replace('Bearer ', '') ?? ''
        if (
          new URL(request.url).searchParams.get('scope') !== 'local' ||
          !activeProofSessions.delete(token)
        ) {
          return new HttpResponse(null, { status: 403 })
        }
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const response = await createAccountDeletionEndpoint(settings)(
      version === 'v1'
        ? request({ code }, `/v1/intents/${intent}/verify`)
        : request({ action: 'verify', intent, code }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'verified' })
    expect(verified.has(intent)).toBe(true)
  },
)

it.each(['legacy', 'v1'])(
  "returns cancelled and removes the initiating session's unclaimed intent ($0)",
  async (version) => {
    const { account, session, settings, supabaseUrl, request } =
      mockSignedInAccountAndBuildRequest()
    const intent = crypto.randomUUID()
    const activeIntents = new Set([intent])
    server.use(
      http.post(
        `${supabaseUrl}/rest/v1/rpc/account_deletion_proof`,
        async ({ request }) => {
          const body = (await request.json()) as Record<string, string>
          if (
            body.operation === 'cancel' &&
            body.account === account &&
            body.session === session &&
            activeIntents.delete(body.intent)
          ) {
            return HttpResponse.json({ status: 'cancelled' })
          }
          return HttpResponse.json({ status: 'invalid_intent' })
        },
      ),
    )

    const response = await createAccountDeletionEndpoint(settings)(
      version === 'v1'
        ? request(undefined, `/v1/intents/${intent}/cancel`)
        : request({ action: 'cancel', intent }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'cancelled' })
    expect(activeIntents.has(intent)).toBe(false)
  },
)

it.each(['legacy', 'v1'])(
  'returns 429 with the verification limit error when the email send limit is reached ($0)',
  async (version) => {
    const { settings, supabaseUrl, request } =
      mockSignedInAccountAndBuildRequest()
    server.use(
      http.post(`${supabaseUrl}/rest/v1/rpc/account_deletion_proof`, () =>
        HttpResponse.json({ status: 'rate_limited' }),
      ),
    )

    const response = await createAccountDeletionEndpoint(settings)(
      version === 'v1'
        ? request({ app: 'prototype' }, '/v1/intents')
        : request({ action: 'begin', app: 'playground' }),
    )

    expect(response.status).toBe(429)
    if (version === 'v1') {
      expect(response.headers.get('content-type')).toBe(
        'application/problem+json',
      )
      expect(await response.json()).toMatchObject({
        type: 'about:blank',
        status: 429,
        code: 'VERIFICATION_LIMITED',
      })
    } else {
      expect(await response.json()).toEqual({ error: 'rate_limited' })
    }
  },
)

it('returns 202 when cancellation reports a pending deletion', async () => {
  const { settings, supabaseUrl, request } =
    mockSignedInAccountAndBuildRequest()
  server.use(
    http.post(`${supabaseUrl}/rest/v1/rpc/account_deletion_proof`, () =>
      HttpResponse.json({ status: 'pending' }),
    ),
  )

  const response = await createAccountDeletionEndpoint(settings)(
    request({ action: 'cancel', intent: crypto.randomUUID() }),
  )

  expect(response.status).toBe(202)
  expect(await response.json()).toEqual({ status: 'pending' })
})

it('returns preflight headers allowing Authorization from the configured reader origin', async () => {
  const { settings, supabaseUrl } = mockSignedInAccountAndBuildRequest()
  const endpoint = createAccountDeletionEndpoint(settings)
  const response = await endpoint(
    new Request(`${supabaseUrl}/functions/v1/account-deletion`, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://reader.example',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type',
      },
    }),
  )

  expect(response.status).toBe(204)
  expect(response.headers.get('access-control-allow-origin')).toBe(
    'https://reader.example',
  )
  expect(response.headers.get('access-control-allow-headers')).toContain(
    'authorization',
  )
})

it('returns 409 and revokes the proof session when the callback belongs to another account', async () => {
  const { settings, supabaseUrl, request } =
    mockSignedInAccountAndBuildRequest()
  const other = crypto.randomUUID()
  const claims = Buffer.from(
    JSON.stringify({ sub: other, session_id: crypto.randomUUID() }),
  ).toString('base64url')
  const proofToken = `header.${claims}.signature`
  const temporarySessions = new Set([proofToken])
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/account_deletion_proof`,
      async ({ request }) => {
        const body = (await request.json()) as Record<string, string>
        expect(body.operation).toBe('exchange')
        return HttpResponse.json({
          status: 'exchange',
          verifier: 'a'.repeat(64),
        })
      },
    ),
    http.post(`${supabaseUrl}/auth/v1/token`, () =>
      HttpResponse.json({ access_token: proofToken, user: { id: other } }),
    ),
    http.post(`${supabaseUrl}/auth/v1/logout`, ({ request }) => {
      temporarySessions.delete(
        request.headers.get('authorization')?.replace('Bearer ', '') ?? '',
      )
      return new HttpResponse(null, { status: 204 })
    }),
  )

  const response = await createAccountDeletionEndpoint(settings)(
    request({
      action: 'verify',
      intent: crypto.randomUUID(),
      code: crypto.randomUUID(),
    }),
  )

  expect(response.status).toBe(409)
  expect(temporarySessions.size).toBe(0)
})

it.each([
  {
    claim: 'invalid_intent',
    status: 409,
    body: { error: 'invalid_intent' },
  },
  { claim: 'pending', status: 202, body: { status: 'pending' } },
])(
  'returns $status when the claim reports $claim and skips the deletion request',
  async ({ claim, status, body }) => {
    const { account, session, settings, supabaseUrl, request } =
      mockSignedInAccountAndBuildRequest()
    const intent = crypto.randomUUID()
    const claimRequest = vi.fn()
    const deleteAccount = vi.fn()
    server.use(
      http.post(
        `${supabaseUrl}/rest/v1/rpc/claim_account_deletion`,
        async ({ request }) => {
          claimRequest(await request.json())
          return HttpResponse.json(claim)
        },
      ),
      http.delete(`${supabaseUrl}/auth/v1/admin/users/:id`, ({ params }) => {
        deleteAccount(params.id)
        return HttpResponse.json({})
      }),
    )

    const response = await createAccountDeletionEndpoint(settings)(
      request({ action: 'confirm', intent }),
    )

    expect(deleteAccount).not.toHaveBeenCalled()
    expect(response.status).toBe(status)
    expect(await response.json()).toEqual(body)
    expect(claimRequest).toHaveBeenCalledExactlyOnceWith({
      account,
      session,
      intent,
    })
  },
)

it.each(['legacy', 'v1'])(
  'returns an empty 204 and deletes the signed-in account after claiming its intent ($0)',
  async (version) => {
    const account = crypto.randomUUID()
    const session = crypto.randomUUID()
    const intent = crypto.randomUUID()
    const claims = Buffer.from(
      JSON.stringify({ sub: account, session_id: session }),
    ).toString('base64url')
    const token = `header.${claims}.signature`
    const supabaseUrl = 'https://supabase.example'
    const auth = 'Bearer service-role'
    const accounts = new Set([account])
    let intentClaimed = false

    server.use(
      http.get(`${supabaseUrl}/auth/v1/user`, ({ request }) =>
        request.headers.get('authorization') === `Bearer ${token}`
          ? HttpResponse.json({ id: account })
          : new HttpResponse(null, { status: 401 }),
      ),
      http.post(
        `${supabaseUrl}/rest/v1/rpc/account_deletion_session_active`,
        async ({ request }) => {
          const body = (await request.json()) as {
            account?: string
            session?: string
          }
          return HttpResponse.json(
            request.headers.get('authorization') === auth &&
              body.account === account &&
              body.session === session,
          )
        },
      ),
      http.post(
        `${supabaseUrl}/rest/v1/rpc/claim_account_deletion`,
        async ({ request }) => {
          const body = (await request.json()) as {
            account?: string
            session?: string
            intent?: string
          }
          intentClaimed =
            request.headers.get('authorization') === auth &&
            body.account === account &&
            body.session === session &&
            body.intent === intent

          return HttpResponse.json(intentClaimed ? 'claimed' : 'invalid_intent')
        },
      ),
      http.delete(
        `${supabaseUrl}/auth/v1/admin/users/:id`,
        ({ params, request }) =>
          intentClaimed &&
          request.headers.get('authorization') === auth &&
          typeof params.id === 'string' &&
          accounts.delete(params.id)
            ? HttpResponse.json({})
            : new HttpResponse(null, { status: 403 }),
      ),
    )
    const endpoint = createAccountDeletionEndpoint({
      supabaseUrl,
      publicKey: 'publishable-key',
      serviceRoleKey: 'service-role',
    })
    const response = await endpoint(
      new Request(
        `${supabaseUrl}/functions/v1/account-deletion${version === 'v1' ? `/v1/intents/${intent}/confirm` : ''}`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` },
          ...(version === 'legacy'
            ? { body: JSON.stringify({ action: 'confirm', intent }) }
            : {}),
        },
      ),
    )

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect(accounts.has(account)).toBe(false)
  },
)

it.each([
  {
    failure: 'HTTP 503',
    provider: 503,
    rejected: false,
    outcome: 'pending',
    status: 202,
  },
  {
    failure: 'HTTP 503',
    provider: 503,
    rejected: false,
    outcome: 'deleted',
    status: 204,
  },
  {
    failure: 'HTTP 403',
    provider: 403,
    rejected: true,
    outcome: 'invalid_intent',
    status: 409,
  },
  {
    failure: 'a network error',
    provider: 0,
    rejected: false,
    outcome: 'pending',
    status: 202,
  },
])(
  'returns $status for a reconciliation of $outcome after $failure and requests deletion once',
  async ({ provider, rejected, outcome, status }) => {
    const { account, session, settings, supabaseUrl, request } =
      mockSignedInAccountAndBuildRequest()
    const intent = crypto.randomUUID()
    const reconcile = vi.fn()
    const remove = vi.fn()
    let claimed = false

    server.use(
      http.post(`${supabaseUrl}/rest/v1/rpc/claim_account_deletion`, () => {
        if (claimed)
          return HttpResponse.json(
            outcome === 'pending' ? 'pending' : 'invalid_intent',
          )
        claimed = true
        return HttpResponse.json('claimed')
      }),
      http.delete(`${supabaseUrl}/auth/v1/admin/users/:id`, ({ params }) => {
        remove(params.id)
        if (!provider) return HttpResponse.error()
        return HttpResponse.json(
          { reason: 'private-provider-detail' },
          { status: provider },
        )
      }),
      http.post(
        `${supabaseUrl}/rest/v1/rpc/reconcile_account_deletion`,
        async ({ request }) => {
          reconcile(await request.json(), request.headers.get('authorization'))
          return HttpResponse.json(outcome)
        },
      ),
    )

    const endpoint = createAccountDeletionEndpoint(settings)
    const first = await endpoint(request({ action: 'confirm', intent }))
    const repeated = await endpoint(request({ action: 'confirm', intent }))

    expect(first.status).toBe(status)
    expect(await first.text()).not.toContain('private-provider-detail')
    expect(repeated.status).toBe(outcome === 'pending' ? 202 : 409)
    expect(remove).toHaveBeenCalledExactlyOnceWith(account)
    expect(reconcile).toHaveBeenCalledExactlyOnceWith(
      { account, session, intent, provider_rejected: rejected },
      'Bearer service-role',
    )
  },
)
