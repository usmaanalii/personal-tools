import { queryOptions, useQuery } from '@tanstack/react-query'
import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import { z } from 'zod'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import {
  createStudyQuestionClient,
  questionSchema,
} from '../src/features/study/study-question-client'
import { type BookAccount, type Entry, entry, pageKey } from './enrolment'
import { currentMark } from './practice'
import type { DraftChange, useDraftWords } from './draft-words'

export function getPrompt(ref: DraftChange['ref']) {
  const [, aayah, word] = ref.split(':')

  return `ما الكلمة رقم ${word} في الآية ${aayah}؟`
}

export const StudyAccount = createContext<BookAccount | null>(null)

export function useSavedPrompts(enabled: boolean) {
  const account = useContext(StudyAccount)
  const client = useAccountQueryClient()

  return useQuery(
    {
      queryKey: ['word-prompts', account?.accountId],
      enabled: !!account && enabled,
      queryFn: ({ signal }) => {
        if (!account) throw new Error('Book unavailable')

        return createStudyQuestionClient(account.accountId, () =>
          account.getToken(account.accountId),
        ).listWordPrompts(signal)
      },
    },
    client,
  )
}

export const storedDraft = entry.extend({
  ref: currentMark.shape.ref,
  user_id: z.uuid(),
  scheduled_date: z.iso.date(),
  edits: questionSchema
    .pick({
      question: true,
      answer: true,
      personal_note: true,
      passages: true,
      capture_details: true,
    })
    .nullable(),
  id: z.uuid(),
  question_id: z.uuid().nullable(),
})

export type Stored = z.infer<typeof storedDraft>

async function request(
  { accountId, getToken }: BookAccount,
  signal: AbortSignal,
  options:
    | { offset: number }
    | {
        record: Omit<Stored, 'id' | 'question_id' | 'user_id'>
        reserve: boolean
      } = { offset: 0 },
): Promise<Stored[]> {
  const config = getSupabaseConfig()

  if (!config) throw new Error('Missing Supabase configuration')

  const url = new URL('/rest/v1/prototype_hifz__drafts', config.supabaseUrl)
  const change = 'record' in options ? options.record : undefined
  const offset = 'offset' in options ? options.offset : 0
  const resolution =
    'reserve' in options && options.reserve
      ? 'ignore-duplicates'
      : 'merge-duplicates'

  if (!change) {
    url.searchParams.set('user_id', `eq.${accountId}`)
    url.searchParams.set('order', 'id.asc')
    url.searchParams.set('offset', String(offset))
  }

  const response = await fetch(url, {
    method: change ? 'POST' : 'GET',
    headers: {
      authorization: `Bearer ${await getToken(accountId)}`,
      apikey: config.supabasePublishableKey,
      'Content-Type': 'application/json',
      Prefer: change
        ? `resolution=${resolution},return=representation`
        : 'count=exact',
    },
    signal,
    cache: 'no-store',
    body: change ? JSON.stringify({ ...change, user_id: accountId }) : null,
  })

  if (!response.ok) throw new Error('Draft request failed')

  const rows = storedDraft.array().parse(await response.json())

  if (rows.some((row) => row.user_id !== accountId))
    throw new Error('Wrong learner')

  if (change) return rows

  const range = response.headers.get('content-range')
  const next = offset + rows.length
  const total = Number(range?.split('/')[1])

  if (range === '*/0' && next === 0) return []
  if (
    !rows.length ||
    range !== `${offset}-${next - 1}/${total}` ||
    next > total
  )
    throw new Error('Incomplete drafts')

  if (next === total) return rows

  return [
    ...rows,
    ...(await request({ accountId, getToken }, signal, { offset: next })),
  ]
}

const researchStatus = entry.extend({
  scheduled_date: z.iso.date(),
  ref: currentMark.shape.ref,
  deadline: z.iso.datetime({ offset: true }),
  kind: z.string().nullish(),
})

async function loadResearchStatus(account: BookAccount, signal: AbortSignal) {
  const config = getSupabaseConfig()
  if (!config) throw new Error('Missing Supabase configuration')

  const url = new URL('/rest/v1/prototype_hifz__research', config.supabaseUrl)
  url.searchParams.set('user_id', `eq.${account.accountId}`)
  url.searchParams.set(
    'select',
    'edition,page,first_aayah,last_aayah,start_date,scheduled_date,ref,deadline,kind:suggestion->>type',
  )

  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: {
      authorization: `Bearer ${await account.getToken(account.accountId)}`,
      apikey: config.supabasePublishableKey,
    },
  })

  if (!response.ok) throw new Error('Research status unavailable')

  return researchStatus.array().parse(await response.json())
}

export function useReadingDrafts(account: BookAccount, enabled: boolean) {
  const client = useAccountQueryClient()
  const events = import.meta.env.VITE_HIFZ_EVENTS === 'true'
  const progress = useQuery(
    {
      queryKey: ['research-status', account.accountId],
      enabled: enabled && events,
      queryFn: ({ signal }) => loadResearchStatus(account, signal),
      refetchOnWindowFocus: true,
      refetchInterval: ({ state }) =>
        state.data?.some(
          (job) => !job.kind && Date.parse(job.deadline) > Date.now(),
        )
          ? 30000
          : false,
    },
    client,
  )
  const options = queryOptions({
    queryKey: ['reading-drafts', account.accountId],
    queryFn: ({ signal }) => request(account, signal),
    enabled,
  })
  const query = useQuery(options, client)
  const lifetime = useRef<AbortController | null>(null)

  useLayoutEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller

    return () => controller.abort()
  }, [])

  function getSignal() {
    const signal = lifetime.current?.signal

    if (!signal) throw new Error('Book unavailable')

    signal.throwIfAborted()

    return signal
  }

  function forReading(page: Entry, scheduled_date: string) {
    const rows =
      query.data?.filter(
        (row) =>
          pageKey(row) === pageKey(page) &&
          row.scheduled_date === scheduled_date,
      ) ?? []

    function update(row: Stored) {
      client.setQueryData(options.queryKey, (current) => [
        ...(current ?? []).filter((item) => item.id !== row.id),
        row,
      ])
    }

    async function keep(change: DraftChange, reserve = false) {
      const signal = getSignal()
      const record = { ...entry.parse(page), scheduled_date, ...change }
      const [inserted] = await request(account, signal, { record, reserve })
      const row =
        inserted ??
        (await request(account, signal)).find(
          (item) =>
            item.ref === change.ref &&
            pageKey(item) === pageKey(page) &&
            item.scheduled_date === scheduled_date,
        )

      signal.throwIfAborted()

      if (
        !row ||
        row.ref !== change.ref ||
        pageKey(row) !== pageKey(page) ||
        row.scheduled_date !== scheduled_date
      )
        throw new Error('Wrong reading')

      update(row)

      return row
    }

    async function accept({
      ref,
      text,
      number,
    }: NonNullable<ReturnType<typeof useDraftWords>['data']>[number]) {
      const known = rows.find((item) => item.ref === ref)
      const draft =
        known ??
        (await keep(
          {
            ref,
            edits: {
              question: getPrompt(ref),
              answer: text,
              personal_note: null,
            },
          },
          true,
        ))

      if (!draft.edits) return 'removed'
      if (
        !known &&
        (draft.edits.question !== getPrompt(ref) ||
          draft.edits.answer !== text ||
          draft.edits.personal_note)
      )
        return 'changed'

      const study = createStudyQuestionClient(account.accountId, () =>
        account.getToken(account.accountId),
      )
      const signal = getSignal()
      const [surah, aayah] = ref.split(':').map(Number)
      const question = questionSchema.parse({
        ...draft.edits,
        id: draft.id,
        word: ref,
        edition: page.edition,
        page: number,
        surah,
        aayah,
      })

      // A dropped response can follow a committed insert. Check the reserved ID either way.
      await study.save(question, signal).catch(() => signal.throwIfAborted())
      const saved = await study.getQuestion(draft.id, signal)

      signal.throwIfAborted()

      if (
        saved?.word !== ref ||
        saved.edition !== page.edition ||
        saved.page !== number
      )
        throw new Error('Could not verify saved word')

      update({ ...draft, edits: null, question_id: saved.id })

      return 'saved'
    }

    const research =
      progress.data?.filter(
        (job) =>
          pageKey(job) === pageKey(page) &&
          job.scheduled_date === scheduled_date &&
          !rows.some((row) => row.ref === job.ref),
      ) ?? []

    return {
      rows,
      keep,
      accept,
      scheduled_date,
      research,
      refreshResearch: events ? progress.refetch : undefined,
    }
  }

  return { forReading, query }
}

export type ReadingDrafts = ReturnType<
  ReturnType<typeof useReadingDrafts>['forReading']
>
