import { z } from 'zod'
import { WordOccurrenceSchema } from 'edge-functions/quran-reader/morphology-data'

const snapshot = z.object({
  resource_group: z.string(),
  resource_id: z.number(),
  schema_version: z.literal(1),
  records: z.array(
    z.looseObject({
      record_type: z.string(),
      char_type_name: z.string().nullable().optional(),
    }),
  ),
})

const coreWord = z.object({
  id: z.number().int().positive(),
  location: z.string().regex(/^[1-9]\d*:[1-9]\d*:[1-9]\d*$/),
})

const mushafWord = z.object({
  word_id: z.number().int().positive(),
  text: z.string().min(1),
})

function readWords(payload: unknown, group: string, id: number, type: string) {
  const source = snapshot.parse(payload)

  if (source.resource_group !== group || source.resource_id !== id) {
    throw new Error('Unexpected Quran Foundation Content Sync resource')
  }

  return source.records.filter(
    (row) => row.record_type === type && row.char_type_name === 'word',
  )
}

export function buildContentSyncWords(core: unknown, uthmani: unknown) {
  const canonical = readWords(core, 'quran_core', 1, 'word').map((row) =>
    coreWord.parse(row),
  )
  const spellings = readWords(uthmani, 'mushafs', 4, 'mushaf_word').map((row) =>
    mushafWord.parse(row),
  )
  const arabicById = new Map(spellings.map((row) => [row.word_id, row.text]))

  if (
    spellings.length !== arabicById.size ||
    canonical.length !== arabicById.size ||
    canonical.some(({ id }) => !arabicById.has(id))
  ) {
    throw new Error(
      'Quran Foundation Content Sync word identities do not match',
    )
  }

  return canonical.map(({ id, location }) => {
    const [chapter, verse, position] = location.split(':').map(Number)

    return WordOccurrenceSchema.parse({
      chapter,
      verse,
      position,
      arabic: arabicById.get(id),
    })
  })
}
