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

function buildPage() {
  const client = createLearningClient(
    {
      supabaseUrl: new URL(learnedWordsUrl).origin,
      supabasePublishableKey: 'test-public-key',
    },
    readerAuth.getAccountAccessToken,
  )

  const occurrences = Array.from(
    { length: vocabularyBatchLimit + 1 },
    (_, index) => `2:${index + 1}:1`,
  )

  return { client, occurrences }
}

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
