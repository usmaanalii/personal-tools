import { AccountDeletionCancelledSchema } from '@scratch-pages/api-contracts/account-deletion'
import { ProblemDetailsSchema } from '@scratch-pages/api-contracts/error'
import { expect, test } from 'vitest'
import {
  createIntent,
  getIntent,
  request,
  signIn,
  createUser,
} from '../../tests/local-stack.ts'

test('the original session cancels its intent, expires it and clears the verifier', async () => {
  const { id, session } = await createIntent()

  const response = await request(
    `/functions/v1/account-deletion/v1/intents/${id}/cancel`,
    session.token,
    'POST',
  )
  const body: unknown = await response.json()

  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('application/json')
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(body).toEqual({ status: 'cancelled' })
  AccountDeletionCancelledSchema.parse(body)
  expect(getIntent(id)).toMatchObject({ expired: true, hasVerifier: false })
})

test.each(['a different account', 'a second session'])(
  '%s receives INVALID_INTENT and leaves the original intent unchanged',
  async (scenario) => {
    const { id, before, user, session } = await createIntent()
    const other = await signIn(
      scenario === 'a second session' ? user : await createUser(),
    )

    expect(other.sessionId).not.toBe(session.sessionId)
    expect(other.userId === session.userId).toBe(
      scenario === 'a second session',
    )
    expect(getIntent(id)).toEqual(before)

    const response = await request(
      `/functions/v1/account-deletion/v1/intents/${id}/cancel`,
      other.token,
      'POST',
    )

    const raw: unknown = await response.json()
    const problem = ProblemDetailsSchema.strict().parse(raw)

    expect(response.status).toBe(409)
    expect(response.headers.get('content-type')).toContain(
      'application/problem+json',
    )
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(problem).toMatchObject({ status: 409, code: 'INVALID_INTENT' })
    expect(getIntent(id)).toEqual(before)
  },
)

test('the handler returns 401 for an API key alone and leaves the intent unchanged', async () => {
  const { id, before } = await createIntent()

  const response = await request(
    `/functions/v1/account-deletion/v1/intents/${id}/cancel`,
    undefined,
    'POST',
  )
  const problem = ProblemDetailsSchema.strict().parse(await response.json())

  expect(response.status).toBe(401)
  expect(response.headers.get('content-type')).toContain(
    'application/problem+json',
  )
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(problem).toMatchObject({
    status: 401,
    code: 'AUTHENTICATION_REQUIRED',
  })
  expect(getIntent(id)).toEqual(before)
})

test('the gateway returns 401 for a malformed bearer and leaves the intent unchanged', async () => {
  const token = 'invalid'
  const code = 'UNAUTHORIZED_INVALID_JWT_FORMAT'
  const { id, before } = await createIntent()

  const response = await request(
    `/functions/v1/account-deletion/v1/intents/${id}/cancel`,
    token,
    'POST',
  )

  expect(response.status).toBe(401)
  expect(response.headers.get('content-type')).toContain('application/json')
  expect(response.headers.get('sb-error-code')).toBe(code)
  expect(await response.json()).toMatchObject({ code })
  expect(getIntent(id)).toEqual(before)
})
