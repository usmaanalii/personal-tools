import { screen, within } from '@testing-library/react'
import pageTwo from '../public/qul/p2.json'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { z } from 'zod'
import {
  questionSchema,
  studyPath,
  type StudyQuestion,
} from '../src/features/study/study-question-client'
import { server } from '../src/test-server'
import {
  createDraftStore,
  backend,
  account,
  draftEndpoint,
  draftRequest,
  bookResponse,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

const today = '2026-12-21'

it('leaves focus on Close when the learner moves there during dismissal', async () => {
  setToday(today)
  const { user } = openReading()
  const started = Promise.withResolvers<void>()
  const hold = Promise.withResolvers<void>()
  server.use(
    http.post(draftEndpoint, async ({ request }) => {
      const row = draftRequest.parse(await request.json())
      started.resolve()
      await hold.promise

      return HttpResponse.json([
        { ...row, id: crypto.randomUUID(), question_id: null },
      ])
    }),
  )

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('checkbox', { name: /2:2:6/ }))
  await user.click(screen.getByRole('button', { name: 'Dismiss selected' }))
  await started.promise
  const close = screen.getByRole('button', { name: 'Close study questions' })
  close.focus()

  hold.resolve()

  await within(screen.getByRole('dialog')).findByText('2 drafts')
  expect(close).toHaveFocus()
})

it('shows a newer prompt kept on another device for review before accepting it', async () => {
  setToday(today)
  const records = createDraftStore()
  const { user } = openReading(records)
  const { attempts } = serveStudy(records)
  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('checkbox', { name: /2:2:6/ }))
  const { completions, ...entry } = buildBookPage()
  const row = {
    ...entry,
    ref: '2:2:6',
    user_id: account,
    scheduled_date: today,
  } as const
  const edits = {
    question: 'New prompt',
    answer: 'Answer',
    personal_note: 'Note',
  }
  records.set(JSON.stringify(row), {
    ...row,
    id: crypto.randomUUID(),
    edits,
    question_id: null,
  })

  await user.click(screen.getByRole('button', { name: 'Save to Study' }))

  expect(await screen.findByText(edits.question)).toBeVisible()
  expect(screen.getByRole('alert')).toHaveTextContent(/changed/i)
  expect(attempts).toHaveLength(0)
})

it('honours a dismissal from another device instead of accepting the old prompt', async () => {
  setToday(today)
  const records = createDraftStore()
  const { user } = openReading(records)
  const { attempts } = serveStudy(records)
  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('checkbox', { name: /2:2:6/ }))
  const { completions, ...entry } = buildBookPage()
  const row = {
    ...entry,
    ref: '2:2:6',
    user_id: account,
    scheduled_date: today,
  } as const
  records.set(JSON.stringify(row), {
    ...row,
    id: crypto.randomUUID(),
    edits: null,
    question_id: null,
  })

  await user.click(screen.getByRole('button', { name: 'Save to Study' }))

  expect(
    await within(screen.getByRole('dialog')).findByText('2 drafts'),
  ).toBeVisible()
  expect(screen.queryByRole('checkbox', { name: /2:2:6/ })).toBeNull()
  expect(attempts).toHaveLength(0)
})

it('shows only the remaining word after two dismissals on separate result pages', async () => {
  setToday(today)
  const { user } = openReading()
  const { completions, ...entry } = buildBookPage()
  const rows = ['2:2:6', '2:3:2'].map((ref) => ({
    ...entry,
    scheduled_date: today,
    user_id: account,
    ref,
    id: crypto.randomUUID(),
    edits: null,
    question_id: null,
  }))

  server.use(
    http.get(draftEndpoint, ({ request }) => {
      const offset = Number(new URL(request.url).searchParams.get('offset'))

      return HttpResponse.json([rows[offset]], {
        headers: { 'Content-Range': `${offset}-${offset}/2` },
      })
    }),
  )

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )

  expect(screen.queryByRole('checkbox', { name: /2:3:2/ })).toBeNull()
  expect(screen.queryByRole('checkbox', { name: /2:2:6/ })).toBeNull()
  expect(screen.getByRole('checkbox', { name: /2:4:1/ })).toBeVisible()
})

it('keeps the saved reading visible and focuses Study questions after retry', async () => {
  setToday(today)
  const { user } = openReading()
  server.use(
    http.get(draftEndpoint, () => HttpResponse.error(), { once: true }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t load Study questions',
  )
  expect(screen.getByText('Edit reading')).toBeVisible()
  await user.click(
    screen.getByRole('button', { name: 'Retry Study questions' }),
  )

  expect(
    await screen.findByRole('button', { name: /Study questions.*3 drafts/ }),
  ).toHaveFocus()
})

it('closes review and cancels the pending private write when the learner changes', async () => {
  setToday(today)
  const { user, switchAccount } = openReading()
  const started = Promise.withResolvers<AbortSignal>()
  const hold = Promise.withResolvers<Response>()
  server.use(
    http.post(draftEndpoint, ({ request }) => {
      started.resolve(request.signal)

      return hold.promise
    }),
  )

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('checkbox', { name: /2:2:6/ }))
  await user.click(screen.getByRole('button', { name: 'Save to Study' }))
  const signal = await started.promise

  switchAccount('22600000-0000-4000-8000-000000000002', 'other-token')
  hold.resolve(HttpResponse.error())

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(signal.aborted).toBe(true)
  expect(
    await screen.findByRole('button', { name: /Study questions.*3 drafts/ }),
  ).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

const questions = `${backend}/rest/v1/prototype_quran_questions_recall__questions`

function serveStudy(
  records: ReturnType<typeof createDraftStore>,
  failure?: StudyQuestion['word'] | 'lost',
) {
  const saved = new Map<string, StudyQuestion>()
  const attempts: StudyQuestion[] = []

  server.use(
    http.post(questions, async ({ request }) => {
      const item = questionSchema
        .extend({ user_id: z.literal(account) })
        .parse(await request.json())
      const source = [...records].find(([, row]) => row.id === item.id)

      if (
        !source ||
        request.headers.get('authorization') !== 'Bearer learner-token'
      )
        return HttpResponse.error()

      const [key, row] = source
      attempts.push(item)

      if (
        item.word === failure &&
        attempts.filter((attempt) => attempt.id === item.id).length === 1
      )
        return HttpResponse.error()

      if (saved.has(item.id)) return new HttpResponse(null, { status: 201 })

      records.set(key, { ...row, edits: null, question_id: item.id })
      saved.set(item.id, item)

      if (failure === 'lost') return HttpResponse.error()

      return new HttpResponse(null, { status: 201 })
    }),
    http.get(questions, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')

      return HttpResponse.json(
        [...saved.values()].filter((item) => id === `eq.${item.id}`),
      )
    }),
  )

  return { saved, attempts }
}

it('saves the selected word in its reading edition and offers its Study link beside two pending drafts after reload', async () => {
  setToday(today)
  const records = createDraftStore()
  const { user, unmount } = openReading(records)
  const { saved } = serveStudy(records)

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('checkbox', { name: /2:2:6/ }))
  await user.click(screen.getByRole('button', { name: 'Save to Study' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    '1 saved · 2 drafts',
  )
  expect([...saved.values()]).toEqual([
    expect.objectContaining({
      word: '2:2:6',
      edition: 'qul-1421h',
      page: 2,
      surah: 2,
      aayah: 2,
      question: 'ما الكلمة رقم 6 في الآية 2؟',
      answer: 'هُدٗى',
    }),
  ])

  unmount()
  openReading(records)
  await user.click(
    await screen.findByRole('button', {
      name: /Study questions.*1 saved · 2 drafts/,
    }),
  )

  expect(
    screen.getByRole('link', { name: /Open in Study.*2:2:6/ }),
  ).toHaveAttribute('href', `${studyPath}?question=${[...saved.keys()][0]}`)
  expect(screen.queryByRole('checkbox', { name: /2:2:6/ })).toBeNull()
  expect(screen.getAllByRole('checkbox')).toHaveLength(2)
})

it('retries only the failed word with the same ID and kept note after a partial Study save', async () => {
  setToday(today)
  setupPreviewFonts()
  const records = createDraftStore()
  const { user } = openReading(records)
  const { attempts } = serveStudy(records, '2:2:6')

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  await user.type(await screen.findByLabelText('Personal note'), 'Private hint')
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await user.click(await screen.findByRole('checkbox', { name: /2:2:6/ }))
  await user.click(screen.getByRole('checkbox', { name: /2:3:2/ }))

  await user.click(screen.getByRole('button', { name: 'Save to Study' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('2:2:6')
  expect(screen.getByRole('status')).toHaveTextContent('1 saved · 2 drafts')
  expect(screen.getByRole('checkbox', { name: /2:2:6/ })).toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Retry failed' }))

  expect(
    await screen.findByText('2 saved · 1 draft', {
      selector: '[role="status"]',
    }),
  ).toBeVisible()
  expect(attempts.filter((item) => item.word === '2:3:2')).toHaveLength(1)
  const retried = attempts.filter((item) => item.word === '2:2:6')

  expect(retried).toHaveLength(2)
  expect(retried[0]?.personal_note).toBe('Private hint')
  expect(retried[1]).toEqual(retried[0])
})

it('shows the accepted link without a second write after losing the Study response', async () => {
  setToday(today)
  const records = createDraftStore()
  const { user } = openReading(records)
  const { attempts } = serveStudy(records, 'lost')

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('checkbox', { name: /2:2:6/ }))
  await user.click(screen.getByRole('button', { name: 'Save to Study' }))

  expect(
    await screen.findByRole('link', { name: /Open in Study.*2:2:6/ }),
  ).toBeVisible()
  expect(attempts).toHaveLength(1)
})

it('keeps the typed note in the editor when a private save fails and closes on retry', async () => {
  setToday(today)
  setupPreviewFonts()
  const { user } = openReading()
  server.use(
    http.post(draftEndpoint, () => HttpResponse.error(), { once: true }),
  )

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  const note = await screen.findByLabelText('Personal note')
  await user.type(note, 'Keep this')
  const keep = screen.getByRole('button', { name: 'Keep as draft' })

  await user.click(keep)

  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t keep/i)
  expect(note).toHaveValue('Keep this')

  await user.click(keep)

  expect(
    await screen.findByRole('button', { name: 'Edit 2:2:6' }),
  ).toHaveFocus()
})

function openReading(records = createDraftStore()) {
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 3,
        marks: [
          { ref: '2:2:6', kind: 'Mistake' },
          { ref: '2:3:2', kind: 'Peek' },
          { ref: '2:4:1', kind: 'Mistake' },
        ],
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))

  const book = openBook(undefined, undefined, records)
  server.use(
    http.get(getQulAssetUrl('p2.json', 'qul'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2', 'qul'), buildFontResponse),
  )

  return book
}

it('reopens the kept note after a fresh book load and leaves the dismissed word out', async () => {
  setToday(today)
  setupPreviewFonts()
  const records = createDraftStore()
  const { user, unmount } = openReading(records)

  await user.click(
    await screen.findByRole('button', { name: /Study questions/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))
  await user.type(await screen.findByLabelText('Personal note'), 'My cue')
  expect(records.size).toBe(0)
  await user.click(screen.getByRole('button', { name: 'Keep as draft' }))
  await user.click(await screen.findByRole('checkbox', { name: /2:3:2/ }))
  await user.click(screen.getByRole('button', { name: 'Dismiss selected' }))
  await within(screen.getByRole('dialog')).findByText('2 drafts')
  unmount()

  openReading(records)
  await user.click(
    await screen.findByRole('button', { name: /Study questions.*2 drafts/ }),
  )

  expect(screen.queryByRole('checkbox', { name: /2:3:2/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Edit 2:2:6' }))

  expect(await screen.findByLabelText('Personal note')).toHaveValue('My cue')
})
