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

const meaningsSchema = z
  .record(VocabularyOccurrenceSchema, z.string())
  .readonly()

export function createPrivateVocabularySources({
  supabaseUrl,
  serviceRoleKey,
  bucket,
  timeoutMs = defaultReadTimeoutMs,
}: Configuration) {
  let snapshot:
    | {
        readonly etag: string
        readonly meanings: z.infer<typeof meaningsSchema>
      }
    | undefined

  async function read(name: string, signal: AbortSignal, etag?: string) {
    const response = await fetch(
      new URL(
        `/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${name}`,
        supabaseUrl,
      ),
      {
        headers: {
          apikey: serviceRoleKey,
          authorization: `Bearer ${serviceRoleKey}`,
          ...(etag && { 'if-none-match': etag }),
        },
        redirect: 'error',
        signal,
      },
    )

    const version = response.headers.get('etag')

    if (response.status === 304 && etag && (!version || version === etag))
      return response

    if (response.status !== 200)
      throw new Error('Vocabulary data is unavailable')

    return response
  }

  return {
    loadIndex: cacheVocabularyIndex(() => {
      const signal = AbortSignal.timeout(timeoutMs)

      return loadVocabularyIndex(async (name) =>
        (await read(name, signal)).text(),
      )
    }),
    async loadMeanings(signal = AbortSignal.timeout(timeoutMs)) {
      const previous = snapshot
      const response = await read(
        'english-wbw-translation.json',
        signal,
        previous?.etag,
      )

      if (response.status === 304 && previous) return previous.meanings

      const meanings = meaningsSchema.parse(await response.json())
      const etag = response.headers.get('etag')
      snapshot = etag && /^"[^"]+"$/.test(etag) ? { etag, meanings } : undefined

      return meanings
    },
  }
}
