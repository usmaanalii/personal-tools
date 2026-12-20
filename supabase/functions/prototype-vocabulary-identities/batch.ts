import { z } from 'zod'
import {
  VocabularyArabicKeySchema,
  type VocabularyBatchResponse,
  VocabularyBatchRequestSchema,
  VocabularyOccurrenceSchema,
  vocabularyIdentityVersion,
} from '../../../packages/api-contracts/src/quran-vocabulary.ts'

import { readVocabularyJson } from '../_shared/quran-vocabulary-request.ts'

const indexSchema = z.object({
  identityVersion: z.literal(vocabularyIdentityVersion),
  entries: z.record(
    VocabularyOccurrenceSchema,
    VocabularyArabicKeySchema.nullable(),
  ),
})
const manifestSchema = z.object({
  identityVersion: z.literal(vocabularyIdentityVersion),
  publication: z.literal('private'),
  indexSha256: z.string().regex(/^[a-f\d]{64}$/),
  summary: z.object({ occurrences: z.literal(77432) }),
})

export async function loadVocabularyIndex(
  read: (name: string) => Promise<string>,
) {
  const manifest = manifestSchema.parse(JSON.parse(await read('manifest.json')))
  const text = await read('index.json')
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  )
  const checksum = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  if (checksum !== manifest.indexSha256)
    throw new Error('Vocabulary index checksum mismatch')
  const index = indexSchema.parse(JSON.parse(text))
  if (Object.keys(index.entries).length !== manifest.summary.occurrences) {
    throw new Error('Vocabulary index occurrence count mismatch')
  }
  return index
}

type VocabularyIndex = z.infer<typeof indexSchema>

export function cacheVocabularyIndex(load: () => Promise<VocabularyIndex>) {
  let loading: Promise<VocabularyIndex> | undefined

  return () => {
    loading ??= Promise.resolve()
      .then(load)
      .catch((error: unknown) => {
        loading = undefined
        throw error
      })

    return loading
  }
}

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
