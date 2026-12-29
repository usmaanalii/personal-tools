import { z } from 'zod'
import { getSupabaseConfig } from '../src/app/supabase-config.ts'
import { normalizePassageText } from '../src/features/study/study-search-text.ts'
import type { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'

export type HansWehrLookup = ReturnType<typeof dictionaryLookups>[number]

const entrySchema = z.object({
  id: z.int().positive(),
  word: z.string().min(1),
  definition: z.string().min(1),
  match: z.enum(['headword', 'root']),
})

export type HansWehrEntry = z.infer<typeof entrySchema>

export function getSpelling(word: string) {
  return normalizePassageText(word.replaceAll('ىٰ', 'ى').replaceAll('ٰ', 'ا'))
}

export async function getPrivateEntries(
  lookup: HansWehrLookup,
  signal: AbortSignal,
  token: string,
) {
  const config = getSupabaseConfig()

  if (!config) throw new Error('Private dictionary unavailable')

  const url = new URL(
    '/rest/v1/rpc/quran_reader_hans_wehr_lookup',
    config.supabaseUrl,
  )
  const response = await fetch(url, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal,
    headers: {
      apikey: config.supabasePublishableKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      lemma: lookup.lemma ? getSpelling(lookup.lemma) : null,
      root: lookup.root ? getSpelling(lookup.root) : null,
    }),
  })

  if (!response.ok) throw new Error('Private lookup failed')

  return entrySchema
    .array()
    .nullable()
    .parse(await response.json())
}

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
