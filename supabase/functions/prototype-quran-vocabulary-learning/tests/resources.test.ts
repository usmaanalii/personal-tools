import {
  assertDocumentedRequest,
  readDocumentedJson,
} from '../../tests/openapi.ts'
import { HttpResponse, http } from 'msw'
import { expect, test } from 'vitest'
import { z } from 'zod'
import {
  vocabularyIdentityVersion,
  VocabularyLibraryPageSchema,
} from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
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

const searchRpcRequest = z.object({ search: z.record(z.string(), z.unknown()) })

test('POST status returns known, unresolved and unknown occurrences in request order with no-store', async () => {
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

  const exchange = buildResourceRequest('/status', {
    method: 'POST',
    body: JSON.stringify({ occurrences: [occurrence, unresolved, unknown] }),
  })
  assertDocumentedRequest(exchange, await exchange.clone().json())

  const response = await endpoint(exchange)

  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await readDocumentedJson(exchange, response)).toEqual({
    items: [
      { occurrence, status: 'known' },
      { occurrence: unresolved, status: 'unresolved' },
      { occurrence: unknown, status: 'unknown' },
    ],
  })
})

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

  const exchange = buildResourceRequest(`/${occurrence}`, {
    method: 'PUT',
    body: '',
  })

  const response = await endpoint(exchange)

  expect(response.status).toBe(200)
  expect(await readDocumentedJson(exchange, response)).toEqual({
    occurrence,
    learnedAt,
  })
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

  const exchange = buildResourceRequest(`/${occurrence}/removals`, {
    method: 'POST',
  })

  const response = await endpoint(exchange)

  expect(response.status).toBe(200)
  expect(await readDocumentedJson(exchange, response)).toEqual({ removalId })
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

  const exchange = buildResourceRequest(
    `/${occurrence}/removals/${removalId}/undo`,
    {
      method: 'POST',
    },
  )

  const response = await endpoint(exchange)

  expect(response.status).toBe(409)
  expect(response.headers.get('content-type')).toBe('application/problem+json')
  expect(await readDocumentedJson(exchange, response)).toMatchObject({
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

  const request = buildResourceRequest('?limit=1')

  const page = await endpoint(request)
  const { items, nextCursor, totalLearned } = VocabularyLibraryPageSchema.parse(
    await readDocumentedJson(request, page),
  )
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

test('returns a private 404 for a status action sent to the retired vocabulary root', async () => {
  const endpoint = createTestLearningEndpoint()
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      () => HttpResponse.json([identity]),
    ),
  )

  const response = await endpoint(
    new Request(
      `${supabaseUrl}/functions/v1/prototype-quran-vocabulary-learning`,
      {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'page', occurrences: [occurrence] }),
      },
    ),
  )

  expect(response.status).toBe(404)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toMatchObject({
    status: 404,
    code: 'ROUTE_NOT_FOUND',
  })
})

test('GET library search returns a private filtered page with global chapter options', async () => {
  const endpoint = createTestLearningEndpoint()
  const learnedAt = '2026-12-20T14:30:00.000Z'
  const meaning = 'the Book'
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__library_search`,
      async ({ request }) => {
        if (request.headers.get('authorization') !== authorization) {
          return new HttpResponse(null, { status: 400 })
        }

        expect(await request.json()).toEqual({
          search: { limit: 1, q: 'Book', sort: 'oldest', chapter: 2 },
        })

        return HttpResponse.json({
          rows: [
            {
              identity_key: identity,
              occurrence,
              learned_at: learnedAt,
              meaning,
            },
          ],
          chapters: [1, 2],
          total_learned: 3,
          has_unavailable_annotations: false,
          revision: '5',
        })
      },
    ),
  )

  const exchange = buildResourceRequest(
    '?sort=oldest&chapter=2&q=%20Book%20&limit=1',
  )

  const response = await endpoint(exchange)

  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await readDocumentedJson(exchange, response)).toEqual({
    items: [{ identityKey: identity, occurrence, learnedAt, meaning }],
    chapters: [1, 2],
    totalLearned: 3,
    hasUnavailableAnnotations: false,
    nextCursor: null,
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

test.each([
  { source: 'Quran.com', grammarMatchingSource: undefined },
  { source: 'QUL', grammarMatchingSource: 'qul' },
])(
  'GET resumes $source root-group pagination and rejects continuations with a different owner, query, or source',
  async ({ grammarMatchingSource }) => {
    const endpoint = createTestLearningEndpoint()
    const learned_at = '2026-12-20T14:30:00.000Z'
    const firstGroup = { key: 'root:قول', kind: 'root', label: 'قول', total: 1 }
    const secondGroup = {
      key: 'root:كتب',
      kind: 'root',
      label: 'كتب',
      total: 1,
    }
    const word = {
      identity_key: identity,
      occurrence,
      learned_at,
      meaning: 'the Book',
    }
    const first = { ...word, group: firstGroup }
    const second = { ...word, group: secondGroup }
    const otherToken = 'Bearer other-search-owner'
    const revision = '5'
    mockSignedInOwner()
    server.use(
      http.get(`${supabaseUrl}/auth/v1/user`, ({ request }) =>
        HttpResponse.json({
          id:
            request.headers.get('authorization') === otherToken
              ? '00000000-0000-4000-8000-000000000012'
              : ownerId,
          is_anonymous: false,
        }),
      ),
      http.post(
        `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__library_search`,
        async ({ request }) => {
          const { search } = searchRpcRequest.parse(await request.json())
          const initial = search.after === undefined
          if (
            search.group !== 'root' ||
            search.matching !== grammarMatchingSource ||
            search.sort !== 'recent' ||
            search.limit !== 1 ||
            (!initial &&
              (search.after !== identity ||
                search.afterGroup !== firstGroup.key ||
                search.revision !== revision))
          ) {
            return new HttpResponse(null, { status: 400 })
          }

          return HttpResponse.json({
            rows: initial ? [first, second] : [second],
            total_learned: 1,
            chapters: [2],
            has_unavailable_annotations: false,
            revision,
          })
        },
      ),
    )

    const defaultPath = '?group=root&sort=recent&limit=1'
    const qulPath = `${defaultPath}&matching=qul`
    const path = grammarMatchingSource === 'qul' ? qulPath : defaultPath
    const otherSourcePath =
      grammarMatchingSource === 'qul' ? defaultPath : qulPath
    const page = await endpoint(buildResourceRequest(path))
    expect(page.status).toBe(200)
    const { items, nextCursor } = await page.json()
    const continuation = `&cursor=${encodeURIComponent(nextCursor)}`
    const [
      nextPage,
      otherOwnerResponse,
      changedQueryResponse,
      changedSourceResponse,
    ] = await Promise.all([
      endpoint(buildResourceRequest(path + continuation)),
      endpoint(
        buildResourceRequest(path + continuation, { token: otherToken }),
      ),
      endpoint(buildResourceRequest(`${path}&q=other${continuation}`)),
      endpoint(buildResourceRequest(otherSourcePath + continuation)),
    ])

    expect(items).toMatchObject([{ identityKey: identity, group: firstGroup }])
    expect(nextCursor).toEqual(expect.any(String))
    expect(await nextPage.json()).toMatchObject({
      items: [{ identityKey: identity, group: secondGroup }],
      nextCursor: null,
    })
    expect(otherOwnerResponse.status).toBe(400)
    expect(changedQueryResponse.status).toBe(400)
    expect(changedSourceResponse.status).toBe(400)
    expect(await changedSourceResponse.json()).toMatchObject({
      code: 'INVALID_CURSOR',
    })
  },
)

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

test('GET library search returns private 400 when its continuation has gone stale', async () => {
  const endpoint = createTestLearningEndpoint()
  const first = {
    identity_key: identity,
    occurrence,
    learned_at: '2026-12-20T14:30:00.000Z',
    meaning: 'the Book',
  }
  const second = { ...first, identity_key: 'بَاب', occurrence: '2:2:3' }
  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__library_search`,
      async ({ request }) => {
        const { search } = searchRpcRequest.parse(await request.json())
        const continued = search.revision === '1'

        return HttpResponse.json(
          continued
            ? { stale: true }
            : {
                rows: [first, second],
                chapters: [2],
                total_learned: 2,
                has_unavailable_annotations: false,
                revision: '1',
              },
        )
      },
    ),
  )

  const path = '?sort=recent&limit=1'
  const page = await endpoint(buildResourceRequest(path))
  const { nextCursor } = await page.json()
  const exchange = buildResourceRequest(
    `${path}&cursor=${encodeURIComponent(nextCursor)}`,
  )
  const response = await endpoint(exchange)

  expect(response.status).toBe(400)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await readDocumentedJson(exchange, response)).toMatchObject({
    code: 'INVALID_CURSOR',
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
