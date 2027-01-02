import { useQuery } from '@tanstack/react-query'
import { useContext, useState } from 'react'
import { z } from 'zod'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { StudyAccount } from './reading-drafts'
import { backButton, outlineButton } from './recitation-styles'
import { entry, type BookPage } from './enrolment'
import type { ReadingDrafts } from './reading-drafts'
import type { useDraftWords } from './draft-words'
import { currentMark } from './practice'
import { checkAnswers } from './research-answers'

const jobs = z.array(
  z.object({
    job: z.uuid(),
    ref: currentMark.shape.ref,
    deadline: z.iso.datetime({ offset: true }),
    suggestion: z.json().nullable(),
  }),
)

export function BackgroundResearch({
  page,
  words,
  storage,
  manual,
  review,
  children,
}: {
  readonly review: boolean
  readonly manual: React.ReactNode
  readonly children: (
    results: Awaited<ReturnType<typeof checkAnswers>>,
  ) => React.ReactNode
  readonly page: BookPage
  readonly words: NonNullable<ReturnType<typeof useDraftWords>['data']>
  readonly storage: ReadingDrafts
}) {
  const [open, setOpen] = useState(review)
  const [manualOpen, setManualOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const reading = {
    ...entry.parse(page),
    scheduled_date: storage.scheduled_date,
  }
  const account = useContext(StudyAccount)
  const client = useAccountQueryClient()

  async function request(
    table: 'workers' | 'research' | 'signal',
    signal: AbortSignal,
    body?: unknown,
    remove?: string,
  ) {
    const config = getSupabaseConfig()

    if (!config || !account) throw new Error('Not connected')

    const notify = table === 'signal'
    const path = notify
      ? '/functions/v1/prototype-hifz-research/v1/signal'
      : `/rest/v1/prototype_hifz__${table}`
    const url = new URL(path, config.supabaseUrl)

    if (!body && !notify)
      url.searchParams.set('user_id', `eq.${account.accountId}`)
    if (!body && table === 'research') {
      for (const [name, value] of Object.entries(reading)) {
        const filter = Array.isArray(value)
          ? `{${value.join(',')}}`
          : String(value)
        url.searchParams.set(name, `eq.${filter}`)
      }
    }

    if (remove) {
      url.searchParams.set('job', `eq.${remove}`)
      url.searchParams.set('suggestion', 'is.null')
    }
    const method = body || notify ? 'POST' : 'GET'
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      method: remove ? 'DELETE' : method,
      body: JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        apikey: config.supabasePublishableKey,
        authorization: `Bearer ${await account.getToken(account.accountId)}`,
      },
    })

    if (!response.ok) throw new Error('Research unavailable')

    return body || remove || notify ? null : response.json()
  }

  const connection = useQuery(
    {
      queryKey: ['worker', account?.accountId],
      enabled: open,
      queryFn: async ({ signal }) =>
        z
          .array(z.object({ user_id: z.uuid() }))
          .parse(await request('workers', signal))
          .some((row) => row.user_id === account?.accountId),
    },
    client,
  )

  const queue = useQuery(
    {
      queryKey: ['research', account?.accountId, reading],
      enabled: !!connection.data,
      queryFn: async ({ signal }) =>
        jobs.parse(await request('research', signal)),
      refetchInterval: (query) =>
        query.state.data?.some((job) => !job.suggestion) ? 30000 : false,
    },
    client,
  )

  const ready =
    queue.data?.filter(
      (job) => job.suggestion && words.some((word) => word.ref === job.ref),
    ) ?? []
  const results = useQuery(
    {
      queryKey: [
        'answers',
        account?.accountId,
        reading,
        ready.map((job) => job.job),
      ],
      enabled: !!ready.length,
      queryFn: ({ signal }) =>
        Promise.all(
          ready.map(async (job, index) => {
            const [result] = await checkAnswers(
              JSON.stringify(job.suggestion),
              page.edition,
              [job.ref],
              signal,
            )

            if (!result) throw new Error('Missing answer')

            return { number: index + 1, item: result.item }
          }),
        ),
    },
    client,
  )

  const available = words.filter(
    (word) => !storage.rows.some((row) => row.ref === word.ref),
  )
  const pending = available.filter(
    (word) => !queue.data?.some((job) => job.ref === word.ref),
  )

  const events = import.meta.env.VITE_HIFZ_EVENTS === 'true'
  const [alertFailed, setAlertFailed] = useState<boolean>()

  async function sendAlert() {
    try {
      await request('signal', AbortSignal.timeout(15000))
      setAlertFailed(false)
    } catch {
      setAlertFailed(true)
    }
  }

  async function retryAlert() {
    setSending(true)
    await sendAlert()
    await queue.refetch()
    setSending(false)
  }

  async function send(retry?: z.infer<typeof jobs>[number]) {
    setSending(true)
    setFailed(false)
    const targets = retry
      ? available.filter((word) => word.ref === retry.ref)
      : pending
    const outcome = await Promise.all(
      targets.map(async ({ ref, text }) => {
        try {
          if (retry)
            await request(
              'research',
              AbortSignal.timeout(15000),
              undefined,
              retry.job,
            )

          await request('research', AbortSignal.timeout(15000), {
            ...reading,
            ref,
            word: text,
          })
          return true
        } catch {
          return false
        }
      }),
    )

    if (events && outcome.includes(true)) await sendAlert()

    await Promise.all([queue.refetch(), storage.refreshResearch?.()])
    setFailed(outcome.includes(false))
    setSending(false)
  }

  if (!open)
    return (
      <>
        <button
          type="button"
          className={`${outlineButton} w-full`}
          onClick={() => setOpen(true)}
        >
          Background research
        </button>

        {manual}
      </>
    )
  if (connection.isError || connection.data === false)
    return (
      <>
        <p>No research connection. Copy a request or import answers below.</p>

        {manual}
      </>
    )

  if (queue.isError)
    return (
      <>
        <button
          type="button"
          className={outlineButton}
          onClick={() => queue.refetch()}
        >
          Retry loading research
        </button>

        {manual}
      </>
    )
  if (!queue.data) return <p role="status">Checking connection…</p>
  if (review && !ready.length)
    return (
      <p role="status">
        This answer is no longer available. Return to your drafts.
      </p>
    )

  const waiting = queue.data.filter(
    (job) => !job.suggestion && available.some((word) => word.ref === job.ref),
  )
  const live = waiting.some((job) => Date.parse(job.deadline) > Date.now())
  const answers = results.data && (
    <div key={ready.map((job) => job.job).join()}>{children(results.data)}</div>
  )

  if (review) {
    const outstanding = queue.data.filter(
      (job) => !job.suggestion && Date.parse(job.deadline) > Date.now(),
    )
    const count = queue.data.filter((job) => job.suggestion).length

    return (
      <>
        <strong className="font-book-slab">
          {count} ready · {outstanding.length} waiting
        </strong>

        {answers}

        {outstanding.map((job) => (
          <p className="text-sm text-book-muted" key={job.job}>
            {job.ref} · Waiting
          </p>
        ))}
      </>
    )
  }

  return (
    <section aria-label="Background research">
      <p className="text-sm">
        {events
          ? 'A private email alert tells ChatGPT to check your queue. The email contains no words or references.'
          : 'Your scheduled ChatGPT agent checks your queue.'}{' '}
        ChatGPT receives the selected words, references and request codes for
        Ḥafṣ research with Qaf. Return here within 24 hours. ChatGPT and Qaf may
        retain their own history.
      </p>

      {!available.length && (
        <p>Choose an untouched draft for background research.</p>
      )}

      {failed && (
        <p role="alert">
          Some requests weren’t confirmed. Check the waiting words before
          retrying.
        </p>
      )}

      {pending.length > 0 && (
        <button
          type="button"
          className={`${outlineButton} w-full`}
          disabled={sending}
          onClick={() => send()}
        >
          Request research
        </button>
      )}

      {alertFailed && live && (
        <p role="alert">
          Couldn’t confirm the alert. Your words are still queued. Retry the
          alert or use the manual option.
        </p>
      )}

      {events && live && alertFailed !== false && (
        <button
          type="button"
          className={outlineButton}
          disabled={sending}
          onClick={retryAlert}
        >
          Retry alert
        </button>
      )}

      {!alertFailed && live && (
        <p role="status">
          {events && alertFailed === false
            ? 'Answers usually start arriving within 1–2 minutes. You can continue revising and come back later.'
            : 'You can close this and return to the same words.'}{' '}
          No need to paste anything. Retry after two hours if needed.
        </p>
      )}

      {waiting.map((job) =>
        Date.parse(job.deadline) <= Date.now() ? (
          <div key={job.job}>
            Timed out{' '}
            <button
              type="button"
              className={outlineButton}
              disabled={sending}
              onClick={() => send(job)}
            >
              Retry {job.ref}
            </button>
          </div>
        ) : (
          <p key={job.job}>{job.ref} · Waiting</p>
        ),
      )}

      {answers}

      {events ? (
        <>
          <button
            type="button"
            aria-expanded={manualOpen}
            className={backButton}
            onClick={() => setManualOpen(!manualOpen)}
          >
            Manual option
          </button>

          {manualOpen && manual}
        </>
      ) : (
        <>
          <strong className="mt-4 block font-book-slab">Manual option</strong>

          {manual}
        </>
      )}
    </section>
  )
}
