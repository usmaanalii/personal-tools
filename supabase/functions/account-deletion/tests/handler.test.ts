import { expect, it, vi } from 'vitest'
import {
  assertDocumentedRequest,
  assertDocumentedResponse,
  getDocumentedOperation,
} from '../../tests/openapi.ts'
import { accountDeletionHandler } from '../handler'

function buildDeletionRequest(body: unknown, token?: string) {
  return new Request('https://example.com/functions/v1/account-deletion', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
}

function buildSession() {
  return { accountId: crypto.randomUUID(), sessionId: crypto.randomUUID() }
}

it('returns 405 with Allow: POST for GET', async () => {
  const response = await accountDeletionHandler(
    new Request('https://example.com/functions/v1/account-deletion'),
    {
      authenticate: async () => buildSession(),
      confirm: async () => 'deleted',
    },
  )

  expect(response.status).toBe(405)
  expect(response.headers.get('allow')).toBe('POST')
})

it('returns 401 with authentication_required for an unauthenticated confirmation', async () => {
  const confirm = vi.fn(async () => 'deleted' as const)
  const request = buildDeletionRequest({
    action: 'confirm',
    intent: crypto.randomUUID(),
  })

  const response = await accountDeletionHandler(request, {
    authenticate: async () => undefined,
    confirm,
  })
  const body: unknown = await response.json()

  expect(response.status).toBe(401)
  expect(body).toEqual({ error: 'authentication_required' })
  expect(confirm).not.toHaveBeenCalled()
  expect(getDocumentedOperation(request).security).toEqual([{ userBearer: [] }])
  assertDocumentedResponse(request, response, body)
})

it('returns 400 with invalid_request when a signed-in caller supplies a deletion target', async () => {
  const confirm = vi.fn(async () => 'deleted' as const)

  const response = await accountDeletionHandler(
    buildDeletionRequest(
      {
        action: 'confirm',
        intent: crypto.randomUUID(),
        target: crypto.randomUUID(),
      },
      'test-session',
    ),
    {
      authenticate: async () => buildSession(),
      confirm,
    },
  )

  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: 'invalid_request' })
  expect(confirm).not.toHaveBeenCalled()
})

it('returns 409 with invalid_intent when confirmation reports an invalid intent', async () => {
  const response = await accountDeletionHandler(
    buildDeletionRequest(
      {
        action: 'confirm',
        intent: crypto.randomUUID(),
      },
      'test-session',
    ),
    {
      authenticate: async () => buildSession(),
      confirm: async () => 'invalid_intent',
    },
  )

  expect(response.status).toBe(409)
  expect(await response.json()).toEqual({ error: 'invalid_intent' })
})

it('returns an empty 204 when the signed-in session confirms its intent', async () => {
  const signedIn = buildSession()
  const intent = crypto.randomUUID()
  const response = await accountDeletionHandler(
    buildDeletionRequest({ action: 'confirm', intent }, 'test-session'),
    {
      authenticate: async () => signedIn,
      confirm: async (actor, candidate) =>
        actor.accountId === signedIn.accountId &&
        actor.sessionId === signedIn.sessionId &&
        candidate === intent
          ? 'deleted'
          : 'invalid_intent',
    },
  )

  expect(response.status).toBe(204)
  expect(await response.text()).toBe('')
})

it('returns 202 with pending status when confirmation reports a pending deletion', async () => {
  const confirmation = { action: 'confirm', intent: crypto.randomUUID() }
  const request = buildDeletionRequest(confirmation, 'test-session')

  const response = await accountDeletionHandler(request, {
    authenticate: async () => buildSession(),
    confirm: async () => 'pending',
  })
  const body: unknown = await response.json()

  expect(response.status).toBe(202)
  expect(body).toEqual({ status: 'pending' })
  assertDocumentedRequest(request, confirmation)
  assertDocumentedResponse(request, response, body)
})

it('returns 503 with verification_unavailable when session verification throws', async () => {
  const response = await accountDeletionHandler(
    buildDeletionRequest(
      {
        action: 'confirm',
        intent: crypto.randomUUID(),
      },
      'test-session',
    ),
    {
      authenticate: async () => {
        throw new Error('Provider connection details')
      },
      confirm: async () => 'deleted',
    },
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ error: 'verification_unavailable' })
})

it('returns 503 with confirmation_unavailable when confirmation throws', async () => {
  const response = await accountDeletionHandler(
    buildDeletionRequest(
      {
        action: 'confirm',
        intent: crypto.randomUUID(),
      },
      'test-session',
    ),
    {
      authenticate: async () => buildSession(),
      confirm: async () => {
        throw new Error('Private database details')
      },
    },
  )

  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ error: 'confirmation_unavailable' })
})
