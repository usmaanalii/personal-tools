import { delay, HttpResponse, http } from 'msw'
import { expect, test, vi } from 'vitest'
import { vocabularyIdentityVersion } from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
import type { VocabularyIndex } from '../../_shared/vocabulary-index.ts'
import { server } from '../../tests/server.ts'
import { createPrivateVocabularySources } from '../private-sources.ts'
import {
  buildResourceRequest,
  createTestLearningEndpoint,
  identity,
  mockSignedInOwner,
  occurrence,
  ownerId,
  supabaseUrl,
} from '../test-utils/learning.ts'

test('disconnecting during authentication stops the session read and returns private 503 instead of 401', async () => {
  const endpoint = createTestLearningEndpoint()
  const controller = new AbortController()
  const started = Promise.withResolvers<AbortSignal>()
  const release = Promise.withResolvers<void>()

  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, async ({ request }) => {
      started.resolve(request.signal)
      await release.promise

      return new HttpResponse(null, { status: 401 })
    }),
  )

  const pending = endpoint(
    new Request(buildResourceRequest(), { signal: controller.signal }),
  )
  const upstream = await started.promise

  controller.abort()
  release.resolve()
  const response = await pending

  expect(upstream.aborted).toBe(true)
  expect(response.status).toBe(503)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toMatchObject({ code: 'LEARNING_UNAVAILABLE' })
})

test('returns 503 when authentication and library reads together exceed the shared deadline', async () => {
  const endpoint = createTestLearningEndpoint({ timeoutMs: 500 })
  const started = Promise.withResolvers<AbortSignal>()

  server.use(
    http.get(`${supabaseUrl}/auth/v1/user`, async () => {
      await delay(325)

      return HttpResponse.json({ id: ownerId, is_anonymous: false })
    }),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__library_page`,
      async ({ request }) => {
        started.resolve(request.signal)
        await delay(325)

        return HttpResponse.json({ rows: [], total_learned: 0 })
      },
    ),
  )

  const pending = endpoint(buildResourceRequest())
  const signal = await started.promise
  const response = await pending

  expect(response.status).toBe(503)
  expect(signal.aborted).toBe(true)
  expect(await response.json()).toMatchObject({ code: 'LEARNING_UNAVAILABLE' })
})

test('a cancelled removal stops waiting for the shared index without writing or interrupting a status read', async () => {
  const index = Promise.withResolvers<VocabularyIndex>()
  const removing = Promise.withResolvers<void>()
  const checking = Promise.withResolvers<void>()
  const controller = new AbortController()
  const remove = vi.fn(() =>
    HttpResponse.json('18300000-0000-4000-8000-000000000099'),
  )

  const endpoint = createTestLearningEndpoint({
    loadIndex: vi
      .fn(() => {
        checking.resolve()

        return index.promise
      })
      .mockImplementationOnce(() => {
        removing.resolve()

        return index.promise
      }),
  })

  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__remove_word`,
      remove,
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__known_keys`,
      () => HttpResponse.json([identity]),
    ),
  )

  const removal = buildResourceRequest(`/${occurrence}/removals`, {
    method: 'POST',
  })
  const pending = endpoint(new Request(removal, { signal: controller.signal }))
  await removing.promise

  const status = endpoint(
    buildResourceRequest('/status', {
      method: 'POST',
      body: JSON.stringify({ occurrences: [occurrence] }),
    }),
  )

  await checking.promise
  controller.abort()
  const response = await pending
  index.resolve({
    identityVersion: vocabularyIdentityVersion,
    entries: { [occurrence]: identity },
  })

  const result = await status

  expect(response.status).toBe(503)
  expect(remove).not.toHaveBeenCalled()
  expect(await result.json()).toEqual({
    items: [{ occurrence, status: 'known' }],
  })
})

test('cancelling a translation read prevents a subsequent learn command', async () => {
  const controller = new AbortController()
  const started = Promise.withResolvers<AbortSignal>()
  const release = Promise.withResolvers<void>()
  const learn = vi.fn(() =>
    HttpResponse.json({ occurrence, learned_at: '2026-12-25T10:00:00Z' }),
  )
  const { loadMeanings } = createPrivateVocabularySources({
    supabaseUrl,
    serviceRoleKey: 'test-service-key',
    bucket: 'private-vocabulary',
  })

  const endpoint = createTestLearningEndpoint({ loadMeanings })
  mockSignedInOwner()
  server.use(
    http.get(
      `${supabaseUrl}/storage/v1/object/authenticated/private-vocabulary/english-wbw-translation.json`,
      async ({ request }) => {
        started.resolve(request.signal)
        await release.promise

        return HttpResponse.json({ [occurrence]: 'the Book' })
      },
    ),
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__learn_word`,
      learn,
    ),
  )

  const put = buildResourceRequest(`/${occurrence}`, { method: 'PUT' })
  const pending = endpoint(new Request(put, { signal: controller.signal }))
  const signal = await started.promise

  controller.abort()
  release.resolve()
  const response = await pending

  expect(signal.aborted).toBe(true)
  expect(response.status).toBe(503)
  expect(learn).not.toHaveBeenCalled()
})

test('an already cancelled request cannot start a write even when a cached translation resolves successfully', async () => {
  const controller = new AbortController()
  const learn = vi.fn(() =>
    HttpResponse.json({ occurrence, learned_at: '2026-12-25T10:00:00Z' }),
  )

  const endpoint = createTestLearningEndpoint({
    loadMeanings: async () => {
      controller.abort()

      return { [occurrence]: 'the Book' }
    },
  })

  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__learn_word`,
      learn,
    ),
  )

  const put = buildResourceRequest(`/${occurrence}`, { method: 'PUT' })
  const response = await endpoint(
    new Request(put, { signal: controller.signal }),
  )

  expect(response.status).toBe(503)
  expect(learn).not.toHaveBeenCalled()
})

test('a removal already sent to storage returns its receipt once even if the caller disconnects', async () => {
  const endpoint = createTestLearningEndpoint()
  const controller = new AbortController()
  const removalId = '18300000-0000-4000-8000-000000000099'
  const remove = vi.fn(() => {
    controller.abort()

    return HttpResponse.json(removalId)
  })

  mockSignedInOwner()
  server.use(
    http.post(
      `${supabaseUrl}/rest/v1/rpc/prototype_quran_vocabulary__remove_word`,
      remove,
    ),
  )

  const request = buildResourceRequest(`/${occurrence}/removals`, {
    method: 'POST',
  })
  const response = await endpoint(
    new Request(request, { signal: controller.signal }),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ removalId })
  expect(remove).toHaveBeenCalledTimes(1)
})
