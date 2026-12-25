import { z } from 'zod'
import { defaultReadTimeoutMs } from '../_shared/read-deadline.ts'
import { VocabularyOccurrenceSchema } from '../../../packages/api-contracts/src/quran-vocabulary.ts'
import {
  cacheVocabularyIndex,
  loadVocabularyIndex,
} from '../_shared/vocabulary-index.ts'

type Configuration = {
  readonly supabaseUrl: string
  readonly serviceRoleKey: string
  readonly bucket: string
  readonly timeoutMs?: number
}

const meaningsSchema = z.record(VocabularyOccurrenceSchema, z.string())

export function createPrivateVocabularySources({
  supabaseUrl,
  serviceRoleKey,
  bucket,
  timeoutMs = defaultReadTimeoutMs,
}: Configuration) {
  async function read(name: string, signal: AbortSignal) {
    const response = await fetch(
      new URL(
        `/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${name}`,
        supabaseUrl,
      ),
      {
        headers: {
          apikey: serviceRoleKey,
          authorization: `Bearer ${serviceRoleKey}`,
        },
        redirect: 'error',
        signal,
      },
    )

    if (!response.ok) throw new Error('Vocabulary data is unavailable')

    return response.text()
  }

  return {
    loadIndex: cacheVocabularyIndex(() => {
      const signal = AbortSignal.timeout(timeoutMs)

      return loadVocabularyIndex((name) => read(name, signal))
    }),
    async loadMeanings(signal = AbortSignal.timeout(timeoutMs)) {
      return meaningsSchema.parse(
        JSON.parse(await read('english-wbw-translation.json', signal)),
      )
    },
  }
}
