import { screen, within } from '@testing-library/react'
import { http } from 'msw'
import { expect, it } from 'vitest'
import { server } from '@prototype/src/test-server'
import { entry } from '../enrolment'
import { bookResponse, endpoint, openBook, setToday } from '../test-utils/book'
import { buildBookPage } from '../test-utils/book-page'

it('summarises outstanding pages in order and labels the cycle boundary', async () => {
  setToday('2026-12-28')
  const pages = [
    buildBookPage({ page: 10, start_date: '2026-12-27' }),
    buildBookPage({ start_date: '2026-12-27' }),
  ]

  server.use(http.get(endpoint, () => bookResponse(pages)))
  const { user } = openBook(undefined, '2026-12-20')

  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  expect(screen.getAllByText('0 of 2 read')[0]).toBeVisible()
  const monday = screen.getByText('Mon 28 Dec').closest('details')
  expect(monday).not.toHaveTextContent('Surah 2')
  if (!monday) throw new Error('Missing Monday summary')

  const surah = within(monday).getByRole('group', { name: 'البقرة' })
  const previews = within(surah).getAllByRole('button', {
    name: /Preview page/,
  })
  expect(previews.map((button) => button.textContent)).toEqual([
    'Page 2',
    'Page 10',
  ])
  expect(screen.getByText('Wed 30 Dec').parentElement).toHaveTextContent(
    'New cycle',
  )
  expect(screen.getByText('Sun 3 Jan').parentElement).toHaveTextContent('Rest')
})

it('lists pages in numeric order within named surahs in Today and Progression', async () => {
  setToday('2026-12-28')
  const pages = [
    buildBookPage({ page: 297, first_aayah: [18, 28], last_aayah: [18, 34] }),
    buildBookPage({ page: 10, first_aayah: [2, 62], last_aayah: [2, 69] }),
    buildBookPage(),
  ]

  server.use(http.get(endpoint, () => bookResponse(pages)))
  const { user } = openBook()

  expect(await screen.findByText('Monday 28 December 2026')).toBeVisible()
  expect(
    screen.getByRole('region', { name: 'Weekly calendar' }),
  ).not.toBeVisible()

  await user.click(screen.getByText('This week'))
  await user.click(screen.getByText('Grid view'))

  expect(screen.getByRole('columnheader', { name: '28 Dec' })).toBeVisible()

  function expectSurahs(table: HTMLElement) {
    const groups = within(table).getAllByRole('rowgroup', {
      name: /البقرة|الكهف/,
    })

    expect(
      groups.map(
        (group) =>
          within(group).getByRole('rowheader', { name: /البقرة|الكهف/ })
            .textContent,
      ),
    ).toEqual(['البقرة', 'الكهف'])
    expect(
      groups.map((group) =>
        within(group)
          .getAllByRole('button', { name: /^Page \d+$/ })
          .map((button) => button.textContent),
      ),
    ).toEqual([['2', '10'], ['297']])
  }

  expectSurahs(await screen.findByRole('region', { name: 'Weekly calendar' }))

  await user.click(
    screen.getByRole('button', { name: /All pages.*Progression/ }),
  )
  expect(screen.getByRole('heading', { name: 'All pages' })).toHaveFocus()
  await user.click(screen.getByText('Compare stages'))

  expectSurahs(screen.getByRole('table', { name: 'Page progression' }))
})

it('keeps the selected passage across views and shows each page’s own stage dates and progress', async () => {
  setToday('2026-12-28')
  const earlier = buildBookPage({
    completions: [21, 22, 23, 24, 25, 26].map((day) => ({
      scheduled_date: `2026-12-${day}`,
      completed_date: `2026-12-${day}`,
      mistakes: 0,
    })),
  })

  const later = buildBookPage({
    page: 3,
    first_aayah: [2, 6],
    last_aayah: [2, 16],
    start_date: '2026-12-26',
  })

  server.use(http.get(endpoint, () => bookResponse([later, earlier])))
  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))
  await user.click(await screen.findByRole('button', { name: 'Page 2' }))

  const planner = screen.getByRole('navigation', {
    name: 'Hifz Revision Planner',
  })

  await user.click(
    within(planner).getByRole('button', { name: /All pages.*Progression/ }),
  )
  await user.click(screen.getByText('Compare stages'))

  const ledger = within(screen.getByRole('table', { name: 'Page progression' }))
  expect(
    ledger.getAllByRole('columnheader').map((cell) => cell.textContent),
  ).toEqual([
    'Page',
    'Consolidation',
    '1–1',
    '1–2',
    '1–3',
    '1–4',
    '1–5',
    '1–6',
    '1–7',
    '1–8',
    '1–9',
  ])
  expect(
    ledger.getByRole('button', { name: 'Page 2', pressed: true }),
  ).toBeVisible()
  expect(
    ledger.getByRole('cell', { name: /Page 2, Consolidation, Complete/ }),
  ).toBeVisible()
  expect(
    ledger.getByRole('cell', { name: /Page 2, 1–1, Current, 2026-12-27/ }),
  ).toBeVisible()
  expect(
    ledger.getByRole('cell', { name: /Page 3, Consolidation, Current/ }),
  ).toBeVisible()
  expect(
    ledger.getByRole('cell', { name: /Page 3, 1–1, Future, 2027-01-02/ }),
  ).toBeVisible()

  await user.click(ledger.getByRole('button', { name: 'Page 3' }))
  await user.click(screen.getByRole('button', { name: 'Today' }))

  expect(
    screen.getByRole('button', { name: 'Page 3', pressed: true }),
  ).toBeVisible()
})

it('shows missed and completed readings against their due dates and returns to the opened stage', async () => {
  setToday('2026-12-28')
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: '2026-12-23',
        mistakes: 1,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()
  await user.click(
    await screen.findByRole('button', { name: /All pages.*Progression/ }),
  )
  await user.click(screen.getByText('Compare stages'))
  const stage = screen.getByRole('button', {
    name: /Page 2, Consolidation, Overdue/,
  })

  await user.click(stage)

  const details = within(screen.getByRole('dialog', { name: /Page 2/ }))
  await user.click(details.getByText('All stages'))
  expect(details.getByText('Next due · 28 Dec')).toBeVisible()
  expect(
    details.getByRole('row', {
      name: /21 Dec.*Completed.*1\s+mistake.*23 Dec/,
    }),
  ).toBeVisible()
  expect(details.getByRole('row', { name: /22 Dec.*Overdue/ })).toBeVisible()
  expect(details.getByRole('row', { name: /28 Dec.*Due today/ })).toBeVisible()
  expect(details.getByRole('row', { name: /30 Dec.*Recite/ })).toBeVisible()

  await user.keyboard('{Escape}')

  expect(
    await screen.findByRole('button', {
      name: /Page 2, Consolidation, Overdue/,
    }),
  ).toHaveFocus()
})

it('returns to the earlier calendar when selecting a previous enrolment of the same passage', async () => {
  setToday('2026-12-22')
  const earlier = buildBookPage({ start_date: '2026-08-03' })
  server.use(http.get(endpoint, () => bookResponse([buildBookPage(), earlier])))
  const { user } = openBook()
  await user.click(
    await screen.findByRole('button', { name: /All pages.*Progression/ }),
  )
  await user.click(screen.getByText('Compare stages'))

  await user.click(
    screen.getByRole('button', { name: /Page 2.*started 2026-08-03$/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Today' }))

  await user.click(screen.getByText('Grid view'))
  const week = within(screen.getByRole('region', { name: 'Weekly calendar' }))
  expect(
    week.getByRole('button', { name: 'Page 2', pressed: true }),
  ).toBeVisible()
  expect(week.getByRole('columnheader', { name: '3 Aug' })).toBeVisible()
})

it('reopens an earlier week and distinguishes passages by range, date and entry number', async () => {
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
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))
  await user.selectOptions(
    await screen.findByLabelText('Memorisation date'),
    later.start_date,
  )

  expect(
    screen.getByRole('button', {
      name: `Page 2, 2:1–2:5, started ${later.start_date}, entry 2`,
    }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', {
      name: `Page 2, 2:1–2:5, started ${earlier.start_date}`,
    }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', {
      name: `Page 2, 2:1–2:5, started ${later.start_date}, entry 1`,
      pressed: true,
    }),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Page 2, 1:7–2:5' }))

  expect(
    screen.getByRole('heading', { name: 'Page 2 · 1:7–2:5' }),
  ).toBeVisible()
  expect(
    screen.getByText('Day 1 · Memorisation · Sunday 1 November 2026'),
  ).toBeVisible()
})

it('marks Monday overdue and Tuesday due while Wednesday remains scheduled', async () => {
  setToday('2026-12-22')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))

  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  const work = within(
    await screen.findByRole('region', { name: 'Recitations' }),
  )

  const obligations = work.getAllByRole('listitem')
  const days = screen.getAllByRole('cell')

  expect(obligations).toHaveLength(1)
  expect(work.getByRole('form', { name: /scheduled 2026-12-22/ })).toBeVisible()
  await user.click(work.getByText('Overdue'))
  expect(work.getByRole('button', { name: /Page 2.*21 Dec/ })).toBeVisible()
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
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))
  const work = within(
    await screen.findByRole('region', { name: 'Recitations' }),
  )

  expect(screen.getAllByRole('cell')[0]).toHaveTextContent('1–1 begins · Rest')
  expect(work.getAllByRole('listitem')).toHaveLength(1)
  await user.click(work.getByText('Overdue', { selector: 'summary' }))
  expect(
    work.getAllByText(/^[0-9]+ Dec$/).map((day) => day.textContent),
  ).toEqual(['23 Dec', '25 Dec', '26 Dec', '27 Dec'])
  expect(work.getAllByText('Overdue')).toHaveLength(2)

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
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  expect(await screen.findByText('Next due · 26 Oct')).toBeVisible()
  expect(screen.getByRole('cell', { name: 'Due today' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Page 2' }))

  expect(screen.getByText('Next due · 25 Oct')).toBeVisible()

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
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  expect(await screen.findByText('Next due · 2 Apr')).toBeVisible()
  expect(
    screen.getByRole('columnheader', { current: 'date' }),
  ).toHaveTextContent('2 Apr')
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
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))
  const next = await screen.findByRole('button', { name: 'Next week' })

  expect(screen.getByText('Next due · 13 Mar')).toBeVisible()
  expect(screen.getAllByRole('cell')[6]).toHaveTextContent('1–9 begins · Rest')

  await user.click(next)

  expect(screen.getAllByRole('cell')[4]).toHaveTextContent('1–9 · Recite')

  await user.click(next)

  expect(screen.getAllByRole('cell')[1]).toHaveTextContent('1–9 · Rest')
  expect(screen.getAllByRole('cell')[2]).toBeEmptyDOMElement()
  expect(next).toBeDisabled()
})
