import {
  vocabularyBatchLimit,
  VocabularyLearnedWordSchema,
  vocabularyLearnedWordsPath,
  type VocabularyLibraryQuery,
  VocabularyLibraryQuerySchema,
  VocabularyLibrarySearchPageSchema,
  vocabularyLearningFunction,
  VocabularyRemovalReceiptSchema,
  VocabularyStatusResponseSchema,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { ProblemDetailsSchema } from '@scratch-pages/api-contracts/error'
import type { SupabaseConfig } from '../src/app/supabase-config'
import { createReviewClient } from './review/client'

export class VocabularyRemovalChangedError extends Error {}
export class VocabularySessionExpiredError extends Error {}
export class VocabularyLibraryCursorError extends Error {}

export function createLearningClient(
  config: SupabaseConfig,
  getToken: () => Promise<string>,
) {
  async function request({
    method,
    path,
    body,
    signal,
  }: {
    readonly method: string
    readonly path: string
    readonly body?: unknown
    readonly signal?: AbortSignal
  }): Promise<unknown> {
    if (!config) throw new Error('Vocabulary service is unavailable.')

    signal?.throwIfAborted()
    const token = await getToken()
    signal?.throwIfAborted()
    const response = await fetch(
      new URL(
        path.startsWith('/rest/v1/rpc/')
          ? path
          : `/functions/v1/${vocabularyLearningFunction}${vocabularyLearnedWordsPath}${path}`,
        config.supabaseUrl,
      ),
      {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          apikey: config.supabasePublishableKey,
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        body: JSON.stringify(body),
        signal: signal ?? null,
        cache: 'no-store',
      },
    )

    const problem =
      response.status === 400 || response.status === 409
        ? ProblemDetailsSchema.safeParse(await response.json()).data
        : undefined

    if (problem?.code === 'INVALID_CURSOR' && response.status === 400) {
      throw new VocabularyLibraryCursorError(
        'The library page is no longer available.',
      )
    }

    if (problem?.code === 'REMOVAL_CHANGED' && problem.status === 409) {
      throw new VocabularyRemovalChangedError('The removal was superseded.')
    }
    if (response.status === 401)
      throw new VocabularySessionExpiredError(
        'Sign in again to update known words.',
      )

    if (!response.ok) throw new Error('Vocabulary request failed.')

    return response.json()
  }

  return {
    review: createReviewClient((name, body, signal) =>
      request({
        method: 'POST',
        path: `/rest/v1/rpc/prototype_quran_vocabulary__${name}`,
        body,
        ...(signal && { signal }),
      }),
    ),
    async getLibraryPage(query: VocabularyLibraryQuery, signal: AbortSignal) {
      const { sort = 'recent', ...filters } =
        VocabularyLibraryQuerySchema.parse(query)
      const params = new URLSearchParams({ sort })

      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined) params.set(key, String(value))
      })

      return VocabularyLibrarySearchPageSchema.parse(
        await request({ method: 'GET', path: `?${params}`, signal }),
      )
    },
    async getPageStatus(
      occurrences: readonly string[],
      signal: AbortSignal,
      includePractice = false,
    ) {
      signal.throwIfAborted()
      const batches = Array.from(
        { length: Math.ceil(occurrences.length / vocabularyBatchLimit) },
        (_, index) =>
          occurrences.slice(
            index * vocabularyBatchLimit,
            (index + 1) * vocabularyBatchLimit,
          ),
      )

      const pages = await Promise.all(
        batches.map(async (batch) => {
          const { items } = VocabularyStatusResponseSchema.parse(
            await request({
              method: 'POST',
              path: '/status',
              body: {
                occurrences: batch,
                ...(includePractice && { includePractice }),
              },
              signal,
            }),
          )

          const statuses = new Map(items.map((item) => [item.occurrence, item]))

          return batch.map(
            (occurrence): (typeof items)[number] =>
              statuses.get(occurrence) ?? { occurrence, status: 'unresolved' },
          )
        }),
      )

      return pages.flat()
    },
    async learn(occurrence: string) {
      return VocabularyLearnedWordSchema.parse(
        await request({ method: 'PUT', path: `/${occurrence}` }),
      )
    },
    async remove(occurrence: string) {
      return VocabularyRemovalReceiptSchema.parse(
        await request({ method: 'POST', path: `/${occurrence}/removals` }),
      )
    },
    async undo(occurrence: string, removalId: string) {
      return VocabularyLearnedWordSchema.parse(
        await request({
          method: 'POST',
          path: `/${occurrence}/removals/${removalId}/undo`,
        }),
      )
    },
  }
}
