import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { server } from '../../test/server'
import { GET } from './account-deletion/callback/route'
import { POST } from './account-deletion/route'

const site = 'https://lab.example.test'
const project = 'https://project.supabase.co'
const endpoint = `${project}/functions/v1/account-deletion`
const path = '/auth/account-deletion'
const intent = '67c6a5d2-4022-4238-a0b5-5c520f2b8eba'
const session = 'next-lab-access=original; next-lab-refresh=refresh'

beforeEach(() => {
  vi.stubEnv('AUTH_ORIGIN', site)
  vi.stubEnv('SUPABASE_URL', project)
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_fixture')
  vi.stubEnv('ACCOUNT_DELETION_ENABLED', 'true')
  server.use(
    http.get(`${project}/auth/v1/user`, () =>
      HttpResponse.json({ id: 'account', email: 'reader@example.test' }),
    ),
  )
})

function submit(
  body: unknown,
  {
    cookie = session,
    origin = site,
  }: { cookie?: string; origin?: string } = {},
) {
  return POST(
    new NextRequest(`${site}${path}`, {
      method: 'POST',
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

function followProof(cookie = session) {
  return GET(
    new NextRequest(
      `${site}${path}/callback?deletion_intent=${intent}&code=proof-code`,
      { headers: { cookie } },
    ),
  )
}

it('returns 401 for guests, 403 for cross-origin requests and 400 for an unexpected account ID', async () => {
  const begin = { action: 'begin' }

  expect((await submit(begin, { cookie: '' })).status).toBe(401)
  expect(
    (await submit(begin, { origin: 'https://outside.example' })).status,
  ).toBe(403)
  expect(
    (await submit({ action: 'confirm', intent, accountId: 'other' })).status,
  ).toBe(400)
})

it('preserves the initiating session and removes proof parameters from the return URL', async () => {
  const command = vi.fn()
  server.use(
    http.post(
      `${endpoint}/v1/intents/${intent}/verify`,
      async ({ request }) => {
        command(await request.json(), request.headers.get('authorization'))
        return HttpResponse.json({ status: 'verified' })
      },
    ),
  )

  const response = await followProof()

  expect(command).toHaveBeenCalledExactlyOnceWith(
    { code: 'proof-code' },
    'Bearer original',
  )
  expect(response.status).toBe(303)
  expect(response.headers.get('location')).toBe(`${site}/profile`)
  expect(response.headers.get('referrer-policy')).toBe('no-referrer')
  expect(response.cookies.get('next-lab-deletion')?.httpOnly).toBe(true)
  expect(response.cookies.has('next-lab-access')).toBe(false)
  expect(response.cookies.has('next-lab-refresh')).toBe(false)
})

it.each([
  { status: 503, result: 'unavailable' },
  { status: 429, result: 'rate-limited' },
])(
  'redirects verification HTTP $status to $result without issuing proof',
  async ({ status, result }) => {
    server.use(
      http.post(`${endpoint}/v1/intents/${intent}/verify`, () =>
        HttpResponse.json({ status: 'verified' }, { status }),
      ),
    )

    const response = await followProof()

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      `${site}/?deletion=${result}#account`,
    )
    expect(response.headers.getSetCookie()).toEqual([])
  },
)

it.each(['different-session', 'replayed'])(
  'redirects to the invalid-link account state when the service rejects proof (%s bearer)',
  async (token) => {
    server.use(
      http.post(
        `${endpoint}/v1/intents/${intent}/verify`,
        () => new HttpResponse(null, { status: 409 }),
      ),
    )

    const response = await followProof(`next-lab-access=${token}`)

    expect(response.headers.get('location')).toBe(
      `${site}/?deletion=invalid#account`,
    )
    expect(response.headers.getSetCookie()).toEqual([])
  },
)

it('returns a sent intent and clears its proof on cancellation while preserving both auth cookies', async () => {
  const requests = vi.fn()
  server.use(
    http.post(`${endpoint}/v1/intents`, async ({ request }) => {
      requests(await request.json())
      return HttpResponse.json({ status: 'sent', intent }, { status: 201 })
    }),
    http.post(
      `${endpoint}/v1/intents/${intent}/cancel`,
      async ({ request }) => {
        requests(await request.text())
        return HttpResponse.json({ status: 'cancelled' })
      },
    ),
  )

  const sent = await submit({ action: 'begin' })
  const response = await submit({ action: 'cancel', intent })

  expect(sent.status).toBe(201)
  expect(await sent.json()).toEqual({ status: 'sent', intent })
  expect(requests.mock.calls).toEqual([[{ app: 'next' }], ['']])
  expect(await response.json()).toEqual({ status: 'cancelled' })
  expect(response.cookies.get('next-lab-deletion')?.maxAge).toBe(0)
  expect(response.cookies.has('next-lab-access')).toBe(false)
  expect(response.cookies.has('next-lab-refresh')).toBe(false)
})

it('keeps the session for a pending result and clears it only on confirmed deletion', async () => {
  server.use(
    http.post(
      `${endpoint}/v1/intents/${intent}/confirm`,
      async ({ request }) => {
        expect(await request.text()).toBe('')

        return HttpResponse.json({ status: 'pending' }, { status: 202 })
      },
      { once: true },
    ),
    http.post(
      `${endpoint}/v1/intents/${intent}/confirm`,
      () => new HttpResponse(null, { status: 204 }),
    ),
  )

  const pending = await submit({ action: 'confirm', intent })
  const deleted = await submit({ action: 'confirm', intent })

  expect(pending.status).toBe(202)
  expect(await pending.json()).toEqual({ status: 'pending' })
  expect(pending.headers.getSetCookie()).toEqual([])
  expect(deleted.status).toBe(204)
  expect(deleted.cookies.get('next-lab-access')?.maxAge).toBe(0)
  expect(deleted.cookies.get('next-lab-refresh')?.maxAge).toBe(0)
  expect(deleted.cookies.get('next-lab-deletion')?.maxAge).toBe(0)
})

it('returns 400 without requesting an intent when the same-origin command is oversized', async () => {
  const begin = vi.fn(() =>
    HttpResponse.json({ status: 'sent', intent }, { status: 201 }),
  )
  server.use(http.post(`${endpoint}/v1/intents`, begin))
  const request = new NextRequest(`${site}${path}`, {
    method: 'POST',
    headers: {
      origin: site,
      cookie: session,
      'content-type': 'application/json',
    },
    body: `${' '.repeat(4096)}{"action":"begin"}`,
  })

  const response = await POST(request)

  expect(response.status).toBe(400)
  expect(begin).not.toHaveBeenCalled()
})

it('returns 502 without clearing the session when the deletion backend exceeds its deadline', async () => {
  const timeout = AbortSignal.timeout.bind(AbortSignal)
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) =>
    timeout(ms === 30_000 ? 50 : ms),
  )
  server.use(
    http.post(`${endpoint}/v1/intents/${intent}/confirm`, async () => {
      await delay(100)
      return new HttpResponse(null, { status: 204 })
    }),
  )

  const response = await submit({ action: 'confirm', intent })

  expect(response.status).toBe(502)
  expect(response.headers.get('set-cookie')).toBeNull()
})
