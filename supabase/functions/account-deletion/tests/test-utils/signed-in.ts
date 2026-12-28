import { HttpResponse, http } from 'msw'
import { server } from '../../../tests/server'

export function mockSignedInAccountAndBuildRequest() {
  const account = crypto.randomUUID()
  const session = crypto.randomUUID()
  const supabaseUrl = 'https://supabase.example'
  const settings = {
    supabaseUrl,
    publicKey: 'publishable-key',
    serviceRoleKey: 'service-role',
    callbacks: {
      prototype: 'https://reader.example/quran-translation-grammar/',
    },
  }
  const claims = Buffer.from(
    JSON.stringify({ sub: account, session_id: session }),
  ).toString('base64url')
  const token = `header.${claims}.signature`
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, () =>
      HttpResponse.json({ id: account }),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/account_deletion_session_active`,
      () => HttpResponse.json(true),
    ),
  )
  const request = (body: unknown, suffix = '') =>
    new Request(`${supabaseUrl}/functions/v1/account-deletion${suffix}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body: JSON.stringify(body),
    })
  return { account, session, settings, supabaseUrl, request }
}
