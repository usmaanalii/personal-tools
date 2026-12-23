import { expect, it, vi } from 'vitest'
import {
  assertDocumentedResponse,
  getDocumentedOperation,
} from '../../tests/openapi.ts'
import { accountDeletionHandler } from '../handler'

function buildConfirmationRequest(
  intent = crypto.randomUUID(),
  token?: string,
  body?: unknown,
) {
  return new Request(
    `https://example.com/functions/v1/account-deletion/v1/intents/${intent}/confirm`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    },
  )
}

function buildSession() {
  return { accountId: crypto.randomUUID(), sessionId: crypto.randomUUID() }
}

it('returns 405 with Allow: POST for GET', async () => {
  const response = await accountDeletionHandler(
    new Request('https://example.com/functions/v1/account-deletion/v1/intents'),
    {
      authenticate: async () => buildSession(),
      confirm: async () => 'deleted',
    },
  )

  expect(response.status).toBe(405)
  expect(response.headers.get('allow')).toBe('POST')
})

it('returns 401 with AUTHENTICATION_REQUIRED for an unauthenticated confirmation', async () => {
  const confirm = vi.fn(async () => 'deleted' as const)
  const request = buildConfirmationRequest()

  const response = await accountDeletionHandler(request, {
    authenticate: async () => undefined,
    confirm,
  })
  const body: unknown = await response.json()

  expect(response.status).toBe(401)
  expect(body).toMatchObject({ code: 'AUTHENTICATION_REQUIRED' })
  expect(confirm).not.toHaveBeenCalled()
  expect(getDocumentedOperation(request).security).toEqual([{ userBearer: [] }])
  assertDocumentedResponse(request, response, body)
})

it('returns 400 with INVALID_REQUEST when a signed-in caller supplies a deletion target', async () => {
  const confirm = vi.fn(async () => 'deleted' as const)

  const response = await accountDeletionHandler(
    buildConfirmationRequest(undefined, 'test-session', {
      target: crypto.randomUUID(),
    }),
    {
      authenticate: async () => buildSession(),
      confirm,
    },
  )

  expect(response.status).toBe(400)
  expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' })
  expect(confirm).not.toHaveBeenCalled()
})

it('returns 409 with INVALID_INTENT when confirmation reports an invalid intent', async () => {
  const response = await accountDeletionHandler(
    buildConfirmationRequest(undefined, 'test-session'),
    {
      authenticate: async () => buildSession(),
      confirm: async () => 'invalid_intent',
    },
  )

  expect(response.status).toBe(409)
  expect(await response.json()).toMatchObject({ code: 'INVALID_INTENT' })
})

it('returns an empty 204 when the signed-in session confirms its intent', async () => {
  const signedIn = buildSession()
  const intent = crypto.randomUUID()
  const request = buildConfirmationRequest(intent, 'test-session')

  const response = await accountDeletionHandler(request, {
    authenticate: async () => signedIn,
    confirm: async (actor, candidate) =>
      actor.accountId === signedIn.accountId &&
      actor.sessionId === signedIn.sessionId &&
      candidate === intent
        ? 'deleted'
        : 'invalid_intent',
  })

  expect(response.status).toBe(204)
  expect(await response.text()).toBe('')
  assertDocumentedResponse(request, response, undefined)
})

it('returns 202 with pending status when confirmation reports a pending deletion', async () => {
  const request = buildConfirmationRequest(undefined, 'test-session')

  const response = await accountDeletionHandler(request, {
    authenticate: async () => buildSession(),
    confirm: async () => 'pending',
  })
  const body: unknown = await response.json()

  expect(response.status).toBe(202)
  expect(body).toEqual({ status: 'pending' })
  assertDocumentedResponse(request, response, body)
})

it('returns 503 with DELETION_UNAVAILABLE when session verification throws', async () => {
  const response = await accountDeletionHandler(
    buildConfirmationRequest(undefined, 'test-session'),
    {
      authenticate: async () => {
        throw new Error('Provider connection details')
      },
      confirm: async () => 'deleted',
    },
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toMatchObject({ code: 'DELETION_UNAVAILABLE' })
})

it('returns 503 with DELETION_UNAVAILABLE when confirmation throws', async () => {
  const response = await accountDeletionHandler(
    buildConfirmationRequest(undefined, 'test-session'),
    {
      authenticate: async () => buildSession(),
      confirm: async () => {
        throw new Error('Private database details')
      },
    },
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toMatchObject({ code: 'DELETION_UNAVAILABLE' })
})

it('returns 400 for an otherwise valid intent request that exceeds the body budget', async () => {
  const begin = vi.fn(async () => ({
    status: 'sent' as const,
    intent: crypto.randomUUID(),
  }))
  const request = new Request(
    'https://example.com/functions/v1/account-deletion/v1/intents',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer test-session',
      },
      body: `${' '.repeat(4096)}{"app":"prototype"}`,
    },
  )

  const response = await accountDeletionHandler(request, {
    authenticate: async () => buildSession(),
    confirm: async () => 'deleted',
    begin,
  })

  expect(response.status).toBe(400)
  expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' })
  expect(begin).not.toHaveBeenCalled()
})
