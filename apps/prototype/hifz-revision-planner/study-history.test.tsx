import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import page291 from '../public/qul-1405h/p291.json'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { studyPath } from '../src/features/study/study-question-client'
import { completion, entry } from './enrolment'
import {
  account,
  backend,
  createDraftStore,
  questions,
  bookResponse,
  endpoint,
  openBook,
  openBookForTwoLearners,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

function buildRecurringPage() {
  return buildBookPage({
    page: 291,
    edition: 'qul-1405h',
    first_aayah: [17, 87],
    last_aayah: [17, 96],
    start_date: '2026-11-10',
    completions: [
      {
        scheduled_date: '2026-12-17',
        completed_date: '2026-12-17',
        mistakes: 1,
        marks: [{ ref: '17:90:6', kind: 'Peek' }],
      },
      {
        scheduled_date: '2026-12-19',
        completed_date: '2026-12-19',
        mistakes: 1,
        marks: [{ ref: '17:90:5', kind: 'Mistake' }],
      },
      {
        scheduled_date: '2026-12-24',
        completed_date: '2026-12-24',
        mistakes: 1,
        marks: [{ ref: '17:90:6', kind: 'Mistake' }],
      },
    ],
  })
}

function openRecurringBook() {
  const page = buildRecurringPage()
  setToday('2026-12-24')
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p291.json'), () => HttpResponse.json(page291)),
  )

  return openBook()
}

async function openWordHistory({ user } = openRecurringBook()) {
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByRole('button', { name: 'History' }))
  const history = within(
    screen.getByRole('dialog', { name: 'Mistake history' }),
  )
  await user.click(history.getByRole('button', { name: 'By aayah' }))
  await user.click(history.getByText('Marked in 3 readings'))

  return history
}

it('shows only the two dates for the recurring word and suggests comparing the next aayah', async () => {
  const history = await openWordHistory()

  expect(history.getByText('17:90:6 · 2 readings')).toBeVisible()
  expect(history.getByText('17 Dec, 24 Dec')).toBeVisible()
  expect(history.queryByText(/17:90:5 · \d+ reading/)).toBeNull()
  expect(await history.findByText('Compare with 17:91:8?')).toBeVisible()
  expect(history.getByText('فَتُفَجِّرَ')).toBeVisible()
})

function openBookWithMatch() {
  const question = 'ما الكلمة رقم 6 في الآية 90؟'
  const saved = { id: crypto.randomUUID(), word: '17:90:6', question }
  const book = openRecurringBook()
  server.use(
    http.get(questions, ({ request }) => {
      const owner = new URL(request.url).searchParams.get('user_id')

      if (
        owner !== `eq.${account}` ||
        request.headers.get('authorization') !== 'Bearer learner-token'
      )
        return HttpResponse.error()

      return HttpResponse.json([
        { ...saved, id: crypto.randomUUID(), word: '17:90:5' },
        { ...saved, id: crypto.randomUUID(), question: 'What is the root?' },
        saved,
      ])
    }),
  )

  return { book, saved }
}

it('links the recurring word to its saved question, skipping another word and a different prompt', async () => {
  const { book, saved } = openBookWithMatch()

  const history = await openWordHistory(book)

  expect(
    await history.findByRole('link', { name: /Try saved question.*17:90:6/ }),
  ).toHaveAttribute('href', `${studyPath}?question=${saved.id}`)
})

it('offers the saved comparison for the exact pair after retrying a failed history lookup', async () => {
  const book = openRecurringBook()
  const left = { start: '17:90:6', end: '17:90:6', page: 291, text: 'تَفۡجُرَ' }
  const right = { start: '17:91:8', end: '17:91:8', page: 291, text: 'فَتُفَجِّرَ' }
  const saved = {
    id: crypto.randomUUID(),
    word: null,
    question: 'ما الفعل في كلّ موضع في رواية حفص؟',
    matches: [{ left, right }],
  }

  server.use(
    http.get(questions, () => HttpResponse.error(), { once: true }),
    http.get(questions, ({ request }) => {
      const fields = new URL(request.url).searchParams.get('select')

      if (!fields?.includes('matches:capture_details->comparison->matches'))
        return HttpResponse.error()

      return HttpResponse.json([
        { ...saved, id: crypto.randomUUID(), matches: [{ left, right: null }] },
        saved,
      ])
    }),
  )

  const history = await openWordHistory(book)
  await book.user.click(
    await history.findByRole('button', { name: 'Retry check' }),
  )

  expect(
    await history.findByRole('link', { name: /Try saved question.*17:90:6/ }),
  ).toHaveAttribute('href', `${studyPath}?question=${saved.id}`)
})

it('offers the saved question and labels the duplicate action Save another copy on Today', async () => {
  const {
    book: { user },
    saved,
  } = openBookWithMatch()
  await user.click(await screen.findByText('Study drafts'))
  await user.click(
    screen.getByRole('button', { name: /Page 291 · 24 Dec 2026.*1 draft/ }),
  )

  await user.click(screen.getByRole('checkbox', { name: /17:90:6/ }))

  expect(
    await screen.findByRole('link', { name: /Try saved question.*17:90:6/ }),
  ).toHaveAttribute('href', `${studyPath}?question=${saved.id}`)
  expect(
    screen.getByRole('button', { name: 'Save another copy' }),
  ).toBeEnabled()
  expect(screen.queryByRole('button', { name: 'Save to Study' })).toBeNull()
})

it('holds the selection through a failed Study lookup and offers the matching question after retry', async () => {
  const {
    book: { user },
    saved,
  } = openBookWithMatch()
  server.use(http.get(questions, () => HttpResponse.error(), { once: true }))
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByRole('button', { name: /Study questions/ }))
  const word = screen.getByRole('checkbox', { name: /17:90:6/ })

  await user.click(word)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t check saved questions',
  )
  expect(screen.getByRole('button', { name: 'Save to Study' })).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'Retry check' }))

  expect(
    await screen.findByRole('link', { name: /Try saved question/ }),
  ).toHaveAttribute('href', `${studyPath}?question=${saved.id}`)
  expect(word).toBeChecked()
  expect(
    screen.getByRole('button', { name: 'Save another copy' }),
  ).toBeEnabled()
})

it('groups outstanding drafts by reading and returns focus to Study drafts when the reviewed group disappears', async () => {
  const today = '2026-12-24'
  const earlier = '2026-12-21'
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: earlier,
        completed_date: earlier,
        mistakes: 1,
        marks: [{ ref: '2:2:1', kind: 'Peek' }],
      },
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 2,
        marks: [
          { ref: '2:2:2', kind: 'Mistake' },
          { ref: '2:3:1', kind: 'Peek' },
        ],
      },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()

  await user.click(await screen.findByText('Study drafts'))

  expect(screen.getByText('3 questions')).toBeVisible()
  const recent = screen.getByRole('button', {
    name: /Page 2 · 24 Dec 2026.*2 drafts/,
  })
  expect(recent).toBeVisible()

  const older = screen.getByRole('button', {
    name: /Page 2 · 21 Dec 2026.*1 draft/,
  })
  await user.click(older)
  await user.click(screen.getByRole('checkbox', { name: /2:2:1/ }))
  await user.click(screen.getByRole('button', { name: 'Dismiss selected' }))
  await screen.findByText('All drafts dismissed.')
  await user.click(screen.getByRole('button', { name: 'Review later' }))

  expect(screen.getByText('2 questions')).toBeVisible()
  expect(older).not.toBeInTheDocument()
  expect(recent).toBeVisible()
  expect(screen.getByText('Study drafts').closest('summary')).toHaveFocus()
})

it('removes the last draft row and returns focus to Today after dismissal', async () => {
  const today = '2026-12-21'
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 1,
        marks: [{ ref: '2:2:1', kind: 'Peek' }],
      },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()
  await user.click(await screen.findByText('Study drafts'))
  await user.click(
    screen.getByRole('button', { name: /Page 2 · 21 Dec 2026.*1 draft/ }),
  )
  await user.click(screen.getByRole('checkbox', { name: /2:2:1/ }))
  await user.click(screen.getByRole('button', { name: 'Dismiss selected' }))
  await screen.findByText('All drafts dismissed.')

  await user.click(screen.getByRole('button', { name: 'Review later' }))

  expect(screen.queryByText('Study drafts')).toBeNull()
  expect(
    screen.getByRole('heading', { name: 'Today' }).closest('summary'),
  ).toHaveFocus()
})

it('keeps the accepted question linked after removing its mark and counts only the remaining draft', async () => {
  const today = '2026-12-21'
  const reading = { scheduled_date: today, completed_date: today, mistakes: 2 }
  const page = buildBookPage({
    completions: [
      {
        ...reading,
        marks: [
          { ref: '2:2:1', kind: 'Mistake' },
          { ref: '2:2:4', kind: 'Peek' },
        ],
      },
    ],
  })

  const id = crypto.randomUUID()
  const records = createDraftStore()
  records.set(id, {
    ...entry.parse(page),
    id,
    user_id: account,
    ref: '2:2:1',
    scheduled_date: today,
    question_id: id,
    edits: null,
  })

  setToday(today)
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.patch(
      `${backend}/rest/v1/prototype_hifz_completions`,
      async ({ request }) => {
        const changes = completion.partial().parse(await request.json())

        return HttpResponse.json([{ ...reading, ...changes }])
      },
    ),
  )

  const { user } = openBook(undefined, undefined, records)
  await user.click(await screen.findByText('Reading results'))
  expect(screen.getByText('1 question')).toBeVisible()

  await user.click(screen.getByText('Edit reading'))
  await user.click(screen.getByText('Edit mark 2:2:1'))
  await user.click(screen.getByRole('button', { name: 'Remove 2:2:1' }))
  await user.click(screen.getByText('Save changes'))
  await user.click(
    await screen.findByRole('button', {
      name: /Study questions.*1 saved · 1 draft/,
    }),
  )

  expect(
    screen.getByRole('link', { name: /Open in Study.*2:2:1/ }),
  ).toHaveAttribute('href', `${studyPath}?question=${id}`)
  expect(screen.getByRole('checkbox', { name: /2:2:4/ })).toBeVisible()
})

it('shows each reading’s Study questions in word order for the full assignment after shortening salah', async () => {
  const today = '2026-12-24'
  const earlier = '2026-12-17'
  const page = buildBookPage({
    page: 291,
    edition: 'qul-1405h',
    first_aayah: [17, 87],
    last_aayah: [17, 96],
    start_date: '2026-11-10',
    completions: [
      {
        scheduled_date: earlier,
        completed_date: earlier,
        mistakes: 1,
        marks: [{ ref: '17:90:6', kind: 'Peek' }],
      },
      {
        scheduled_date: today,
        completed_date: today,
        recited_at: `${today}T07:15:00Z`,
        recited_timezone: 'UTC',
        mistakes: 3,
        marks: [
          { ref: '17:95:5', kind: 'Mistake' },
          { ref: '17:90:6', kind: 'Mistake' },
          { ref: '17:92:8', kind: 'Peek' },
        ],
      },
    ],
  })

  setToday(today)
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p291.json'), () => HttpResponse.json(page291)),
  )

  const { user } = openBook()
  await user.click(await screen.findByText('Details'))
  await user.click(await screen.findByText('Change passage'))
  const first = screen.getByLabelText('First aayah')
  await user.clear(first)
  await user.type(first, '17:95')

  expect(
    screen.getByRole('button', { name: /Recited in salah for 17:95–96/ }),
  ).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: /Study questions.*3 drafts/ }),
  )

  const review = within(screen.getByRole('dialog', { name: 'Study questions' }))
  expect(review.getByText('Page 291 · 24 Dec 2026 · 07:15')).toBeVisible()
  expect(review.getByText('Al-Isra · 17:87–96')).toBeVisible()
  expect(
    review.getAllByText(/ · (Mistake|Peek)$/).map((item) => item.textContent),
  ).toEqual(['17:90:6 · Mistake', '17:92:8 · Peek', '17:95:5 · Mistake'])

  await user.keyboard('{Escape}')
  await user.click(screen.getByText('Earlier readings'))
  await user.click(
    await screen.findByRole('button', { name: /Study questions.*1 draft/ }),
  )

  const previous = within(
    screen.getByRole('dialog', { name: 'Study questions' }),
  )

  expect(previous.getByText('Page 291 · 17 Dec 2026')).toBeVisible()
  expect(previous.getByText('17:90:6 · Peek')).toBeVisible()
  expect(previous.queryByText('17:92:8 · Peek')).toBeNull()
})

it('labels the catch-up Study question with its due date when two readings share a completion date', async () => {
  const today = '2026-12-22'
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: today,
        mistakes: 1,
        marks: [{ ref: '2:2:1', kind: 'Peek' }],
      },
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 1,
        marks: [{ ref: '2:2:1', kind: 'Mistake' }],
      },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByText(/Due 21 Dec/, { selector: 'summary span' }))

  await user.click(
    screen.getByRole('button', { name: /Study questions.*Due 21 Dec/ }),
  )

  const review = within(screen.getByRole('dialog', { name: 'Study questions' }))
  expect(review.getByText('Page 2 · 22 Dec 2026 · Due 21 Dec')).toBeVisible()
  expect(review.getByText('2:2:1 · Peek')).toBeVisible()
})

it('closes Study questions and shows only the new learner’s mark on the same reading date', async () => {
  const today = '2026-12-21'
  const reading = { scheduled_date: today, completed_date: today, mistakes: 1 }
  const first = buildBookPage({
    completions: [{ ...reading, marks: [{ ref: '2:2:1', kind: 'Peek' }] }],
  })

  const second = buildBookPage({
    completions: [{ ...reading, marks: [{ ref: '2:3:1', kind: 'Mistake' }] }],
  })

  setToday(today)
  const { user, switchLearner } = openBookForTwoLearners(first, second)
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByRole('button', { name: /Study questions/ }))

  expect(screen.getByText('2:2:1 · Peek')).toBeVisible()

  switchLearner()

  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByRole('button', { name: /Study questions/ }))

  const review = within(screen.getByRole('dialog', { name: 'Study questions' }))
  expect(review.getByText('2:3:1 · Mistake')).toBeVisible()
  expect(review.queryByText('2:2:1 · Peek')).toBeNull()
})
