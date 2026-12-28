import { z } from 'zod'
import type { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'

export type HansWehrLookup = ReturnType<typeof dictionaryLookups>[number]

const entrySchema = z.object({
  id: z.int().positive(),
  word: z.string().min(1),
  definition: z.string().min(1),
  match: z.enum(['headword', 'root']),
})

export type HansWehrEntry = z.infer<typeof entrySchema>

export async function getHansWehrEntries(
  lookup: HansWehrLookup,
  signal: AbortSignal,
) {
  const url = new URL('/__hans-wehr', window.location.origin)

  if (lookup.root) url.searchParams.set('root', lookup.root)
  if (lookup.lemma) url.searchParams.set('lemma', lookup.lemma)

  const response = await fetch(url, { signal })

  if (!response.ok) throw new Error('Hans Wehr lookup failed')

  return entrySchema.array().parse(await response.json())
}
