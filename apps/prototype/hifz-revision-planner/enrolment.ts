import { z } from 'zod'
import {
  aayah,
  parseReference,
} from '@prototype/src/features/quran/aayah-reference'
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

export const entry = z.object({
  edition: editionSchema,
  page: z.number().refine(validPage),
  first_aayah: aayah,
  last_aayah: aayah,
  start_date: z.iso.date(),
})

export type Entry = z.infer<typeof entry>

const salah = z.object({
  recited_date: z.iso.date(),
  from_aayah: aayah,
  to_aayah: aayah,
  recorded_at: z.iso.datetime({ offset: true }),
})

export type Salah = z.infer<typeof salah>

const attempt = salah.extend({
  attempt_id: z.uuid().optional(),
  marks: currentMark.array().nullish(),
})

export type PracticeAttempt = z.infer<typeof attempt>

export const periods = ['Morning', 'Afternoon', 'Evening', 'Night'] as const
export const timing = z.object({
  recited_at: z.iso.datetime({ offset: true }).nullish(),
  recited_timezone: z.string().nullish(),
  recited_period: z.enum(periods).nullish(),
  time_source: z.enum(['just_now', 'manual', 'approximate']).nullish(),
})
export type Timing = z.infer<typeof timing>
export const completion = timing.extend({
  image_added_at: z.iso.datetime({ offset: true }).nullish(),
  full_page: z.boolean().nullish(),
  repeats: attempt.array().optional(),
  scheduled_date: z.iso.date(),
  completed_date: z.iso.date(),
  mistakes: z.int32().nonnegative().nullable(),
  marks: currentMark.array().optional(),
  repetitions: z.int().min(0).max(3).optional(),
  recorded_at: z.iso.datetime({ offset: true }).nullish(),
  salah: salah.array().optional(),
})

export type Reading = z.infer<typeof completion>
export type Correction = Timing &
  Pick<Reading, 'image_added_at' | 'marks' | 'mistakes' | 'completed_date'>

const bookPage = entry.extend({
  standalone: attempt.array().optional(),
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

  if ('offset' in options) {
    url.searchParams.set('user_id', `eq.${accountId}`)
    url.searchParams.set(
      'select',
      `${Object.keys(entry.shape).join(',')},standalone:prototype_hifz__repeats(${Object.keys(attempt.shape).join(',')}),completions:prototype_hifz_completions(${Object.keys(completion.omit({ salah: true, repeats: true }).shape).join(',')},repeats:prototype_hifz__repeats(${Object.keys(attempt.shape).join(',')}),salah:prototype_hifz__salah(${Object.keys(salah.shape).join(',')}))`,
    )
    url.searchParams.set('standalone.scheduled_date', 'is.null')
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
    method,
    headers: {
      authorization: `Bearer ${await getToken(accountId)}`,
      apikey: config.supabasePublishableKey,
      Prefer: record ? 'resolution=ignore-duplicates' : 'count=exact',
      'Content-Type': 'application/json',
    },
    body,
  })
  if (!response.ok) throw new Error('Book request failed')

  return response
}

export type SalahChange = {
  readonly table: 'salah' | 'repeats'
  readonly page: BookPage
  readonly scheduled: string | null
  readonly passage: Omit<PracticeAttempt, 'recorded_at'>
  readonly action: 'record' | 'undo'
}

export function matchesSalah(
  saved: SalahChange['passage'],
  passage: SalahChange['passage'],
) {
  return (
    saved.recited_date === passage.recited_date &&
    saved.from_aayah.join(':') === passage.from_aayah.join(':') &&
    saved.to_aayah.join(':') === passage.to_aayah.join(':')
  )
}

export async function saveSalah(
  { accountId, getToken }: BookAccount,
  { page, scheduled, passage, action, table }: SalahChange,
) {
  const config = getSupabaseConfig()

  if (!config) throw new Error('Missing Supabase configuration')

  const url = new URL(`/rest/v1/prototype_hifz__${table}`, config.supabaseUrl)
  const record = {
    user_id: accountId,
    ...entry.parse(page),
    scheduled_date: scheduled,
    ...passage,
  }
  const undo = action === 'undo'

  if (undo) {
    for (const [key, value] of Object.entries(record)) {
      const filter = Array.isArray(value) ? `{${value.join(',')}}` : value

      url.searchParams.set(key, `eq.${filter}`)
    }
  }

  const response = await fetch(url, {
    method: undo ? 'DELETE' : 'POST',
    headers: {
      authorization: `Bearer ${await getToken(accountId)}`,
      apikey: config.supabasePublishableKey,
      Prefer: 'resolution=ignore-duplicates',
      'Content-Type': 'application/json',
    },
    body: undo ? null : JSON.stringify(record),
  })

  if (!response.ok) throw new Error('Could not save salah')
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

export async function correctReading(
  { accountId, getToken }: BookAccount,
  page: Entry,
  scheduled_date: string,
  changes: Partial<Correction>,
) {
  const config = getSupabaseConfig()
  if (!config) throw new Error('Missing Supabase configuration')
  const url = new URL('/rest/v1/prototype_hifz_completions', config.supabaseUrl)
  for (const [key, value] of Object.entries({
    user_id: accountId,
    ...entry.parse(page),
    scheduled_date,
  })) {
    url.searchParams.set(
      key,
      `eq.${Array.isArray(value) ? `{${value.join(',')}}` : value}`,
    )
  }
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${await getToken(accountId)}`,
      apikey: config.supabasePublishableKey,
      Prefer: 'return=representation',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(changes),
  })
  if (!response.ok) throw new Error('Could not update reading')
  const [saved] = z.tuple([completion]).parse(await response.json())
  if (saved.scheduled_date !== scheduled_date) throw new Error('Wrong reading')
  return saved
}
