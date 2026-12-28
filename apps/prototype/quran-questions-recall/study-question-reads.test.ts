import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../src/test-server'
import { createStudyQuestionClient } from '@prototype/src/features/study/study-question-client'
import {
  accountId,
  questions,
} from './test-utils/quran-questions-recall-testing'
import { buildQuestion } from './test-utils/study-recall-testing'

function openQuestions() {
  vi.stubEnv('VITE_SUPABASE_URL', new URL(questions).origin)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  return createStudyQuestionClient(accountId, async () => 'account-token')
}

it('returns the requested question for the current account', async () => {
  const client = openQuestions()
  const saved = buildQuestion({ answer: 'Answer for the selected question' })
  server.use(
    http.get(questions, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        params.get('id') !== `eq.${saved.id}` ||
        params.get('user_id') !== `eq.${accountId}` ||
        params.has('order')
      )
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json([saved])
    }),
  )

  const question = await client.getQuestion(
    saved.id,
    new AbortController().signal,
  )

  expect(question).toEqual(saved)
})

it('returns null when the question is missing', async () => {
  const client = openQuestions()
  server.use(http.get(questions, () => HttpResponse.json([])))

  const result = await client.getQuestion(
    crypto.randomUUID(),
    new AbortController().signal,
  )

  expect(result).toBeNull()
})

it('rejects a different question returned for the requested ID', async () => {
  const client = openQuestions()
  const other = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([other])))

  const result = client.getQuestion(
    crypto.randomUUID(),
    new AbortController().signal,
  )

  await expect(result).rejects.toThrow('Unexpected question')
})

it('rejects the lookup when the question service is unavailable', async () => {
  const client = openQuestions()
  server.use(http.get(questions, () => new HttpResponse(null, { status: 503 })))

  const result = client.getQuestion(
    crypto.randomUUID(),
    new AbortController().signal,
  )

  await expect(result).rejects.toThrow('Could not load question')
})

it('returns the remaining title when the next page is requested', async () => {
  const client = openQuestions()
  const signal = new AbortController().signal
  const created_at = '2026-12-24T09:01:00.123456Z'
  const first = Array.from({ length: 100 }, (_, index) => ({
    created_at,
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    question: `Question ${index + 1}`,
  }))

  const last = {
    created_at,
    id: crypto.randomUUID(),
    question: 'Next question',
  }
  const reads = vi.fn()
  server.use(
    http.get(questions, ({ request }) => {
      const params = new URL(request.url).searchParams
      reads()

      if (!params.has('or')) return HttpResponse.json(first)
      if (
        params.get('or') !==
        `(created_at.lt.${created_at},and(created_at.eq.${created_at},id.gt.${first.at(-1)?.id}))`
      )
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json([last])
    }),
  )

  const page = await client.listSummaries(signal)

  expect(reads).toHaveBeenCalledTimes(1)
  expect(page.next).not.toBeNull()

  const remaining = await client.listSummaries(signal, page.next)

  expect(remaining).toEqual({
    items: [{ id: last.id, title: last.question }],
    next: null,
  })
})

it('returns one page of question titles for the current account', async () => {
  const client = openQuestions()
  const saved = buildQuestion({ display_title: 'A shorter title' })
  const created_at = '2026-12-24T09:01:00Z'

  server.use(
    http.get(questions, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        params.get('select') !== 'id,created_at,question,display_title' ||
        params.get('user_id') !== `eq.${accountId}` ||
        params.get('limit') !== '100' ||
        params.get('order') !== 'created_at.desc,id.asc' ||
        request.headers.get('authorization') !== 'Bearer account-token'
      )
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json([{ ...saved, created_at }])
    }),
  )

  const page = await client.listSummaries(new AbortController().signal)

  expect(page).toEqual({
    items: [{ id: saved.id, title: saved.display_title }],
    next: null,
  })
})
