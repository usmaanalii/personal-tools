import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { z } from 'zod'
import { server } from '../src/test-server'
import { account, backend, createDraftStore } from './test-utils/book'
import { entry } from './enrolment'
import comparison from './design-history/reading-study-drafts/Al-Isra-90-91.json'
import { openResearch, openResearchBook, today } from './test-utils/research'

const workers = `${backend}/rest/v1/prototype_hifz__workers`
const queue = `${backend}/rest/v1/prototype_hifz__research`
const eventUrl = `${backend}/functions/v1/prototype-hifz-research/v1/signal`

it('keeps copy and import available with background research disconnected', async () => {
  const { user } = await openResearch()
  server.use(http.get(workers, () => HttpResponse.json([])))

  await user.click(screen.getByRole('button', { name: 'Background research' }))

  expect(await screen.findByText(/No research connection/)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Copy Qaf request' })).toBeEnabled()
  expect(
    screen.getByRole('button', { name: 'Import Qaf answers' }),
  ).toBeEnabled()
})

function connectWorker() {
  server.use(http.get(workers, () => HttpResponse.json([{ user_id: account }])))
}

it('collapses manual tools for a connected event worker and lets the learner open them', async () => {
  vi.stubEnv('VITE_HIFZ_EVENTS', 'true')
  const { user } = await openResearch()
  connectWorker()
  server.use(http.get(queue, () => HttpResponse.json([])))

  await user.click(screen.getByRole('button', { name: 'Background research' }))

  expect(await screen.findByText(/email alert/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Copy Qaf request' })).toBeNull()

  await user.click(screen.getByText('Manual option'))

  expect(screen.getByRole('button', { name: 'Copy Qaf request' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Import Qaf answers' }),
  ).toBeVisible()
})

it('alerts the worker once after both words queue without saving a draft', async ({
  onTestFinished,
}) => {
  vi.stubEnv('VITE_HIFZ_EVENTS', 'true')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  const signals: unknown[] = []

  const records = createDraftStore()
  const { user, page } = await openResearch(records)
  const jobs: unknown[] = []
  connectWorker()
  server.use(
    http.get(queue, () => HttpResponse.json(jobs)),
    http.post(eventUrl, async ({ request }) => {
      signals.push([
        jobs.length,
        request.headers.get('authorization'),
        await request.text(),
      ])

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(queue, async ({ request }) => {
      if (request.headers.get('authorization') !== 'Bearer learner-token')
        return HttpResponse.error()

      const body = z.record(z.string(), z.unknown()).parse(await request.json())
      jobs.push({
        ...body,
        job: crypto.randomUUID(),
        deadline: '2099-01-01T01:00:00Z',
        suggestion: null,
      })

      return new HttpResponse(null, { status: 201 })
    }),
  )

  await user.click(screen.getByRole('button', { name: 'Background research' }))
  await user.click(
    await screen.findByRole('button', { name: 'Request research' }),
  )

  expect(await screen.findByText('17:90:6 · Waiting')).toBeVisible()
  expect(
    screen.getByText(/Answers usually start arriving within 1–2 minutes/),
  ).toBeVisible()
  expect(screen.getByText(/You can continue revising/)).toBeVisible()
  expect(screen.getByText('Manual option')).toBeVisible()
  expect(screen.getByText('17:95:5 · Waiting')).toBeVisible()
  expect(jobs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        ...entry.parse(page),
        scheduled_date: today,
        ref: '17:90:6',
        word: 'تَفۡجُرَ',
      }),
      expect.objectContaining({ ref: '17:95:5', word: 'ٱلۡأَرۡضِ' }),
    ]),
  )
  expect(jobs).toHaveLength(2)
  expect(signals).toEqual([[2, 'Bearer learner-token', '']])
  expect(records.size).toBe(0)
})

function returnedJobs() {
  return [
    {
      job: crypto.randomUUID(),
      ref: '17:90:6',
      deadline: '2099-01-01T01:00:00Z',
      suggestion: comparison,
    },
    {
      job: crypto.randomUUID(),
      ref: '17:95:5',
      deadline: '2025-01-01T01:00:00Z',
      suggestion: null,
    },
  ]
}

it('shows waiting next to both queued words when returning to the drafts', async () => {
  vi.stubEnv('VITE_HIFZ_EVENTS', 'true')
  const jobs: unknown[] = []
  connectWorker()
  server.use(
    http.get(queue, () => HttpResponse.json(jobs)),
    http.post(queue, async ({ request }) => {
      const body = z.record(z.string(), z.unknown()).parse(await request.json())
      jobs.push({
        ...body,
        job: crypto.randomUUID(),
        deadline: '2099-01-01T01:00:00Z',
        suggestion: null,
      })

      return new HttpResponse(null, { status: 201 })
    }),
    http.post(eventUrl, () => new HttpResponse(null, { status: 204 })),
  )

  const { user } = await openResearch()
  await user.click(screen.getByRole('button', { name: 'Background research' }))
  await user.click(
    await screen.findByRole('button', { name: 'Request research' }),
  )
  await screen.findByText('17:90:6 · Waiting')

  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))

  expect(await screen.findAllByText('Qaf · Waiting')).toHaveLength(2)
})

function openPartialResearch() {
  vi.stubEnv('VITE_HIFZ_EVENTS', 'true')
  const book = openResearchBook()
  const jobs = returnedJobs().map((job) => ({
    ...entry.parse(book.page),
    scheduled_date: today,
    ...job,
    deadline: '2099-01-01T01:00:00Z',
  }))

  connectWorker()
  server.use(
    http.get(queue, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('user_id') !== `eq.${account}`) return HttpResponse.error()
      if (params.has('scheduled_date')) return HttpResponse.json(jobs)

      return HttpResponse.json(
        jobs.map(({ suggestion, ...row }) => ({
          ...row,
          kind: suggestion?.type ?? null,
        })),
      )
    }),
  )

  return book
}

it('summarises partial research on Today and opens the reading with the ready word', async () => {
  const { user } = openPartialResearch()

  await user.click(await screen.findByText('Study drafts'))

  expect(await screen.findByText('1 ready · 1 waiting')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Review' }))

  expect(
    await screen.findByRole('button', { name: 'Review answer 17:90:6' }),
  ).toBeEnabled()
  expect(screen.getByText('Qaf · Waiting')).toBeVisible()
  expect(screen.getByRole('checkbox', { name: /17:95:5/ })).not.toBeChecked()
})

it('opens a concealed answer from its word without selecting the waiting word', async () => {
  const { user } = openPartialResearch()
  await user.click(await screen.findByText('Study drafts'))
  await user.click(screen.getByRole('button', { name: /Page 291 .* drafts/ }))

  await user.click(
    await screen.findByRole('button', { name: 'Review answer 17:90:6' }),
  )

  expect(
    await screen.findByRole('button', { name: 'Reveal answer' }),
  ).toBeEnabled()
  expect(screen.queryByText(comparison.answer)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Retry alert' })).toBeNull()
})

it('explains a vanished answer without offering to queue the word again', async () => {
  const { user } = openPartialResearch()
  await user.click(await screen.findByText('Study drafts'))
  await user.click(await screen.findByRole('button', { name: 'Review' }))
  server.use(http.get(queue, () => HttpResponse.json([])))

  await user.click(
    await screen.findByRole('button', { name: 'Review answer 17:90:6' }),
  )

  expect(await screen.findByText(/answer is no longer available/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Request research' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Back to drafts' }))

  await screen.findByRole('checkbox', { name: /17:90:6/ })
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: /Review answer/ })).toBeNull(),
  )
})

it('keeps the other word waiting after reviewing and keeping a single answer', async () => {
  const { user } = openPartialResearch()
  await user.click(await screen.findByText('Study drafts'))
  await user.click(await screen.findByRole('button', { name: 'Review' }))
  await user.click(
    await screen.findByRole('button', { name: 'Review answer 17:90:6' }),
  )

  expect(await screen.findByText('17:95:5 · Waiting')).toBeVisible()
  const review = within(screen.getByRole('dialog', { name: 'Qaf research' }))
  expect(review.getByText('1 ready · 1 waiting')).toBeVisible()
  expect(review.queryByText('Manual option')).toBeNull()
  await user.click(await screen.findByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await user.click(
    await screen.findByRole('button', { name: 'Back to drafts' }),
  )

  expect(await screen.findByText('Qaf comparison')).toBeVisible()
  expect(screen.getByText('Qaf · Waiting')).toBeVisible()
  expect(screen.queryByRole('button', { name: /Review answer/ })).toBeNull()
})

it('recovers an unattended answer behind reveal and keeps it only on request', async () => {
  const records = createDraftStore()
  const { user } = await openResearch(records)
  const jobs = returnedJobs()
  connectWorker()
  server.use(http.get(queue, () => HttpResponse.json(jobs)))

  await user.click(screen.getByRole('button', { name: 'Background research' }))

  expect(await screen.findByText('17:90:6 · Comparison')).toBeVisible()
  expect(screen.queryByText(comparison.answer)).toBeNull()
  expect(records.size).toBe(0)
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  expect(screen.getByText(comparison.answer)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  expect(await screen.findByText('Kept as draft')).toBeVisible()
  expect([...records.values()][0]?.question_id).toBeNull()
})

it('retries only the expired job while preserving the returned comparison', async () => {
  const { user } = await openResearch()
  const jobs = returnedJobs()
  const retried: string[] = []
  connectWorker()
  server.use(
    http.get(queue, () => HttpResponse.json(jobs)),
    http.delete(queue, ({ request }) => {
      const filter = new URL(request.url).searchParams

      if (
        filter.get('job') !== `eq.${jobs[1]?.job}` ||
        filter.get('suggestion') !== 'is.null'
      )
        return HttpResponse.error()

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(queue, async ({ request }) => {
      const body = await request.json()
      retried.push(z.object({ ref: z.string() }).parse(body).ref)

      return new HttpResponse(null, { status: 201 })
    }),
  )

  await user.click(screen.getByRole('button', { name: 'Background research' }))
  await user.click(await screen.findByRole('button', { name: 'Retry 17:95:5' }))

  expect(await screen.findByText('17:90:6 · Comparison')).toBeVisible()
  expect(retried).toEqual(['17:95:5'])
})

it('retries a failed alert without adding the waiting words again', async ({
  onTestFinished,
}) => {
  vi.stubEnv('VITE_HIFZ_EVENTS', 'true')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  const { user } = await openResearch()
  const jobs: unknown[] = []
  let alerts = 0
  connectWorker()
  server.use(
    http.get(queue, () => HttpResponse.json(jobs)),
    http.post(queue, async ({ request }) => {
      const { ref } = z.object({ ref: z.string() }).parse(await request.json())

      jobs.push({
        ref,
        job: crypto.randomUUID(),
        suggestion: null,
        deadline: '2099-01-01T01:00:00Z',
      })
      return new HttpResponse(null, { status: 201 })
    }),
    http.post(eventUrl, () => {
      alerts += 1

      return new HttpResponse(null, { status: alerts === 1 ? 503 : 204 })
    }),
  )

  await user.click(screen.getByRole('button', { name: 'Background research' }))
  await user.click(
    await screen.findByRole('button', { name: 'Request research' }),
  )

  expect(await screen.findByText(/Couldn’t confirm the alert/)).toBeVisible()
  expect(
    screen.getByText(/Retry the alert or use the manual option/),
  ).toBeVisible()
  expect(screen.queryByText(/1–2 minutes/)).toBeNull()
  expect(await screen.findByText('17:90:6 · Waiting')).toBeVisible()
  expect(screen.queryByText(/No need to paste/)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Retry alert' }))

  expect(await screen.findByText(/No need to paste/)).toBeVisible()
  expect(screen.queryByText(/Couldn’t confirm the alert/)).toBeNull()
  expect(alerts).toBe(2)
  expect(jobs).toHaveLength(2)
})

it('offers alert recovery for waiting words on reopening without sending automatically', async ({
  onTestFinished,
}) => {
  vi.stubEnv('VITE_HIFZ_EVENTS', 'true')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  const { user } = await openResearch()
  const jobs = returnedJobs().map((row) => ({ ...row, suggestion: null }))
  connectWorker()
  server.use(http.get(queue, () => HttpResponse.json(jobs)))

  await user.click(screen.getByRole('button', { name: 'Background research' }))

  expect(await screen.findByText(/email alert/)).toBeVisible()
  expect(screen.queryByText(/1–2 minutes/)).toBeNull()
  expect(
    screen.getByText(/You can close this and return to the same words/),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: 'Retry alert' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Retry 17:95:5' })).toBeEnabled()
  expect(screen.queryByText(/scheduled ChatGPT agent/)).toBeNull()
})
