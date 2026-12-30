import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import page291 from '../public/qul-1405h/p291.json'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  bookResponse,
  endpoint,
  openBook,
  openBookForTwoLearners,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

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
