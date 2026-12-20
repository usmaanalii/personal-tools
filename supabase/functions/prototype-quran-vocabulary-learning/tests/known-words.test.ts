import { HttpResponse, http } from 'msw'
import { expect, test } from 'vitest'
import { vocabularyIdentityVersion } from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
import { server } from '../../tests/server.ts'
import { createVocabularyLearningEndpoint } from '../endpoint.ts'

const supabaseUrl = 'https://vocabulary.example'
const ownerId = '18300000-0000-4000-8000-000000000001'
const occurrence = '2:2:2'
const identity = 'كِتَٰب'

function createFixture(
  meanings: Readonly<Record<string, string>> = { [occurrence]: 'the Book' },
  entries = { [occurrence]: identity },
) {
  return createVocabularyLearningEndpoint({
    supabaseUrl,
    publicKey: 'test-public-key',
    serviceRoleKey: 'test-service-key',
    allowedOrigins: ['https://reader.example'],
    loadIndex: async () => ({
      identityVersion: vocabularyIdentityVersion,
      entries,
    }),
    loadMeanings: async () => meanings,
  })
}

test('returns 200 and an undo receipt when the owner removes a word without a translation', async () => {
  const endpoint = createFixture({})
  const removalId = '18300000-0000-4000-8000-000000000099'
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, () =>
      HttpResponse.json({ id: ownerId, is_anonymous: false }),
    ),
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
    new Request(supabaseUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer user-session',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action: 'remove', occurrence }),
    }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ removalId })
})

test('returns 422 when the selected occurrence lacks a contextual translation', async () => {
  const endpoint = createFixture({})
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, () =>
      HttpResponse.json({ id: ownerId, is_anonymous: false }),
    ),
  )

  const response = await endpoint(
    new Request(supabaseUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer user-session',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action: 'learn', occurrence }),
    }),
  )

  expect(response.status).toBe(422)
  expect(await response.json()).toEqual({ error: 'word_unavailable' })
})

test('learning a translated word stores the identity resolved for the verified account', async () => {
  const endpoint = createFixture()
  const learnedAt = '2026-12-20T14:30:00.000Z'
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, ({ request }) =>
      request.headers.get('authorization') === 'Bearer user-session'
        ? HttpResponse.json({ id: ownerId, is_anonymous: false })
        : new HttpResponse(null, { status: 401 }),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__learn_word`,
      async ({ request }) => {
        const body: unknown = await request.json()
        expect(body).toEqual({
          owner_id: ownerId,
          word_key: identity,
          word_version: vocabularyIdentityVersion,
          word_occurrence: occurrence,
        })

        return HttpResponse.json({
          occurrence,
          learned_at: learnedAt,
          identity_key: identity,
          identity_version: vocabularyIdentityVersion,
          user_id: ownerId,
        })
      },
    ),
  )

  const response = await endpoint(
    new Request(supabaseUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer user-session',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action: 'learn', occurrence }),
    }),
  )

  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toEqual({ occurrence, learnedAt })
})

test('undo returns the original occurrence and learning time for the signed-in owner', async () => {
  const endpoint = createFixture({})
  const removalId = '18300000-0000-4000-8000-000000000099'
  const learnedAt = '2026-12-20T14:30:00.000Z'
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, () =>
      HttpResponse.json({ id: ownerId, is_anonymous: false }),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__undo_remove_word`,
      async ({ request }) => {
        expect(await request.json()).toEqual({
          owner_id: ownerId,
          word_key: identity,
          expected_removal_id: removalId,
        })

        return HttpResponse.json({ occurrence, learned_at: learnedAt })
      },
    ),
  )

  const response = await endpoint(
    new Request(supabaseUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer user-session',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action: 'undo', occurrence, removalId }),
    }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ occurrence, learnedAt })
})

test('page lookup returns known for equivalent occurrences and keeps unresolved words distinct', async () => {
  const equivalent = '2:53:4'
  const different = '2:2:3'
  const unresolved = '2:2:999'
  const endpoint = createFixture(
    {},
    {
      [occurrence]: identity,
      [equivalent]: identity,
      [different]: 'بَاب',
    },
  )
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, () =>
      HttpResponse.json({ id: ownerId, is_anonymous: false }),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      async ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer user-session')
        expect(await request.json()).toEqual({ candidates: [identity, 'بَاب'] })

        return HttpResponse.json([identity])
      },
    ),
  )

  const response = await endpoint(
    new Request(supabaseUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer user-session',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        action: 'page',
        occurrences: [occurrence, equivalent, different, unresolved],
      }),
    }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    results: [
      { occurrence, status: 'known' },
      { occurrence: equivalent, status: 'known' },
      { occurrence: different, status: 'unknown' },
      { occurrence: unresolved, status: 'unresolved' },
    ],
  })
})

test('allows the configured reader origin to preflight an authenticated request', async () => {
  const endpoint = createFixture()
  const origin = 'https://reader.example'

  const response = await endpoint(
    new Request(supabaseUrl, {
      method: 'OPTIONS',
      headers: { origin, 'access-control-request-method': 'POST' },
    }),
  )

  expect(response.status).toBe(204)
  expect(response.headers.get('access-control-allow-origin')).toBe(origin)
  expect(response.headers.get('access-control-allow-headers')).toContain(
    'authorization',
  )
})

test('returns 400 for a learning request above the vocabulary body limit', async () => {
  const endpoint = createFixture()
  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, () =>
      HttpResponse.json({ id: ownerId, is_anonymous: false }),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__learn_word`,
      () =>
        HttpResponse.json({
          occurrence,
          learned_at: '2026-12-20T14:30:00.000Z',
        }),
    ),
  )

  const response = await endpoint(
    new Request(supabaseUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer user-session',
        'content-type': 'application/json',
      },
      body: `${' '.repeat(4096)}${JSON.stringify({ action: 'learn', occurrence })}`,
    }),
  )

  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: 'invalid_request' })
})
