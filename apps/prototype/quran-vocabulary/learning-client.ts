import {
  VocabularyLearnedWordSchema,
  VocabularyLibrarySchema,
  VocabularyPageStatusSchema,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { z } from 'zod'

export class VocabularyRemovalChangedError extends Error {}

export function createLearningClient(getToken: () => Promise<string>) {
  async function request(
    body: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const config = getSupabaseConfig()

    if (!config) throw new Error('Vocabulary service is unavailable.')

    const token = await getToken()
    const response = await fetch(
      new URL(
        '/functions/v1/prototype-quran-vocabulary-learning',
        config.supabaseUrl,
      ),
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          apikey: config.supabasePublishableKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: signal ?? null,
      },
    )

    if (response.status === 409) {
      throw new VocabularyRemovalChangedError('The removal was superseded.')
    }

    if (!response.ok) throw new Error('Vocabulary request failed.')

    return response.json()
  }

  return {
    async getLibrary(signal: AbortSignal) {
      return VocabularyLibrarySchema.parse(
        await request({ action: 'library' }, signal),
      ).results
    },
    async getPageStatus(occurrences: readonly string[], signal: AbortSignal) {
      return VocabularyPageStatusSchema.parse(
        await request({ action: 'page', occurrences }, signal),
      ).results
    },
    async learn(occurrence: string) {
      return VocabularyLearnedWordSchema.parse(
        await request({ action: 'learn', occurrence }),
      )
    },
    async remove(occurrence: string) {
      return z
        .object({ removalId: z.uuid().nullable() })
        .parse(await request({ action: 'remove', occurrence }))
    },
    async undo(occurrence: string, removalId: string) {
      return VocabularyLearnedWordSchema.parse(
        await request({ action: 'undo', occurrence, removalId }),
      )
    },
  }
}
