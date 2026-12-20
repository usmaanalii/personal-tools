import { z } from 'zod'
import { VocabularyOccurrenceSchema } from '../../../packages/api-contracts/src/quran-vocabulary.ts'
import {
  cacheVocabularyIndex,
  loadVocabularyIndex,
} from '../prototype-vocabulary-identities/batch.ts'

type Configuration = {
  readonly supabaseUrl: string
  readonly serviceRoleKey: string
  readonly bucket: string
}

const meaningsSchema = z.record(VocabularyOccurrenceSchema, z.string())

export function createPrivateVocabularySources({
  supabaseUrl,
  serviceRoleKey,
  bucket,
}: Configuration) {
  async function read(name: string) {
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
      },
    )

    if (!response.ok) throw new Error('Vocabulary data is unavailable')

    return response.text()
  }

  return {
    loadIndex: cacheVocabularyIndex(() => loadVocabularyIndex(read)),
    async loadMeanings() {
      return meaningsSchema.parse(
        JSON.parse(await read('english-wbw-translation.json')),
      )
    },
  }
}
