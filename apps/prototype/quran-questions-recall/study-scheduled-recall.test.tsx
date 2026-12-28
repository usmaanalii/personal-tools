import { act, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { readStudyReviews, saveStudyReview } from './study-review-schedule'
import {
  accountId,
  questions,
} from './test-utils/quran-questions-recall-testing'
import { buildQuestion, openRecall } from './test-utils/study-recall-testing'

beforeEach(() => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
})

it('keeps manual recall available when review dates cannot load', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  saveStudyReview(accountId, item.id, 'practice', 'again', new Date())
  const getItem = Storage.prototype.getItem
  const blocked = vi
    .spyOn(Storage.prototype, 'getItem')
    .mockImplementation(function (this: Storage, key) {
      if (this === localStorage)
        throw new DOMException('Storage unavailable', 'SecurityError')

      return getItem.call(this, key)
    })

  onTestFinished(() => blocked.mockRestore())

  const { user } = openRecall()

  expect(
    await screen.findByText(/Could not save or load review dates/),
  ).toBeVisible()
  expect(
    screen.queryByText('No questions are scheduled yet.'),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Start recall' }))

  expect(screen.getByRole('button', { name: 'Reveal answer' })).toBeEnabled()
})

it.each([
  { prior: 1, due: '9 January 2026' },
  { prior: 2, due: '16 January 2026' },
  { prior: 3, due: '30 January 2026' },
  { prior: 4, due: '1 March 2026' },
  { prior: 5, due: '31 March 2026' },
])(
  'schedules the next review for $due after another correct answer',
  async ({ prior, due }) => {
    const item = buildQuestion()
    server.use(http.get(questions, () => HttpResponse.json([item])))
    vi.useFakeTimers({ toFake: ['Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })

    const dates = [
      '2026-01-05',
      '2026-01-06',
      '2026-01-09',
      '2026-01-16',
      '2026-01-30',
      '2026-03-01',
    ]
    const today = dates[prior]

    if (!today) throw new Error('Missing review date')

    vi.setSystemTime(new Date(`${today}T12:00:00`))

    for (const date of dates.slice(0, prior)) {
      saveStudyReview(
        accountId,
        item.id,
        date,
        'recalled',
        new Date(`${date}T12:00:00`),
      )
    }

    const { user } = openRecall()

    await user.click(
      await screen.findByRole('button', { name: 'Review due questions' }),
    )
    await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
    await user.click(screen.getByRole('button', { name: 'Recalled' }))

    expect(
      screen.getByText(`Question 1 is due ${due} after Recalled.`),
    ).toBeVisible()
  },
)

it('shows a one-day interval for Try again and the next successful recall', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  vi.setSystemTime(new Date(2026, 0, 9, 12))
  saveStudyReview(accountId, item.id, 'first', 'recalled', new Date(2026, 0, 5))
  saveStudyReview(
    accountId,
    item.id,
    'second',
    'recalled',
    new Date(2026, 0, 6),
  )
  const { user } = openRecall()

  await user.click(
    await screen.findByRole('button', { name: 'Review due questions' }),
  )
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(
    screen.getByText('Question 1 is due 10 January 2026 after Try again.'),
  ).toBeVisible()

  vi.setSystemTime(new Date(2026, 0, 10, 12))
  await user.click(screen.getByRole('button', { name: 'Practise again' }))
  await user.click(screen.getByRole('button', { name: 'Start recall' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Recalled' }))

  expect(
    screen.getByText('Question 1 is due 11 January 2026 after Recalled.'),
  ).toBeVisible()
})

it('offers a previously rated question for scheduled review on its due date', async () => {
  const item = buildQuestion({ answer: 'Explanation scheduled for tomorrow.' })
  server.use(http.get(questions, () => HttpResponse.json([item])))
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  vi.setSystemTime(new Date(2026, 0, 5, 12))
  const original = openRecall()

  await original.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await original.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  await original.user.click(screen.getByRole('button', { name: 'Recalled' }))

  expect(
    screen.getByText('Question 1 is due 6 January 2026 after Recalled.'),
  ).toBeVisible()

  await original.user.click(
    screen.getByRole('button', { name: 'Practise again' }),
  )

  expect(screen.getByRole('button', { name: 'Start recall' })).toBeEnabled()
  expect(
    screen.getByRole('button', { name: 'Review due questions' }),
  ).toBeDisabled()
  expect(screen.getByText('Next review is 6 January 2026.')).toBeVisible()

  original.unmount()
  vi.setSystemTime(new Date(2026, 0, 6))
  const { user } = openRecall()

  await user.click(
    await screen.findByRole('button', { name: 'Review due questions' }),
  )
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText(item.answer ?? '')).toBeVisible()
})

it('starts with the oldest due question even when manual recall is random', async () => {
  const older = buildQuestion({ answer: 'Oldest due explanation.' })
  const middle = buildQuestion({ answer: 'Second oldest due explanation.' })
  const newer = buildQuestion({ answer: 'More recently due explanation.' })
  const later = buildQuestion({ answer: 'Explanation due tomorrow.' })
  const unrated = buildQuestion()
  server.use(
    http.get(questions, () =>
      HttpResponse.json([newer, older, middle, later, unrated]),
    ),
  )
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  vi.setSystemTime(new Date(2026, 0, 6, 12))
  saveStudyReview(
    accountId,
    older.id,
    'older',
    'recalled',
    new Date(2026, 0, 2),
  )
  saveStudyReview(
    accountId,
    middle.id,
    'middle',
    'recalled',
    new Date(2026, 0, 3),
  )
  saveStudyReview(
    accountId,
    newer.id,
    'newer',
    'recalled',
    new Date(2026, 0, 4),
  )
  saveStudyReview(accountId, later.id, 'later', 'recalled', new Date())
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.999)
  onTestFinished(() => random.mockRestore())
  const { user } = openRecall()

  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Choose questions' }),
    'random',
  )
  await user.click(screen.getByRole('button', { name: 'Review due questions' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByRole('heading', { name: 'Question 1 of 3' })).toBeVisible()
  expect(screen.getByText(older.answer ?? '')).toBeVisible()
})

async function resumeUnfinishedReview() {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  vi.setSystemTime(new Date(2026, 0, 5, 12))
  const original = openRecall()
  await original.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  const setItem = Storage.prototype.setItem
  const blocked = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(function (this: Storage, key, value) {
      if (this === sessionStorage)
        throw new DOMException('Storage unavailable', 'SecurityError')

      setItem.call(this, key, value)
    })

  onTestFinished(() => blocked.mockRestore())

  await original.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  await original.user.click(screen.getByRole('button', { name: 'Recalled' }))
  blocked.mockRestore()
  original.unmount()
  vi.setSystemTime(new Date(2026, 0, 6, 12))
  const { user } = openRecall()
  await user.click(await screen.findByRole('button', { name: 'Reveal answer' }))

  return user
}

it('keeps the original rating and due date after resubmitting a review', async () => {
  const user = await resumeUnfinishedReview()

  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(screen.getByText('Recalled: 1')).toBeVisible()
  expect(
    screen.getByText('Question 1 is due 6 January 2026 after Recalled.'),
  ).toBeVisible()
})

it('counts the saved recall and excludes it from difficult practice when another review cannot load', async () => {
  const user = await resumeUnfinishedReview()
  const other = buildQuestion()
  saveStudyReview(accountId, other.id, 'practice', 'again', new Date())
  const getItem = Storage.prototype.getItem
  const blocked = vi
    .spyOn(Storage.prototype, 'getItem')
    .mockImplementation(function (this: Storage, key) {
      if (this === localStorage && key.includes(other.id))
        throw new DOMException('Storage unavailable', 'SecurityError')

      return getItem.call(this, key)
    })

  onTestFinished(() => blocked.mockRestore())

  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not save or load review dates',
  )
  expect(screen.getByText('Recalled: 1')).toBeVisible()
  expect(screen.getByText('Try again: 0')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Practise again' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Choose questions' }),
    'difficult',
  )

  expect(screen.getByRole('status')).toHaveTextContent(
    '0 answered questions available.',
  )
})

it('enables scheduled recall at local midnight without reloading the page', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  vi.setSystemTime(new Date(2026, 0, 5, 23, 59, 30))
  saveStudyReview(
    accountId,
    item.id,
    'yesterday',
    'recalled',
    new Date(2026, 0, 5),
  )
  openRecall()

  const dueButton = await vi.waitFor(() =>
    screen.getByRole('button', { name: 'Review due questions' }),
  )
  expect(dueButton).toBeDisabled()

  await act(() => vi.advanceTimersByTimeAsync(31_000))

  expect(dueButton).toBeEnabled()
})

it.each([
  {
    change: 'spring forward',
    timezone: 'America/New_York',
    start: '2026-03-08T05:00:00.000Z',
    nextMidnight: '2026-03-09T04:00:00.000Z',
  },
  {
    change: 'fall back',
    timezone: 'America/New_York',
    start: '2026-11-01T04:00:00.000Z',
    nextMidnight: '2026-11-02T05:00:00.000Z',
  },
  {
    change: 'a spring transition that skips midnight',
    timezone: 'America/Santiago',
    start: '2026-09-06T04:00:00.000Z',
    nextMidnight: '2026-09-07T03:00:00.000Z',
  },
])(
  'enables scheduled recall at midnight after $change',
  async ({ timezone, start, nextMidnight }) => {
    const item = buildQuestion()
    server.use(http.get(questions, () => HttpResponse.json([item])))
    const previousZone = process.env['TZ']
    process.env['TZ'] = timezone
    onTestFinished(() => {
      if (previousZone === undefined) delete process.env['TZ']
      else process.env['TZ'] = previousZone
    })

    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    vi.setSystemTime(new Date(start))
    saveStudyReview(
      accountId,
      item.id,
      'transition-day',
      'recalled',
      new Date(),
    )
    openRecall()

    const dueButton = await vi.waitFor(() =>
      screen.getByRole('button', { name: 'Review due questions' }),
    )
    const timeToMidnight = Date.parse(nextMidnight) - Date.now()

    await act(() => vi.advanceTimersByTimeAsync(timeToMidnight - 1))
    expect(dueButton).toBeDisabled()

    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(dueButton).toBeEnabled()
  },
)

it('keeps the previous rating and review date when a missing question is skipped', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  vi.setSystemTime(new Date(2026, 0, 8))
  saveStudyReview(
    accountId,
    item.id,
    'previous',
    'recalled',
    new Date(2026, 0, 5),
  )

  const previous = readStudyReviews(accountId)
  const original = openRecall()

  await original.user.click(
    await screen.findByRole('button', { name: 'Review due questions' }),
  )
  original.unmount()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Skip question' }))

  expect(screen.getByText('Skipped: 1')).toBeVisible()
  expect(readStudyReviews(accountId)).toEqual(previous)
})
