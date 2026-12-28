import { z } from 'zod'
import { getToday } from './schedule'
import { currentMark } from './practice'
import { getChapters } from '../src/features/quran/quran-api'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { validPage } from '../src/features/mushaf/mushaf-pages'
import { createEditionSource } from '../src/features/mushaf/edition-source'
import { editionSchema } from '../src/features/mushaf/mushaf-source'

export type BookAccount = {
  readonly accountId: string
  readonly getToken: (accountId: string) => Promise<string>
}

const aayah = z.tuple([z.int().positive(), z.int().positive()])
export const entry = z.object({
  edition: editionSchema,
  page: z.number().refine(validPage),
  first_aayah: aayah,
  last_aayah: aayah,
  start_date: z.iso.date(),
})

export type Entry = z.infer<typeof entry>

export const completion = z.object({
  scheduled_date: z.iso.date(),
  completed_date: z.iso.date(),
  mistakes: z.int32().nonnegative(),
  marks: currentMark.array().optional(),
  repetitions: z.int().min(0).max(3).optional(),
})

const bookPage = entry.extend({
  completions: completion.array().refine((records) => {
    const dates = records.map((record) => record.scheduled_date)

    return new Set(dates).size === dates.length
  }, 'Duplicate scheduled reading'),
})
export type BookPage = z.infer<typeof bookPage> & {
  readonly cycleStart?: string | undefined
}
export type CompletedEntry = Entry & z.infer<typeof completion>

const pageBatchSize = 100

async function requestPages(
  { accountId, getToken }: BookAccount,
  options:
    | { readonly record: Entry | CompletedEntry }
    | { readonly signal: AbortSignal | null; readonly offset: number },
) {
  const record = 'record' in options ? options.record : undefined
  const config = getSupabaseConfig()
  if (!config) throw new Error('Missing Supabase configuration')

  const table =
    record && 'scheduled_date' in record
      ? 'prototype_hifz_completions'
      : 'prototype_hifz_pages'
  const url = new URL(`/rest/v1/${table}`, config.supabaseUrl)
  const repetitions =
    record && 'repetitions' in record && typeof record.repetitions === 'number'
      ? record.repetitions
      : undefined

  if (record && 'scheduled_date' in record && repetitions !== undefined) {
    const identity = {
      ...entry.parse(record),
      user_id: accountId,
      scheduled_date: record.scheduled_date,
    }

    for (const [key, value] of Object.entries(identity)) {
      const filter = Array.isArray(value) ? `{${value.join(',')}}` : value

      url.searchParams.set(key, `eq.${filter}`)
    }

    url.searchParams.set('repetitions', `eq.${repetitions - 1}`)
  }

  if ('offset' in options) {
    url.searchParams.set('user_id', `eq.${accountId}`)
    url.searchParams.set(
      'select',
      `${Object.keys(entry.shape).join(',')},completions:prototype_hifz_completions(${Object.keys(completion.shape).join(',')})`,
    )
    url.searchParams.set(
      'order',
      'start_date.desc,page.asc,edition.asc,first_aayah.asc,last_aayah.asc',
    )
    url.searchParams.set('limit', String(pageBatchSize))
    url.searchParams.set('offset', String(options.offset))
  }

  const method = record ? 'POST' : 'GET'
  const body = record ? JSON.stringify({ ...record, user_id: accountId }) : null
  const response = await fetch(url, {
    signal: 'signal' in options ? options.signal : null,
    method: repetitions === undefined ? method : 'PATCH',
    headers: {
      authorization: `Bearer ${await getToken(accountId)}`,
      apikey: config.supabasePublishableKey,
      Prefer: record ? 'resolution=ignore-duplicates' : 'count=exact',
      'Content-Type': 'application/json',
    },
    body: repetitions === undefined ? body : JSON.stringify({ repetitions }),
  })
  if (!response.ok) throw new Error('Book request failed')

  return response
}

export async function loadCycleStart(
  { accountId, getToken }: BookAccount,
  signal: AbortSignal,
) {
  const config = getSupabaseConfig()

  if (!config) throw new Error('Missing Supabase configuration')

  const response = await fetch(new URL('/auth/v1/user', config.supabaseUrl), {
    signal,
    headers: {
      authorization: `Bearer ${await getToken(accountId)}`,
      apikey: config.supabasePublishableKey,
    },
  })

  if (!response.ok) throw new Error('Could not load revision cycle')

  const profile = z
    .object({
      id: z.literal(accountId),
      user_metadata: z
        .object({ hifz_cycle_start: z.iso.date().optional() })
        .optional(),
    })
    .parse(await response.json())

  return profile.user_metadata?.hifz_cycle_start
}

export async function listPages(
  account: BookAccount,
  signal: AbortSignal | null,
) {
  let pages: readonly BookPage[] = []
  let total: number | undefined

  while (true) {
    const response = await requestPages(account, {
      signal,
      offset: pages.length,
    })
    const batch = bookPage
      .array()
      .max(pageBatchSize)
      .parse(await response.json())
    const range = response.headers.get('content-range')
    const next = pages.length + batch.length

    if (total === undefined && range === '*/0' && !batch.length) return []

    total ??= Number(range?.split('/')[1])

    if (
      !Number.isSafeInteger(total) ||
      !batch.length ||
      next > total ||
      range !== `${pages.length}-${next - 1}/${total}`
    )
      throw new Error('Incomplete book')

    pages = [...pages, ...batch]

    if (next === total) break
  }

  if (new Set(pages.map(pageKey)).size !== pages.length)
    throw new Error('Duplicate enrolment')

  return pages
}

export async function startPage(account: BookAccount, record: Entry) {
  await requestPages(account, { record })
}

export async function completeRecitation(
  account: BookAccount,
  record: CompletedEntry,
) {
  await requestPages(account, { record })
}

export function describePage(record: Entry) {
  return `Page ${record.page} · ${record.first_aayah.join(':')}–${record.last_aayah.join(':')}`
}

export function pageKey(record: Entry) {
  return record.edition + describePage(record) + record.start_date
}

export function hasRepeatedPassage(
  pages: readonly BookPage[],
  record: BookPage,
) {
  const passage = describePage(record)

  return pages.some(
    (page) =>
      page.page === record.page &&
      page.start_date !== record.start_date &&
      describePage(page) === passage,
  )
}

export function getCompletion(record: BookPage, date: string) {
  return record.completions.find((read) => read.scheduled_date === date)
}

export async function loadPage(
  edition: Entry['edition'],
  page: number,
  signal: AbortSignal,
): Promise<Entry> {
  const source = createEditionSource(edition)
  const words = await source.loadWords(page, { signal })
  const references = words.map(({ ref }) =>
    ref?.split(':').slice(0, 2).map(Number),
  )

  return {
    edition: source.edition,
    page,
    first_aayah: aayah.parse(references[0]),
    last_aayah: aayah.parse(references.at(-1)),
    start_date: getToday(),
  }
}

type Reference = Entry['first_aayah']

export function parseReference(value: string) {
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

export type AayahRange = Pick<Entry, 'first_aayah' | 'last_aayah'>

export function containsWord(record: AayahRange, ref: string) {
  const verse = parseReference(ref.split(':').slice(0, 2).join(':'))

  return (
    verse &&
    !precedes(verse, record.first_aayah) &&
    !precedes(record.last_aayah, verse)
  )
}

export function getPageRange(record: Entry, first: string, last: string) {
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

  return { ...record, first_aayah: start, last_aayah: end }
}

export async function getPassage(record: Entry, first: string, last: string) {
  const range = getPageRange(record, first, last)

  if (!range) return undefined

  if (
    first === record.first_aayah.join(':') &&
    last === record.last_aayah.join(':')
  )
    return record

  const chapters = await getChapters(new AbortController().signal)
  const valid = [range.first_aayah, range.last_aayah].every(
    ([chapter, verse]) =>
      chapters.some(({ id, verses }) => chapter === id && verse <= verses),
  )

  if (!valid) return undefined

  return range
}
