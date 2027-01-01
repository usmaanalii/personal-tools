import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '@prototype/src/test-server'
import { completion } from '../enrolment'
import {
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from '../test-utils/book'
import { buildBookPage } from '../test-utils/book-page'

const completionsUrl = `${backend}/rest/v1/prototype_hifz_completions`

it('keeps the page active until the next cycle and archives it on the boundary', async () => {
  setToday('2026-12-29')
  const page = buildBookPage({
    start_date: '2026-10-15',
    completions: [
      {
        scheduled_date: '2026-12-25',
        completed_date: '2026-12-25',
        mistakes: 0,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))
  const cycleStart = '2026-12-20'
  const book = openBook(undefined, cycleStart)

  await book.user.click(
    await screen.findByRole('button', { name: /All pages.*Progression/ }),
  )

  await book.user.click(screen.getByText('Compare stages'))
  expect(screen.getByRole('button', { name: 'Page 2' })).toBeVisible()
  expect(screen.getByRole('heading', { name: 'All pages' })).toBeVisible()
  expect(screen.getByText('Next cycle · Wed 30 Dec')).toBeVisible()
  expect(
    screen.getByRole('button', { name: /Page 2.*Enters Wed 30 Dec/ }),
  ).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Graduated' })).toBeNull()

  book.unmount()
  setToday('2026-12-30')
  const reopened = openBook(undefined, cycleStart)

  await reopened.user.click(
    await screen.findByRole('button', { name: /All pages.*Progression/ }),
  )

  const archive = within(screen.getByRole('region', { name: 'Graduated' }))
  expect(
    archive.getByText('Graduated · Wednesday 30 December 2026'),
  ).toBeVisible()
  expect(screen.queryByRole('table', { name: 'Page progression' })).toBeNull()
})

it('keeps the 4 and 14 January readings ten days apart across graduation after a late completion', async () => {
  setToday('2027-01-04')
  const page = buildBookPage({
    start_date: '2026-10-15',
    completions: [
      {
        scheduled_date: '2026-12-25',
        completed_date: '2026-12-30',
        mistakes: 1,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))

  const { user } = openBook(undefined, '2026-12-20')
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  const calendar = within(
    await screen.findByRole('region', { name: 'Weekly calendar' }),
  )
  expect(
    calendar.getByRole('cell', { name: /1–9 ·\s*Due today/ }),
  ).toBeVisible()
  expect(
    screen.getByRole('form', { name: /scheduled 2027-01-04/ }),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Next week' }))

  expect(getScheduledPage('Thu 14 Jan')).toHaveAccessibleName(/Preview page 2,/)
})

function getScheduledPage(date: string) {
  const day = screen.getByText(date).closest('details')

  if (!day) throw new Error(`Missing schedule for ${date}`)

  return within(day).getByRole('button', { hidden: true })
}

it('shows a missed revision and today’s revision in Today and the next one in the graduated page’s calendar', async () => {
  setToday('2027-01-14')
  const page = buildBookPage({
    start_date: '2026-10-15',
    completions: [
      {
        scheduled_date: '2026-12-25',
        completed_date: '2026-12-28',
        mistakes: null,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook(undefined, '2026-12-20')

  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  await user.click(screen.getByText('Overdue', { selector: 'summary' }))
  expect(screen.getByRole('button', { name: /Page 2.*4 Jan$/ })).toBeVisible()
  expect(
    screen.getByRole('form', { name: /scheduled 2027-01-14/ }),
  ).toBeVisible()
  expect(getScheduledPage('Thu 14 Jan')).toHaveAccessibleName(/Preview page 2,/)

  await user.click(screen.getByRole('button', { name: 'Next week' }))

  expect(getScheduledPage('Sun 24 Jan')).toHaveAccessibleName(/Preview page 2,/)
})

it('graduates on 9 January when a repeat was the first completed 1–9 reading', async () => {
  setToday('2027-01-09')
  const page = buildBookPage({
    start_date: '2026-10-15',
    completions: [
      {
        scheduled_date: '2027-01-04',
        completed_date: '2027-01-05',
        mistakes: 0,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))

  const { user } = openBook(undefined, '2026-12-20')
  await user.click(await screen.findByText('Reading results'))

  expect(
    await screen.findByText('Graduated · Saturday 9 January 2027'),
  ).toBeVisible()
  await user.click(screen.getByText('Overdue', { selector: 'summary' }))
  expect(screen.getByRole('button', { name: /Page 2.*25 Dec$/ })).toBeVisible()
})

function mockFinalSave(response: Response) {
  const page = buildBookPage({ start_date: '2026-01-01' })

  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.post(
      completionsUrl,
      async ({ request }) => {
        const saved = completion.parse(await request.json())

        server.use(
          http.get(endpoint, () =>
            bookResponse([{ ...page, completions: [saved] }]),
          ),
        )

        return response
      },
      { once: true },
    ),
  )
}

it('returns focus to Today and shows one graduation after retrying a lost final save', async () => {
  setToday('2026-03-18')
  server.use(
    http.post(completionsUrl, ({ request }) => {
      if (request.headers.get('prefer') !== 'resolution=ignore-duplicates')
        return new HttpResponse(null, { status: 409 })

      return new HttpResponse(null, { status: 201 })
    }),
  )

  mockFinalSave(HttpResponse.error())
  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  await user.click(screen.getByText('Overdue', { selector: 'summary' }))
  await user.click(screen.getByRole('button', { name: /Page 2.*13 Mar$/ }))
  await user.click(
    await screen.findByRole('button', {
      name: /Complete .*scheduled 2026-03-13/,
    }),
  )

  const retry = await screen.findByRole('button', { name: /Retry save/ })
  expect(screen.getByRole('region', { name: 'Weekly calendar' })).toBeVisible()

  await user.click(retry)
  await screen.findByText('Page 2 saved · Mistakes not recorded')
  expect(screen.getByRole('heading', { name: 'Today' })).toHaveFocus()
  await user.click(screen.getByText('Reading results'))

  expect(
    await screen.findByText('Graduated · Wednesday 18 March 2026'),
  ).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: /All pages.*Progression/ }),
  )

  const archive = within(screen.getByRole('region', { name: 'Graduated' }))
  expect(archive.getByText('Graduated · Wednesday 18 March 2026')).toBeVisible()
  expect(screen.queryByRole('table', { name: 'Page progression' })).toBeNull()
})

it('shows one dated graduate with its history after reopening and keeps an unfinished passage active', async () => {
  setToday('2026-03-21')
  const startDate = '2026-01-01'
  const graduated = buildBookPage({
    start_date: startDate,
    completions: [
      {
        scheduled_date: '2026-03-13',
        completed_date: '2026-03-19',
        mistakes: 0,
      },
      {
        scheduled_date: '2026-03-03',
        completed_date: '2026-03-20',
        mistakes: 2,
      },
    ],
  })

  const overdue = buildBookPage({
    start_date: startDate,
    page: 3,
    first_aayah: [2, 6],
    last_aayah: [2, 16],
  })

  server.use(http.get(endpoint, () => bookResponse([graduated, overdue])))
  const book = openBook()

  await book.user.click(
    await screen.findByRole('button', { name: /All pages.*Progression/ }),
  )

  expect(await screen.findByText('Graduated · 1')).toBeVisible()

  book.unmount()

  const { user } = openBook()
  await user.click(
    await screen.findByRole('button', { name: /All pages.*Progression/ }),
  )
  await user.click(screen.getByText('Compare stages'))

  const active = within(screen.getByRole('table', { name: 'Page progression' }))
  expect(
    active.getByRole('cell', { name: /Page 3, 1–9, Overdue/ }),
  ).toBeVisible()
  expect(active.queryByRole('button', { name: 'Page 2' })).toBeNull()

  await user.click(screen.getByText('Graduated · 1'))
  const archive = within(screen.getByRole('region', { name: 'Graduated' }))
  expect(archive.getByText('Page 2 · 2:1–2:5')).toBeVisible()
  expect(archive.getByText('Started · Thursday 1 January 2026')).toBeVisible()
  expect(archive.getByText('Graduated · Thursday 19 March 2026')).toBeVisible()

  await user.click(archive.getByRole('button', { name: 'Mistake history' }))

  const history = within(screen.getByRole('dialog'))
  await user.click(history.getByText(/Unassigned/))
  expect(history.getByText(/2 mistakes/)).toBeVisible()
  expect(history.getByText(/0 mistakes/)).toBeVisible()
})

it('moves a weak final reading out of the calendar but keeps missed readings and salah available', async () => {
  setToday('2026-03-13')
  mockFinalSave(new HttpResponse(null, { status: 201 }))
  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))
  const final = within(
    await screen.findByRole('form', { name: /scheduled 2026-03-13/ }),
  )

  expect(screen.getByRole('region', { name: 'Weekly calendar' })).toBeVisible()

  await user.type(final.getByRole('spinbutton'), '4')
  await user.click(final.getByRole('button', { name: /Complete/ }))
  await user.click(await screen.findByText('Reading results'))

  expect(
    await screen.findByText('Graduated · Friday 13 March 2026'),
  ).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Weekly calendar' })).toBeNull()
  await user.click(screen.getByText('Overdue', { selector: 'summary' }))
  expect(screen.getByRole('button', { name: /Page 2.*3 Mar$/ })).toBeEnabled()
  expect(
    screen.getByRole('button', {
      name: /Recited in salah .*scheduled 2026-03-13/,
    }),
  ).toBeEnabled()
})
