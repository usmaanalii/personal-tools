import { z } from 'zod'
import { getChapters } from '../src/features/quran/quran-api'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createQulSource, validPage } from '../src/features/mushaf/mushaf-pages'
import { createQuranFoundationSource } from '../src/features/mushaf/quran-foundation-source'
import type { MushafSourceChoice } from '../src/features/mushaf/mushaf-source-select'

export type BookAccount = {
  readonly accountId: string
  readonly getToken: (accountId: string) => Promise<string>
}

const aayah = z.tuple([z.int().positive(), z.int().positive()])
export const entry = z.object({
  edition: z.enum(['qul-1421h', 'foundation-1441h']),
  page: z.number().refine(validPage),
  first_aayah: aayah,
  last_aayah: aayah,
  start_date: z.iso.date(),
})

export type Entry = z.infer<typeof entry>

export async function requestPages(
  { accountId, getToken }: BookAccount,
  options: { readonly record: Entry } | { readonly signal: AbortSignal },
) {
  const record = 'record' in options ? options.record : undefined
  const config = getSupabaseConfig()
  if (!config) throw new Error('Missing Supabase configuration')

  const url = new URL('/rest/v1/prototype_hifz_pages', config.supabaseUrl)
  if (!record) {
    url.searchParams.set('user_id', `eq.${accountId}`)
    url.searchParams.set('order', 'start_date.desc,page.asc')
  }

  const response = await fetch(url, {
    signal: 'signal' in options ? options.signal : null,
    method: record ? 'POST' : 'GET',
    headers: {
      authorization: `Bearer ${await getToken(accountId)}`,
      apikey: config.supabasePublishableKey,
      ...(record ? { Prefer: 'resolution=ignore-duplicates' } : {}),
      'Content-Type': 'application/json',
    },
    body: record ? JSON.stringify({ ...record, user_id: accountId }) : null,
  })
  if (!response.ok) throw new Error('Book request failed')

  return response
}

export function describePage(record: Entry) {
  const edition =
    record.edition === 'qul-1421h' ? 'QUL 1421H' : 'Quran Foundation 1441H'

  return `${edition} · Page ${record.page} · ${record.first_aayah.join(':')}–${record.last_aayah.join(':')}`
}

export async function loadPage(
  choice: MushafSourceChoice,
  page: number,
  signal: AbortSignal,
): Promise<Entry> {
  const source =
    choice === 'tarteel' ? createQulSource() : createQuranFoundationSource()
  const words = await source.loadWords(page, { signal })
  const references = words.map(({ ref }) =>
    ref?.split(':').slice(0, 2).map(Number),
  )

  return {
    edition: source.edition,
    page,
    first_aayah: aayah.parse(references[0]),
    last_aayah: aayah.parse(references.at(-1)),
    start_date: new Date().toLocaleDateString('sv-SE'),
  }
}

type Reference = Entry['first_aayah']

function parseReference(value: string) {
  if (!/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(value.trim())) return undefined

  return aayah.safeParse(value.trim().split(':').map(Number)).data
}

function precedes(
  [chapter, verse]: Reference,
  [otherChapter, otherVerse]: Reference,
) {
  return (
    chapter < otherChapter || (chapter === otherChapter && verse < otherVerse)
  )
}

export async function getPassage(record: Entry, first: string, last: string) {
  const start = parseReference(first)
  const end = parseReference(last)

  if (
    !start ||
    !end ||
    precedes(end, start) ||
    precedes(end, record.first_aayah) ||
    precedes(record.last_aayah, start)
  )
    return undefined

  if (
    first === record.first_aayah.join(':') &&
    last === record.last_aayah.join(':')
  )
    return record

  const chapters = await getChapters(new AbortController().signal)
  const valid = [start, end].every(([chapter, verse]) =>
    chapters.some(({ id, verses }) => chapter === id && verse <= verses),
  )

  if (!valid) return undefined

  return { ...record, first_aayah: start, last_aayah: end }
}
