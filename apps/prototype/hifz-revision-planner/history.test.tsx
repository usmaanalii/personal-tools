import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import pageThree from '../public/qul/p3.json'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  account,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

it('compares the recited aayaat across pages using the first review after salah', async () => {
  const today = '2026-12-23'
  const page = buildBookPage({
    page: 3,
    first_aayah: [2, 4],
    last_aayah: [2, 15],
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 0,
        recorded_at: '2026-12-23T10:00:00Z',
      },
      {
        scheduled_date: '2026-12-22',
        completed_date: '2026-12-22',
        mistakes: 2,
        recorded_at: '2026-12-22T13:00:00Z',
        marks: [
          { ref: '2:6:1', kind: 'Mistake' },
          { ref: '2:8:1', kind: 'Peek' },
        ],
      },
      {
        scheduled_date: '2026-12-21',
        completed_date: '2026-12-22',
        mistakes: 3,
        recorded_at: '2026-12-22T08:00:00Z',
        marks: [
          { ref: '2:5:1', kind: 'Mistake', history: 'Red' },
          { ref: '2:5:2', kind: 'Peek' },
          { ref: '2:7:1', kind: 'Mistake' },
          { ref: '2:9:1', kind: 'Mistake' },
        ],
        salah: [
          {
            from_aayah: [2, 5],
            to_aayah: [2, 7],
            recited_date: '2026-12-22',
            recorded_at: '2026-12-22T11:00:00Z',
          },
        ],
      },
    ],
  })

  setToday(today)
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p3.json', 'qul'), () =>
      HttpResponse.json(pageThree),
    ),
  )

  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(
    await screen.findByRole('button', { name: 'Mistake history' }),
  )
  const history = within(screen.getByRole('dialog'))

  await user.click(history.getByText('Practice history'))

  expect(history.getByText('22 Dec · In salah')).toBeVisible()
  expect(
    history.getByText('22 Dec · 2 mistakes → 22 Dec · 1 mistake'),
  ).toBeVisible()
  expect(history.getByText('Fewer mistakes on 1 of 1 follow-up')).toBeVisible()
})

it('shows three events across two same-day sessions and groups highlights by aayah', async () => {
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
        marks: [
          { ref: '2:2:1', kind: 'Mistake' },
          { ref: '2:2:3', kind: 'Mistake', grouping: 'Join previous' },
        ],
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
  expect(
    await aayah.findByRole('button', { name: /Full aayah 2 .*Mistake/ }),
  ).not.toHaveAccessibleName(/Peek/)
  await user.click(aayah.getByText('Marked in 2 readings'))
  expect(history.getByRole('region', { name: '2:3' })).toHaveTextContent(
    'Marked in 1 reading',
  )
  const earlier = within(
    aayah.getByRole('article', { name: 'Scheduled 2026-12-21' }),
  )
  expect(earlier.getByText(/2 mistakes · Scheduled/)).toBeVisible()
  expect(history.queryByText(/score/i)).toBeNull()
  expect(earlier.getByText('2:2:1 · Peek · Tarteel history: Red')).toBeVisible()
  expect(await aayah.findByText('ذَٰلِكَ', { selector: 'mark' })).toBeVisible()
  expect(earlier.getByText('2:2:2 · Tashkeel')).toBeVisible()
  expect(aayah.getAllByRole('button', { name: /Full aayah/ })).toHaveLength(1)
  expect(
    aayah.getByRole('article', { name: 'Scheduled 2026-12-22' }),
  ).toHaveTextContent('2:2:3 · Mistake')
  expect(aayah.getAllByText('Tuesday 22 December 2026')[0]).toBeVisible()
})

it('keeps count-only readings under Unassigned without inferring salah', async () => {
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
  expect(manual).toHaveTextContent('4 mistakes')
  expect(manual).not.toHaveTextContent(/Superseded|repetitions/)
  expect(history.queryByText('Practice history')).toBeNull()
  expect(history.getByRole('region', { name: '2:2' })).toHaveTextContent(
    'Marked in 1 reading',
  )
})

it('counts each comparable follow-up once and separates pending, partial and unknown totals', async () => {
  function buildReview(
    day: number,
    {
      mistakes,
      recitedDays = [],
    }: {
      mistakes: number | null
      recitedDays?: readonly number[]
    },
  ) {
    const date = `2026-12-${day}`

    return {
      scheduled_date: date,
      completed_date: date,
      mistakes,
      recorded_at: `${date}T09:00:00Z`,
      salah: recitedDays.map((recited) => ({
        from_aayah: page.first_aayah,
        to_aayah: page.last_aayah,
        recited_date: `2026-12-${recited}`,
        recorded_at: `2026-12-${recited}T11:00:00Z`,
      })),
    }
  }

  const page = buildBookPage()
  const partial = buildReview(27, { mistakes: 2, recitedDays: [27] })
  const records = buildBookPage({
    completions: [
      buildReview(21, { mistakes: 3, recitedDays: [21, 22] }),
      buildReview(23, { mistakes: 0, recitedDays: [23] }),
      buildReview(24, { mistakes: 0, recitedDays: [24] }),
      buildReview(25, { mistakes: 2, recitedDays: [25] }),
      buildReview(26, { mistakes: null }),
      {
        ...partial,
        salah: partial.salah.map((value) => ({ ...value, from_aayah: [2, 2] })),
      },
      buildReview(28, { mistakes: 0, recitedDays: [28] }),
    ],
  })

  setToday('2026-12-28')
  server.use(http.get(endpoint, () => bookResponse([records])))
  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(
    await screen.findByRole('button', { name: 'Mistake history' }),
  )
  const history = within(screen.getByRole('dialog'))

  await user.click(history.getByText('Practice history'))

  expect(history.getByText('Fewer mistakes on 1 of 3 follow-ups')).toBeVisible()
  expect(history.getByText('1 unchanged · 1 more')).toBeVisible()
  expect(
    history.getByText('21 Dec · 3 mistakes → 23 Dec · 0 mistakes'),
  ).toBeVisible()
  expect(history.getByText('21 Dec · In salah')).toBeVisible()
  expect(
    history.getByText('1 waiting · 2 without comparable counts'),
  ).toBeVisible()
  expect(history.getAllByText('No comparable count')).toHaveLength(2)
  expect(history.getByText('Waiting for next reading')).toBeVisible()
})

it.each([
  { kind: 'timestamped', recorded_at: '2026-12-22T09:00:00+12:00' },
  { kind: 'date-only', recorded_at: null },
])(
  'compares the $kind morning review with the next reading when logging from yesterday’s result',
  async ({ recorded_at }) => {
    const page = buildBookPage()
    const record = buildBookPage({
      completions: [
        {
          scheduled_date: '2026-12-21',
          completed_date: '2026-12-21',
          mistakes: 5,
          salah: [
            {
              from_aayah: page.first_aayah,
              to_aayah: page.last_aayah,
              recited_date: '2026-12-22',
              recorded_at: '2026-12-22T10:00:00+12:00',
            },
          ],
        },
        {
          scheduled_date: '2026-12-22',
          completed_date: '2026-12-22',
          mistakes: 2,
          recorded_at,
        },
        {
          scheduled_date: '2026-12-23',
          completed_date: '2026-12-23',
          mistakes: 1,
          recorded_at: '2026-12-23T09:00:00+12:00',
        },
      ],
    })

    setToday('2026-12-23')
    server.use(http.get(endpoint, () => bookResponse([record])))
    const { user } = openBook()
    await user.click(await screen.findByText('This week'))
    await user.click(
      await screen.findByRole('button', { name: 'Mistake history' }),
    )
    const history = within(screen.getByRole('dialog'))

    await user.click(history.getByText('Practice history'))

    expect(
      history.getByText(
        recorded_at
          ? '22 Dec · 2 mistakes → 23 Dec · 1 mistake'
          : 'No comparable count',
      ),
    ).toBeVisible()
  },
)

it('omits a comparison when two legacy reviews on the same day have no recorded order', async () => {
  const today = '2026-12-23'
  const page = buildBookPage()
  const record = buildBookPage({
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: '2026-12-22',
        mistakes: 1,
      },
      {
        scheduled_date: '2026-12-22',
        completed_date: '2026-12-22',
        mistakes: 3,
        salah: [
          {
            from_aayah: page.first_aayah,
            to_aayah: page.last_aayah,
            recited_date: '2026-12-22',
            recorded_at: '2026-12-22T14:00:00Z',
          },
        ],
      },
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 0,
        recorded_at: '2026-12-23T10:00:00Z',
      },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([record])))
  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(
    await screen.findByRole('button', { name: 'Mistake history' }),
  )
  const history = within(screen.getByRole('dialog'))

  await user.click(history.getByText('Practice history'))

  expect(history.getByText('No comparable count')).toBeVisible()
  expect(history.queryByText(/Fewer mistakes/)).toBeNull()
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
  await user.click(await screen.findByText('Marked in 1 reading'))
  expect(screen.getByText('2:2:1 · Peek')).toBeVisible()

  switchAccount(other, 'other-token')

  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(await history())

  expect(
    screen.getByText('No confirmed readings for this passage yet.'),
  ).toBeVisible()
  expect(screen.queryByText('2:2:1 · Peek')).toBeNull()
})
