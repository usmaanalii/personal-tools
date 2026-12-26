import { screen, within } from '@testing-library/react'
import { http } from 'msw'
import { expect, it } from 'vitest'
import { server } from '@prototype/src/test-server'
import { entry } from '../enrolment'
import { bookResponse, endpoint, openBook, setToday } from '../test-utils/book'
import { buildBookPage } from '../test-utils/book-page'

it('reopens an earlier week and distinguishes passages by edition and start date', async () => {
  const earlier = buildBookPage({ start_date: '2026-10-31' })
  const later = buildBookPage({ start_date: '2026-11-01' })

  server.use(
    http.get(endpoint, () =>
      bookResponse([
        buildBookPage({ start_date: '2026-12-25' }),
        later,
        earlier,
        buildBookPage({ start_date: later.start_date, edition: 'qul-1405h' }),
        buildBookPage({ start_date: '2026-11-01', first_aayah: [1, 7] }),
      ]),
    ),
  )

  const { user } = openBook()
  await user.selectOptions(
    await screen.findByLabelText('Memorisation date'),
    later.start_date,
  )

  expect(
    screen.getByRole('button', { name: 'Page 2, QUL 1405H, 2:1–2:5' }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', {
      name: `Page 2, QUL 1421H, 2:1–2:5, started ${earlier.start_date}`,
    }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', {
      name: `Page 2, QUL 1421H, 2:1–2:5, started ${later.start_date}`,
      pressed: true,
    }),
  ).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Page 2, QUL 1421H, 1:7–2:5' }),
  )

  expect(
    screen.getByRole('heading', { name: 'QUL 1421H · Page 2 · 1:7–2:5' }),
  ).toBeVisible()
  expect(screen.getByText('Day 1 · Memorisation · 2026-11-01')).toBeVisible()
})

it('marks Monday overdue and Tuesday due while Wednesday remains scheduled', async () => {
  setToday('2026-12-22')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))

  openBook()

  const work = within(
    await screen.findByRole('region', { name: 'Recitations' }),
  )

  const obligations = work.getAllByRole('listitem')
  const days = screen.getAllByRole('cell')

  expect(obligations).toHaveLength(2)
  expect(obligations[0]).toHaveTextContent(/Page 2.*2026-12-21.*Overdue/)
  expect(obligations[1]).toHaveTextContent(/Page 2.*2026-12-22.*Due today/)
  expect(days[0]).toHaveTextContent('Overdue')
  expect(days[1]).toHaveTextContent('Due today')
  expect(days[2]).toHaveTextContent('Recite')
})

it('shows only outstanding readings from last week on a rest day and restores completed cells', async () => {
  setToday('2026-12-28')
  const page = buildBookPage({
    start_date: '2026-12-21',
    completions: [
      {
        scheduled_date: '2026-12-22',
        completed_date: '2026-12-24',
        mistakes: 2,
      },
      {
        scheduled_date: '2026-12-24',
        completed_date: '2026-12-24',
        mistakes: 0,
      },
    ],
  })

  server.use(
    http.get(endpoint, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        !params
          .get('select')
          ?.includes('completions:prototype_hifz_completions')
      )
        return bookResponse([entry.parse(page)])

      return bookResponse([page])
    }),
  )

  const { user } = openBook()
  const work = within(
    await screen.findByRole('region', { name: 'Recitations' }),
  )

  expect(screen.getAllByRole('cell')[0]).toHaveTextContent('1–1 begins · Rest')
  expect(work.getAllByRole('listitem')).toHaveLength(4)
  expect(work.getAllByRole('time').map((day) => day.textContent)).toEqual([
    '2026-12-23',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ])
  expect(work.getAllByText('Overdue')).toHaveLength(4)

  await user.click(screen.getByRole('button', { name: 'Previous week' }))

  const cells = screen.getAllByRole('cell')

  expect(cells[1]).toHaveTextContent('Completed · 2 mistakes')
  expect(cells[2]).toHaveTextContent('Overdue')
  expect(cells[3]).toHaveTextContent('Completed · 0 mistakes')
})

it('keeps each passage on its own schedule across the autumn clock change', async () => {
  setToday('2026-10-25')

  server.use(
    http.get(endpoint, () =>
      bookResponse([
        buildBookPage({
          page: 3,
          first_aayah: [2, 6],
          last_aayah: [2, 16],
          start_date: '2026-10-25',
        }),
        buildBookPage({ start_date: '2026-10-24' }),
      ]),
    ),
  )

  const { user } = openBook()

  expect(await screen.findByText('Next due · 2026-10-26')).toBeVisible()
  expect(screen.getByRole('cell', { name: 'Due today' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Page 2' }))

  expect(screen.getByText('Next due · 2026-10-25')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Next week' }))

  const earlier = within(screen.getByRole('row', { name: /^2 / }))
  const later = within(screen.getByRole('row', { name: /^3 / }))

  expect(earlier.getAllByRole('cell')[5]).toHaveTextContent('1–1 begins')
  expect(later.getAllByRole('cell')[5]).toHaveTextContent('Recite')
  expect(later.getAllByRole('cell')[6]).toHaveTextContent('1–1 begins')
})

it('opens on the current week after missed readings and keeps the original day 8 date', async () => {
  setToday('2026-04-02')

  server.use(
    http.get(endpoint, () =>
      bookResponse([buildBookPage({ start_date: '2026-03-27' })]),
    ),
  )

  const { user } = openBook()

  expect(await screen.findByText('Next due · 2026-04-02')).toBeVisible()
  expect(
    screen.getByRole('columnheader', { current: 'date' }),
  ).toHaveTextContent('04-02')
  expect(screen.getAllByRole('cell')[4]).toHaveTextContent('1–1 begins')

  await user.click(screen.getByRole('button', { name: 'Previous week' }))

  expect(screen.getAllByRole('cell')[4]).toHaveTextContent('Memorisation')
  expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled()
})

it('shows reading and rest days through the end of stage 1–9', async () => {
  setToday('2026-03-08')

  server.use(
    http.get(endpoint, () =>
      bookResponse([buildBookPage({ start_date: '2026-01-01' })]),
    ),
  )

  const { user } = openBook()
  const next = await screen.findByRole('button', { name: 'Next week' })

  expect(screen.getByText('Next due · 2026-03-13')).toBeVisible()
  expect(screen.getAllByRole('cell')[6]).toHaveTextContent('1–9 begins · Rest')

  await user.click(next)

  expect(screen.getAllByRole('cell')[4]).toHaveTextContent('1–9 · Recite')

  await user.click(next)

  expect(screen.getAllByRole('cell')[1]).toHaveTextContent('1–9 · Rest')
  expect(screen.getAllByRole('cell')[2]).toBeEmptyDOMElement()
  expect(next).toBeDisabled()
})
