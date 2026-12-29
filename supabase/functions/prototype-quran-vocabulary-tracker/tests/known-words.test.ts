import { readDocumentedJson } from '../../tests/openapi.ts'
import { HttpResponse, http } from 'msw'
import { expect, test } from 'vitest'
import { vocabularyIdentityVersion } from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
import { server } from '../../tests/server.ts'
import {
  authorization,
  buildResourceRequest,
  createTestLearningEndpoint,
  identity,
  mockSignedInOwner,
  occurrence,
  ownerId,
  supabaseUrl,
} from '../test-utils/learning.ts'

test('concurrent status and removal requests use the reader’s session and the verified writer’s account separately', async () => {
  const endpoint = createTestLearningEndpoint()
  const writerToken = 'Bearer second-session'
  const writerId = '18300000-0000-4000-8000-000000000002'
  const removalId = '18300000-0000-4000-8000-000000000099'

  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, ({ request }) =>
      HttpResponse.json({
        id:
          request.headers.get('authorization') === writerToken
            ? writerId
            : ownerId,
        is_anonymous: false,
      }),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      ({ request }) => {
        expect(request.headers.get('apikey')).toBe('test-public-key')
        expect(request.headers.get('authorization')).toBe(authorization)

        return HttpResponse.json([identity])
      },
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__remove_word`,
      async ({ request }) => {
        expect(request.headers.get('apikey')).toBe('test-service-key')
        expect(request.headers.get('authorization')).toBe(
          'Bearer test-service-key',
        )
        expect(await request.json()).toEqual({
          owner_id: writerId,
          word_key: identity,
        })

        return HttpResponse.json(removalId)
      },
    ),
  )

  const [status, removal] = await Promise.all([
    endpoint(
      buildResourceRequest('/status', {
        method: 'POST',
        body: JSON.stringify({ occurrences: [occurrence] }),
      }),
    ),
    endpoint(
      buildResourceRequest(`/${occurrence}/removals`, {
        method: 'POST',
        token: writerToken,
      }),
    ),
  ])

  expect(await status.json()).toEqual({
    items: [{ occurrence, status: 'known' }],
  })
  expect(await removal.json()).toEqual({ removalId })
})

test('returns 200 and an undo receipt when the owner removes a word without a translation', async () => {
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

test('returns 422 when the selected occurrence lacks a contextual translation', async () => {
  const endpoint = createTestLearningEndpoint({ meanings: {} })
  mockSignedInOwner()

  const response = await endpoint(
    buildResourceRequest(`/${occurrence}`, { method: 'PUT' }),
  )

  expect(response.status).toBe(422)
  expect(await response.json()).toMatchObject({
    code: 'OCCURRENCE_UNAVAILABLE',
  })
})

test('returns the learned occurrence and timestamp for a translated word', async () => {
  const endpoint = createTestLearningEndpoint()
  const learnedAt = '2026-12-20T14:30:00.000Z'
  mockSignedInOwner()
  server.use(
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
    buildResourceRequest(`/${occurrence}`, { method: 'PUT' }),
  )

  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toEqual({ occurrence, learnedAt })
})

test('undo returns the original occurrence and learning time for the signed-in owner', async () => {
  const endpoint = createTestLearningEndpoint({ meanings: {} })
  const removalId = '18300000-0000-4000-8000-000000000099'
  const learnedAt = '2026-12-20T14:30:00.000Z'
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

        return HttpResponse.json({ occurrence, learned_at: learnedAt })
      },
    ),
  )

  const exchange = buildResourceRequest(
    `/${occurrence}/removals/${removalId}/undo`,
    {
      method: 'POST',
    },
  )

  const response = await endpoint(exchange)

  expect(response.status).toBe(200)
  expect(await readDocumentedJson(exchange, response)).toEqual({
    occurrence,
    learnedAt,
  })
})

test('returns 409 when PostgREST returns an empty record for a superseded removal', async () => {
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
  expect(await response.json()).toMatchObject({ code: 'REMOVAL_CHANGED' })
})

test('page lookup returns known for equivalent occurrences and keeps unresolved words distinct', async () => {
  const equivalent = '2:53:4'
  const different = '2:2:3'
  const unresolved = '2:2:999'
  const endpoint = createTestLearningEndpoint({
    meanings: {},
    entries: {
      [occurrence]: identity,
      [equivalent]: identity,
      [different]: 'بَاب',
    },
  })
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      async ({ request }) => {
        expect(request.headers.get('authorization')).toBe(authorization)
        expect(await request.json()).toEqual({ candidates: [identity, 'بَاب'] })

        return HttpResponse.json([identity])
      },
    ),
  )

  const response = await endpoint(
    buildResourceRequest('/status', {
      method: 'POST',
      body: JSON.stringify({
        occurrences: [occurrence, equivalent, different, unresolved],
      }),
    }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    items: [
      { occurrence, status: 'known' },
      { occurrence: equivalent, status: 'known' },
      { occurrence: different, status: 'unknown' },
      { occurrence: unresolved, status: 'unresolved' },
    ],
  })
})

test('returns only the missed word for exact and equivalent reminders while keeping Known independent', async () => {
  const secondMiss = '2:87:4'
  const equivalent = '2:53:4'
  const different = '2:2:3'
  const unresolved = '2:2:999'
  const endpoint = createTestLearningEndpoint({
    meanings: {},
    entries: {
      [occurrence]: identity,
      [equivalent]: identity,
      [secondMiss]: identity,
      [different]: 'كَتَبَ',
    },
  })

  const miss = { word: occurrence, due: '2026-12-30' }
  const later = { word: secondMiss, due: '2026-12-31' }
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      () => HttpResponse.json([identity]),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__review_state`,
      ({ request }) => {
        expect(request.headers.get('authorization')).toBe(authorization)

        return HttpResponse.json({
          items: [
            { word: different, due: '2026-12-29', difficult: false },
            { ...miss, difficult: true },
            { ...later, difficult: true },
          ],
        })
      },
    ),
  )

  const response = await endpoint(
    buildResourceRequest('/status', {
      method: 'POST',
      body: JSON.stringify({
        occurrences: [
          occurrence,
          equivalent,
          secondMiss,
          different,
          unresolved,
        ],
        includePractice: true,
      }),
    }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    items: [
      { occurrence, status: 'known', practice: { word: occurrence } },
      {
        occurrence: equivalent,
        status: 'known',
        practice: { word: occurrence },
      },
      {
        occurrence: secondMiss,
        status: 'known',
        practice: { word: secondMiss },
      },
      { occurrence: different, status: 'unknown' },
      { occurrence: unresolved, status: 'unresolved' },
    ],
  })
})

test('reports unavailable practice data while returning the owner’s Known status', async () => {
  const endpoint = createTestLearningEndpoint()
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      () => HttpResponse.json([identity]),
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__review_state`,
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  const response = await endpoint(
    buildResourceRequest('/status', {
      method: 'POST',
      body: JSON.stringify({
        occurrences: [occurrence],
        includePractice: true,
      }),
    }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    items: [{ occurrence, status: 'known', practice: 'unavailable' }],
  })
})

test('allows the configured reader origin to preflight an authenticated request', async () => {
  const endpoint = createTestLearningEndpoint()
  const origin = 'https://reader.example'

  const response = await endpoint(
    buildResourceRequest('/status', {
      method: 'OPTIONS',
      origin,
    }),
  )

  expect(response.status).toBe(204)
  expect(response.headers.get('access-control-allow-origin')).toBe(origin)
  expect(response.headers.get('access-control-allow-headers')).toContain(
    'authorization',
  )
})

test('returns the original contextual meanings for the owner’s learned words', async () => {
  const anotherOccurrence = '1:1:1'
  const anotherIdentity = 'بِسْم'
  const learnedAt = '2026-12-20T14:30:00.000Z'
  const endpoint = createTestLearningEndpoint({
    meanings: { [occurrence]: 'the Book', [anotherOccurrence]: 'In the name' },
  })
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__library_page`,
      ({ request }) => {
        if (request.headers.get('authorization') !== authorization) {
          return new HttpResponse(null, { status: 401 })
        }

        return HttpResponse.json({
          total_learned: 2,
          rows: [
            {
              occurrence: anotherOccurrence,
              identity_key: anotherIdentity,
              learned_at: learnedAt,
            },
            { occurrence, identity_key: identity, learned_at: learnedAt },
          ],
        })
      },
    ),
  )

  const response = await endpoint(buildResourceRequest())

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    totalLearned: 2,
    nextCursor: null,
    items: [
      {
        occurrence: anotherOccurrence,
        identityKey: anotherIdentity,
        learnedAt,
        meaning: 'In the name',
      },
      { occurrence, identityKey: identity, learnedAt, meaning: 'the Book' },
    ],
  })
})
