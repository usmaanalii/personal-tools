import { HttpResponse, http } from 'msw'
import { expect, it } from 'vitest'
import { authenticateAccountDeletion } from '../authenticate'
import { accountDeletionHandler } from '../handler'
import { server } from '../../tests/server'

function mockAccountAndBuildRequest({ anonymous = false } = {}) {
  const accountId = crypto.randomUUID()
  const sessionId = crypto.randomUUID()
  const claims = Buffer.from(
    JSON.stringify({ sub: accountId, session_id: sessionId }),
  ).toString('base64url')
  const token = `eyJhbGciOiJIUzI1NiJ9.${claims}.test-signature`
  server.use(
    http.get('https://supabase.example/auth/v1/user', ({ request }) => {
      if (request.headers.get('authorization') !== `Bearer ${token}`) {
        return HttpResponse.json({}, { status: 401 })
      }
      return HttpResponse.json({ id: accountId, is_anonymous: anonymous })
    }),
  )
  return {
    accountId,
    sessionId,
    request: new Request(
      'https://supabase.example/functions/v1/account-deletion',
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'confirm',
          intent: crypto.randomUUID(),
        }),
      },
    ),
  }
}

it('returns 401 for a recognised token with an inactive session', async () => {
  const { request } = mockAccountAndBuildRequest()

  const response = await accountDeletionHandler(request, {
    authenticate: authenticateAccountDeletion({
      supabaseUrl: 'https://supabase.example',
      apiKey: 'test-publishable-key',
      sessionIsActive: async () => false,
    }),
    confirm: async () => 'deleted',
  })

  expect(response.status).toBe(401)
})

it('returns 401 for an anonymous account with an active session', async () => {
  const { request } = mockAccountAndBuildRequest({ anonymous: true })

  const response = await accountDeletionHandler(request, {
    authenticate: authenticateAccountDeletion({
      supabaseUrl: 'https://supabase.example',
      apiKey: 'test-publishable-key',
      sessionIsActive: async () => true,
    }),
    confirm: async () => 'deleted',
  })

  expect(response.status).toBe(401)
})

it('returns 503 with verification_unavailable when the auth provider is unavailable', async () => {
  const { request } = mockAccountAndBuildRequest()
  server.use(
    http.get('https://supabase.example/auth/v1/user', () =>
      HttpResponse.json(
        { detail: 'private provider details' },
        { status: 503 },
      ),
    ),
  )

  const response = await accountDeletionHandler(request, {
    authenticate: authenticateAccountDeletion({
      supabaseUrl: 'https://supabase.example',
      apiKey: 'test-publishable-key',
      sessionIsActive: async () => true,
    }),
    confirm: async () => 'deleted',
  })

  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ error: 'verification_unavailable' })
})
