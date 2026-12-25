import {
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
import { getSupabaseConfig } from '../src/app/supabase-config'

export class VocabularyRemovalChangedError extends Error {}
export class VocabularySessionExpiredError extends Error {}
export class VocabularyLibraryCursorError extends Error {}

export function createLearningClient(getToken: () => Promise<string>) {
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
    const config = getSupabaseConfig()

    if (!config) throw new Error('Vocabulary service is unavailable.')

    signal?.throwIfAborted()
    const token = await getToken()
    signal?.throwIfAborted()
    const response = await fetch(
      new URL(
        `/functions/v1/${vocabularyLearningFunction}${vocabularyLearnedWordsPath}${path}`,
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

    if (response.status === 400 || response.status === 409) {
      const problem = ProblemDetailsSchema.safeParse(await response.json())

      if (
        problem.success &&
        problem.data.code === 'INVALID_CURSOR' &&
        response.status === 400
      ) {
        throw new VocabularyLibraryCursorError(
          'The library page is no longer available.',
        )
      }

      if (
        problem.success &&
        problem.data.code === 'REMOVAL_CHANGED' &&
        problem.data.status === 409
      ) {
        throw new VocabularyRemovalChangedError('The removal was superseded.')
      }
    }

    if (response.status === 401)
      throw new VocabularySessionExpiredError(
        'Sign in again to update known words.',
      )

    if (!response.ok) throw new Error('Vocabulary request failed.')

    return response.json()
  }

  return {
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
    async getPageStatus(occurrences: readonly string[], signal: AbortSignal) {
      return VocabularyStatusResponseSchema.parse(
        await request({
          method: 'POST',
          path: '/status',
          body: { occurrences },
          signal,
        }),
      ).items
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
