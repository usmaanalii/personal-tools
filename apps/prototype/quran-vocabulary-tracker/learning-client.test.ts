import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import {
  vocabularyBatchLimit,
  VocabularyBatchRequestSchema,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { server } from '../src/test-server'
import {
  createLearningClient,
  VocabularySessionExpiredError,
} from './learning-client'
import { learnedWordsUrl, readerAuth } from './test-utils/vocabulary-learning'
import {
  buildEntry,
  mockLibrary,
  libraryResponse,
} from './test-utils/vocabulary-library'

function buildClient() {
  return createLearningClient(
    {
      supabaseUrl: new URL(learnedWordsUrl).origin,
      supabasePublishableKey: 'test-public-key',
    },
    readerAuth.getAccountAccessToken,
  )
}

function buildPage() {
  const client = buildClient()
  const occurrences = Array.from(
    { length: vocabularyBatchLimit + 1 },
    (_, index) => `2:${index + 1}:1`,
  )

  return { client, occurrences }
}

test('returns words and chapter options using the default recent sort', async () => {
  const client = buildClient()
  const entry = buildEntry()
  mockLibrary((params) => {
    if (!params.has('sort'))
      return HttpResponse.json({
        items: [entry],
        totalLearned: 1,
        nextCursor: null,
      })

    if (params.get('sort') !== 'recent' || params.get('limit') !== '1')
      return new HttpResponse(null, { status: 400 })

    return libraryResponse([entry])
  })

  const page = await client.getLibraryPage(
    { limit: 1 },
    new AbortController().signal,
  )

  expect(page).toEqual({
    items: [entry],
    totalLearned: 1,
    chapters: [2],
    hasUnavailableAnnotations: false,
    nextCursor: null,
  })
})

test('returns statuses in occurrence order for a page larger than one batch', async () => {
  const { client, occurrences } = buildPage()
  server.use(
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      const input = VocabularyBatchRequestSchema.safeParse(await request.json())

      if (!input.success)
        return HttpResponse.json({ error: 'invalid_request' }, { status: 400 })

      return HttpResponse.json({
        items: [...input.data.occurrences].reverse().map((occurrence) => ({
          occurrence,
          status: 'known',
        })),
      })
    }),
  )

  const statuses = await client.getPageStatus(
    occurrences,
    new AbortController().signal,
  )

  expect(statuses).toEqual(
    occurrences.map((occurrence) => ({ occurrence, status: 'known' })),
  )
})

test('rejects the whole page with a session error when the last batch is unauthorised', async () => {
  const { client, occurrences } = buildPage()
  server.use(
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      const batch = VocabularyBatchRequestSchema.parse(await request.json())

      if (batch.occurrences[0] === occurrences[vocabularyBatchLimit])
        return new HttpResponse(null, { status: 401 })

      return HttpResponse.json({
        items: batch.occurrences.map((occurrence) => ({
          occurrence,
          status: 'known',
        })),
      })
    }),
  )

  const result = client.getPageStatus(occurrences, new AbortController().signal)

  await expect(result).rejects.toThrow(VocabularySessionExpiredError)
})
