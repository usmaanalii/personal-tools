import { expect, test, vi } from 'vitest'
import {
  VocabularyBatchErrorSchema,
  VocabularyBatchResponseSchema,
} from '../../../../packages/api-contracts/src/quran-vocabulary.ts'
import { createVocabularyBatchHandler } from '../batch.ts'

const url = 'http://127.0.0.1:8787/identities'
const request = (occurrences: string[]) =>
  new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ occurrences }),
  })
const index = {
  identityVersion: 1 as const,
  entries: { '1:6:2': 'صِرَٰط', '1:7:1': 'صِرَٰط' },
}

test('resolves a page batch in request order using one shared index load', async () => {
  const load = vi.fn(async () => index)
  const handler = createVocabularyBatchHandler(load)
  const [response, fullPage] = await Promise.all([
    handler(request(['1:7:1', '1:1:999', '1:6:2', '1:7:1'])),
    handler(request(Array.from({ length: 200 }, () => '1:6:2'))),
  ])
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(VocabularyBatchResponseSchema.parse(await response.json())).toEqual({
    identityVersion: 1,
    results: [
      { occurrence: '1:7:1', status: 'resolved', key: 'صِرَٰط' },
      { occurrence: '1:1:999', status: 'unresolved' },
      { occurrence: '1:6:2', status: 'resolved', key: 'صِرَٰط' },
      { occurrence: '1:7:1', status: 'resolved', key: 'صِرَٰط' },
    ],
  })
  expect(
    VocabularyBatchResponseSchema.parse(await fullPage.json()).results,
  ).toHaveLength(200)
  expect(load).toHaveBeenCalledTimes(1)
})

test('reports an unavailable index as retryable and retries on the next batch', async () => {
  const load = vi
    .fn(async () => index)
    .mockRejectedValueOnce(new Error('missing artifact'))
  const handler = createVocabularyBatchHandler(load)
  const response = await handler(request(['1:6:2']))
  expect(response.status).toBe(503)
  expect(VocabularyBatchErrorSchema.parse(await response.json())).toEqual({
    error: 'temporarily_unavailable',
  })
  const retry = await handler(request(['1:6:2']))
  expect(retry.status).toBe(200)
})

test('rejects invalid or oversized requests before loading the index', async () => {
  const load = vi.fn(async () => index)
  const handler = createVocabularyBatchHandler(load)
  const oversized = new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: `${' '.repeat(4096)}{"occurrences":["1:6:2"]}`,
  })
  for (const input of [
    request([]),
    request(['01:1:1']),
    request(['115:1:1']),
    request(Array(201).fill('1:6:2')),
    oversized,
  ]) {
    const response = await handler(input)
    expect(response.status).toBe(400)
    expect(VocabularyBatchErrorSchema.parse(await response.json())).toEqual({
      error: 'invalid_request',
    })
  }
  expect((await handler(new Request(url))).status).toBe(405)
  expect(load).not.toHaveBeenCalled()
})
