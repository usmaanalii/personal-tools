import {
  type VocabularyBatchResponse,
  VocabularyBatchRequestSchema,
} from '../../../packages/api-contracts/src/quran-vocabulary.ts'

import { readVocabularyJson } from '../_shared/quran-vocabulary-request.ts'
import {
  cacheVocabularyIndex,
  type VocabularyIndex,
} from '../_shared/vocabulary-index.ts'

export {
  loadVocabularyIndex,
  cacheVocabularyIndex,
} from '../_shared/vocabulary-index.ts'

export function createVocabularyBatchHandler(
  load: () => Promise<VocabularyIndex>,
) {
  const getIndex = cacheVocabularyIndex(load)
  const headers = { 'Cache-Control': 'no-store' }
  return async (request: Request) => {
    if (request.method !== 'POST') {
      return Response.json(
        { error: 'method_not_allowed' },
        { status: 405, headers: { ...headers, Allow: 'POST' } },
      )
    }
    const batch = VocabularyBatchRequestSchema.safeParse(
      await readVocabularyJson(request),
    ).data
    if (!batch)
      return Response.json(
        { error: 'invalid_request' },
        { status: 400, headers },
      )
    try {
      const index = await getIndex()
      const response: VocabularyBatchResponse = {
        identityVersion: index.identityVersion,
        results: batch.occurrences.map((occurrence) => {
          const key = index.entries[occurrence]
          return key
            ? { occurrence, status: 'resolved', key }
            : { occurrence, status: 'unresolved' }
        }),
      }
      return Response.json(response, { headers })
    } catch {
      return Response.json(
        { error: 'temporarily_unavailable' },
        { status: 503, headers },
      )
    }
  }
}
