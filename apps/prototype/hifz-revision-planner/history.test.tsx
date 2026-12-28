import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  account,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

it('shows three events across two same-day sessions and the superseded practice for the earlier reading', async () => {
  const today = '2026-12-22'
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: today,
        mistakes: 3,
        repetitions: 1,
        marks: [
          { ref: '2:2:1', kind: 'Peek', history: 'Red' },
          { ref: '2:2:2', kind: 'Tashkeel' },
          { ref: '2:2:4', kind: 'Mistake' },
          { ref: '2:3:1', kind: 'Peek' },
        ],
      },
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 1,
        marks: [{ ref: '2:2:3', kind: 'Mistake' }],
      },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()
  await user.click(await screen.findByText('This week'))

  await user.click(
    await screen.findByRole('button', { name: 'Mistake history' }),
  )

  const history = within(
    screen.getByRole('dialog', { name: /Mistake history/ }),
  )
  const aayah = within(history.getByRole('region', { name: '2:2' }))
  expect(aayah.getByText('3 events · 2 sessions')).toBeVisible()
  expect(history.getByRole('region', { name: '2:3' })).toHaveTextContent(
    '1 event · 1 session',
  )
  const earlier = within(
    aayah.getByRole('article', { name: 'Scheduled 2026-12-21' }),
  )
  expect(earlier.getByText('2 events · Score 3')).toBeVisible()
  expect(
    earlier.getByText('Session score 4 · 1 of 3 repetitions · Superseded'),
  ).toBeVisible()
  expect(earlier.getByText('2:2:1 · Peek · Tarteel history: Red')).toBeVisible()
  expect(await earlier.findByText('ذَٰلِكَ', { selector: 'mark' })).toBeVisible()
  expect(earlier.getByText('2:2:2 · Tashkeel')).toBeVisible()
  expect(earlier.getAllByRole('listitem')).toHaveLength(2)
  expect(
    aayah.getByRole('article', { name: 'Scheduled 2026-12-22' }),
  ).toHaveTextContent('2:2:3 · Mistake')
  expect(aayah.getByText('Tuesday 22 December 2026')).toBeVisible()
})

it('keeps count-only readings and completed repetitions under Unassigned', async () => {
  const today = '2026-12-22'
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: '2026-12-21',
        mistakes: 4,
        marks: [],
        repetitions: 3,
      },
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
  await user.click(await screen.findByText('This week'))

  await user.click(
    await screen.findByRole('button', { name: 'Mistake history' }),
  )

  const history = within(screen.getByRole('dialog'))
  const manual = history.getByRole('region', { name: 'Unassigned' })
  expect(manual).toHaveTextContent('Monday 21 December 2026')
  expect(manual).toHaveTextContent(
    'Manual count 4 · Score 4 · 3 of 3 repetitions',
  )
  expect(manual).not.toHaveTextContent('Superseded')
  expect(history.getByRole('region', { name: '2:2' })).toHaveTextContent(
    '1 event · 1 session',
  )
})

it('closes private details and shows empty history after switching learners on the same passage', async () => {
  const today = '2026-12-21'
  const other = '22600000-0000-4000-8000-000000000002'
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
  server.use(
    http.get(endpoint, ({ request }) => {
      const id = new URL(request.url).searchParams.get('user_id')
      const token = request.headers.get('authorization')

      if (id === `eq.${account}` && token === 'Bearer learner-token')
        return bookResponse([page])
      if (id === `eq.${other}` && token === 'Bearer other-token')
        return bookResponse([buildBookPage()])

      return new HttpResponse(null, { status: 403 })
    }),
  )

  const { user, switchAccount } = openBook()
  await user.click(await screen.findByText('This week'))
  const history = () => screen.findByRole('button', { name: 'Mistake history' })
  await user.click(await history())
  expect(screen.getByText('2:2:1 · Peek')).toBeVisible()

  switchAccount(other, 'other-token')

  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(await history())

  expect(
    screen.getByText('No confirmed readings for this passage yet.'),
  ).toBeVisible()
  expect(screen.queryByText('2:2:1 · Peek')).toBeNull()
})
