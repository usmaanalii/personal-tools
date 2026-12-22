import { HttpResponse, http } from 'msw'
import { expect, test } from 'vitest'
import { vocabularyIdentityVersion } from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
import { server } from '../../tests/server.ts'
import {
  authorization,
  createTestLearningEndpoint,
  identity,
  mockSignedInOwner,
  occurrence,
  ownerId,
  supabaseUrl,
} from '../test-utils/learning.ts'

test('POST status returns ordered known, unknown and unresolved occurrences with private caching', async () => {
  const unknown = '2:2:3'
  const unresolved = '2:2:999'
  const endpoint = createTestLearningEndpoint({
    entries: { [occurrence]: identity, [unknown]: 'بَاب' },
  })
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      ({ request }) =>
        request.headers.get('authorization') === authorization
          ? HttpResponse.json([identity])
          : new HttpResponse(null, { status: 401 }),
    ),
  )

  const response = await endpoint(
    buildResourceRequest('/status', {
      method: 'POST',
      body: JSON.stringify({ occurrences: [occurrence, unresolved, unknown] }),
    }),
  )

  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toEqual({
    items: [
      { occurrence, status: 'known' },
      { occurrence: unresolved, status: 'unresolved' },
      { occurrence: unknown, status: 'unknown' },
    ],
  })
})

function buildResourceRequest(
  suffix = '',
  {
    method = 'GET',
    body,
    token = authorization,
    origin,
  }: {
    readonly method?: string
    readonly body?: string
    readonly token?: string
    readonly origin?: string
  } = {},
) {
  return new Request(
    `${supabaseUrl}/functions/v1/prototype-quran-vocabulary-learning/v1/me/learned-words${suffix}`,
    {
      method,
      headers: {
        ...(token && { authorization: token }),
        ...(origin && { origin }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body,
    },
  )
}

test('POST status returns private 400 Problem Details for an oversized JSON body', async () => {
  const endpoint = createTestLearningEndpoint()
  mockSignedInOwner()
  const body = ' '.repeat(4096) + JSON.stringify({ occurrences: [occurrence] })

  const response = await endpoint(
    buildResourceRequest('/status', { method: 'POST', body }),
  )

  expect(response.status).toBe(400)
  expect(response.headers.get('content-type')).toBe('application/problem+json')
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toMatchObject({
    type: 'about:blank',
    status: 400,
    code: 'INVALID_REQUEST',
  })
})

test('PUT learns the canonical occurrence for the verified session with a zero-byte stream', async () => {
  const endpoint = createTestLearningEndpoint()
  const learnedAt = '2026-12-20T14:30:00.000Z'
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__learn_word`,
      async ({ request }) => {
        expect(await request.json()).toEqual({
          owner_id: ownerId,
          word_key: identity,
          word_version: vocabularyIdentityVersion,
          word_occurrence: occurrence,
        })

        return HttpResponse.json({ occurrence, learned_at: learnedAt })
      },
    ),
  )

  const response = await endpoint(
    buildResourceRequest(`/${occurrence}`, { method: 'PUT', body: '' }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ occurrence, learnedAt })
})

test('POST removals returns the stored receipt without requiring a translation', async () => {
  const endpoint = createTestLearningEndpoint({ meanings: {} })
  const removalId = '18300000-0000-4000-8000-000000000099'
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__remove_word`,
      async ({ request }) => {
        expect(await request.json()).toEqual({
          owner_id: ownerId,
          word_key: identity,
        })

        return HttpResponse.json(removalId)
      },
    ),
  )

  const response = await endpoint(
    buildResourceRequest(`/${occurrence}/removals`, { method: 'POST' }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ removalId })
})

test('POST undo binds the receipt to the resolved identity and returns 409 when superseded', async () => {
  const endpoint = createTestLearningEndpoint()
  const removalId = '18300000-0000-4000-8000-000000000099'
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__undo_remove_word`,
      async ({ request }) => {
        expect(await request.json()).toEqual({
          owner_id: ownerId,
          word_key: identity,
          expected_removal_id: removalId,
        })

        return HttpResponse.json({ occurrence: null, learned_at: null })
      },
    ),
  )

  const response = await endpoint(
    buildResourceRequest(`/${occurrence}/removals/${removalId}/undo`, {
      method: 'POST',
    }),
  )

  expect(response.status).toBe(409)
  expect(response.headers.get('content-type')).toBe('application/problem+json')
  expect(await response.json()).toMatchObject({
    status: 409,
    code: 'REMOVAL_CHANGED',
  })
})

test('GET library returns bounded pages, contextual meanings and an owner-bound continuation', async () => {
  const endpoint = createTestLearningEndpoint()
  const learnedAt = '2026-12-20T14:30:00.000Z'
  const another = {
    identity_key: 'مَلِك',
    occurrence: '1:4:1',
    learned_at: learnedAt,
  }
  const first = { identity_key: identity, occurrence, learned_at: learnedAt }
  const otherOwner = '18300000-0000-4000-8000-000000000002'
  const otherToken = 'Bearer other-session'
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, ({ request }) => {
      const token = request.headers.get('authorization')

      return HttpResponse.json({
        id: token === authorization ? ownerId : otherOwner,
        is_anonymous: false,
      })
    }),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__library_page`,
      async ({ request }) => {
        expect(request.headers.get('authorization')).toBe(authorization)
        expect(request.headers.get('apikey')).toBe('test-public-key')
        const args: unknown = await request.json()
        const isContinuation =
          typeof args === 'object' &&
          args !== null &&
          'after_key' in args &&
          args.after_key === identity
        expect(args).toEqual({
          page_limit: 1,
          after_key: isContinuation ? identity : null,
        })

        return HttpResponse.json({
          rows: isContinuation ? [another] : [first, another],
          total_learned: 2,
        })
      },
    ),
  )

  const page = await endpoint(buildResourceRequest('?limit=1'))
  const { items, nextCursor, totalLearned } = await page.json()
  const next = await endpoint(
    buildResourceRequest(`?limit=1&cursor=${encodeURIComponent(nextCursor)}`),
  )
  const other = await endpoint(
    buildResourceRequest(`?limit=1&cursor=${encodeURIComponent(nextCursor)}`, {
      token: otherToken,
    }),
  )
  const changedLimit = await endpoint(
    buildResourceRequest(`?limit=2&cursor=${encodeURIComponent(nextCursor)}`),
  )

  expect(page.status).toBe(200)
  expect(page.headers.get('cache-control')).toBe('no-store')
  expect(items).toEqual([
    { identityKey: identity, occurrence, learnedAt, meaning: 'the Book' },
  ])
  expect(totalLearned).toBe(2)
  expect(nextCursor).toEqual(expect.any(String))
  expect(await next.json()).toEqual({
    items: [
      {
        identityKey: another.identity_key,
        occurrence: another.occurrence,
        learnedAt,
        meaning: null,
      },
    ],
    totalLearned: 2,
    nextCursor: null,
  })
  expect(other.status).toBe(400)
  expect(changedLimit.status).toBe(400)
})

test('an unknown versioned path cannot dispatch a legacy learning action', async () => {
  const endpoint = createTestLearningEndpoint()
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      () => HttpResponse.json([identity]),
    ),
  )

  const response = await endpoint(
    buildResourceRequest('/status/extra', {
      method: 'POST',
      body: JSON.stringify({ action: 'page', occurrences: [occurrence] }),
    }),
  )

  expect(response.status).toBe(404)
  expect(await response.json()).toMatchObject({
    status: 404,
    code: 'ROUTE_NOT_FOUND',
  })
})

test('GET on the status route returns a 405 with its allowed methods', async () => {
  const endpoint = createTestLearningEndpoint()

  const response = await endpoint(buildResourceRequest('/status'))

  expect(response.status).toBe(405)
  expect(response.headers.get('allow')).toBe('POST, OPTIONS')
  expect(await response.json()).toMatchObject({
    status: 405,
    code: 'METHOD_NOT_ALLOWED',
  })
})

test('PUT resolves a URL-encoded canonical occurrence and returns 422 if its meaning is unavailable', async () => {
  const endpoint = createTestLearningEndpoint({ meanings: {} })
  mockSignedInOwner()

  const response = await endpoint(
    buildResourceRequest(`/${encodeURIComponent(occurrence)}`, {
      method: 'PUT',
    }),
  )

  expect(response.status).toBe(422)
  expect(await response.json()).toMatchObject({
    status: 422,
    code: 'OCCURRENCE_UNAVAILABLE',
  })
})

test.each([
  [
    'an anonymous account',
    () => HttpResponse.json({ id: ownerId, is_anonymous: true }),
  ],
  ['an expired session', () => new HttpResponse(null, { status: 401 })],
])(
  'GET library returns private 401 when Auth reports %s',
  async (_scenario, verify) => {
    const endpoint = createTestLearningEndpoint()
    server.use(http.get(`${supabaseUrl}/auth/v1/user`, verify))

    const response = await endpoint(buildResourceRequest())

    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('content-type')).toBe(
      'application/problem+json',
    )
    expect(await response.json()).toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    })
  },
)
