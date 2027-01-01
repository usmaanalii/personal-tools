import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import pageTwo from '../public/qul-1405h/p2.json'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { completion, entry, type BookPage } from './enrolment'
import {
  account,
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

async function openOverdue(user: ReturnType<typeof openBook>['user']) {
  await user.click(
    await screen.findByText(/^Overdue$/, { selector: 'summary' }),
  )
  await user.click(screen.getByRole('button', { name: /Page 2.*21 Dec$/ }))
  await user.click(screen.getByText('This week'))
  await user.click(screen.getByText('Grid view'))
}

const completionsUrl = `${backend}/rest/v1/prototype_hifz_completions`

it('collapses Today and Tomorrow independently and keeps an unfinished reading when reopened', async () => {
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const { user } = openBook()

  const today = await screen.findByRole('heading', { name: 'Today' })
  const tomorrow = screen.getByRole('heading', { name: 'Tomorrow' })
  const upcoming = within(screen.getByRole('region', { name: 'Tomorrow' }))
  await user.click(tomorrow)
  const preview = upcoming.getByRole('button', { name: /Preview page 2,/ })
  const count = screen.getByRole('spinbutton')

  expect(preview).toBeVisible()
  await user.type(count, '3')
  await user.click(today)

  expect(count).not.toBeVisible()
  expect(preview).toBeVisible()

  await user.click(tomorrow)

  expect(preview).not.toBeVisible()
  expect(screen.getByText('This week')).toBeVisible()

  await user.click(today)

  expect(screen.getByRole('spinbutton')).toHaveValue(3)
  expect(preview).not.toBeVisible()

  await user.click(tomorrow)

  expect(preview).toBeVisible()
})

it('shows a short reading in full without repeating the opening word', async () => {
  setToday('2026-12-21')
  const portion = buildBookPage({ last_aayah: [2, 1] })

  server.use(http.get(endpoint, () => bookResponse([portion])))
  openBook()

  const card = within(
    await screen.findByRole('form', { name: /Page 2 · 2:1–2:1/ }),
  )
  expect(await card.findByText('الٓمٓ')).toBeVisible()
})

it('identifies today’s assignment by surah name and the opening and closing words of the selected aayaat', async () => {
  setToday('2026-12-21')
  const portion = buildBookPage({ first_aayah: [2, 2], last_aayah: [2, 3] })

  server.use(http.get(endpoint, () => bookResponse([portion])))
  openBook()

  const card = within(
    await screen.findByRole('form', { name: /Page 2 · 2:2–2:3/ }),
  )
  expect(
    await card.findByText('ذَٰلِكَ ٱلۡكِتَٰبُ لَا … وَمِمَّا رَزَقۡنَٰهُمۡ يُنفِقُونَ'),
  ).toBeVisible()
  expect(card.getByText('البقرة')).toBeVisible()
  expect(card.queryByText(/Surah 2|Aayaat/)).toBeNull()
})

it('opens today’s page without submitting and returns focus to its number on Escape', async () => {
  setupPreviewFonts()
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const { user } = openBook()

  const today = within(
    await screen.findByRole('region', { name: 'Recitations' }),
  )
  const preview = today.getByRole('button', { name: /Preview page 2,/ })
  await user.click(preview)

  expect(
    await screen.findByRole('dialog', { name: 'Page 2 البقرة' }),
  ).toBeVisible()

  await user.keyboard('{Escape}')

  expect(preview).toHaveFocus()
  expect(screen.getByText('Scheduled · 0 of 1')).toBeVisible()
})

it('previews only tomorrow’s scheduled reading by surah across a week boundary without a completion action', async () => {
  setupPreviewFonts()
  setToday('2026-12-27')
  const pages = [
    buildBookPage(),
    buildBookPage({
      page: 3,
      start_date: '2026-12-21',
      first_aayah: [2, 6],
      last_aayah: [2, 16],
    }),
  ]

  server.use(http.get(endpoint, () => bookResponse(pages)))
  const { user } = openBook('qul-1405h')

  server.use(
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
  )

  const tomorrow = within(
    await screen.findByRole('region', { name: 'Tomorrow' }),
  )
  await user.click(screen.getByText('Tomorrow'))
  expect(tomorrow.getByText('Monday 28 December 2026')).toBeVisible()
  expect(tomorrow.getByText('البقرة')).toBeVisible()
  expect(tomorrow.queryByText('Page 3')).toBeNull()
  expect(tomorrow.queryByRole('button', { name: /Complete/ })).toBeNull()

  await user.click(tomorrow.getByRole('button', { name: /Preview page 2,/ }))

  const dialog = within(
    await screen.findByRole('dialog', { name: 'Page 2 البقرة' }),
  )
  expect(dialog.getByText('Mon 28 Dec · Upcoming')).toBeVisible()
  expect(
    await dialog.findByRole('button', { name: 'Practise selected passage' }),
  ).toBeVisible()
  expect(dialog.queryByRole('button', { name: /Reading details/ })).toBeNull()
  await user.click(dialog.getByRole('button', { name: /View on page/ }))
  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()
  expect(dialog.queryByText(/QUL 1405H · Page 2/)).toBeNull()
  expect(dialog.getByRole('button', { name: 'Reading settings' })).toBeVisible()
})

it('keeps unrecorded counts distinct from confirmed zero in the calendar, results and history', async () => {
  const today = '2026-12-22'
  setToday(today)
  const page = buildBookPage()
  const completions = [
    {
      scheduled_date: '2026-12-21',
      completed_date: today,
      mistakes: null,
      marks: [],
    },
    { scheduled_date: today, completed_date: today, mistakes: 0 },
  ]

  server.use(http.get(endpoint, () => bookResponse([{ ...page, completions }])))
  const { user } = openBook()

  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  expect(
    screen.getAllByText('Completed · Mistakes not recorded')[0],
  ).toBeVisible()
  expect(screen.getAllByText('Completed · 0 mistakes')[0]).toBeVisible()
  expect(screen.getByText('No outstanding recitations.')).toBeVisible()

  await user.click(screen.getByText('Reading results'))

  expect(
    within(screen.getByRole('region', { name: 'Reading results' })).getByText(
      'Mistakes not recorded',
    ),
  ).toBeVisible()
  expect(
    within(screen.getByRole('region', { name: 'Reading results' })).getByText(
      '0 mistakes',
    ),
  ).toBeVisible()
  expect(screen.queryByText(/Score/i)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Mistake history' }))

  const history = within(screen.getByRole('dialog'))
  await user.click(history.getByText(/Unassigned/))
  expect(history.getByText(/Mistakes not recorded/)).toBeVisible()
  expect(history.getByText(/0 mistakes/)).toBeVisible()
})

it('restores both dated completions with their counts and shows Wednesday as next due', async () => {
  const today = '2026-12-22'
  const monday = '2026-12-21'
  const page = buildBookPage()
  const passage = {
    ...entry.parse(page),
    user_id: account,
    completed_date: today,
  }

  const saved: BookPage['completions'] = []
  const requests: unknown[] = []
  setToday(today)
  server.use(
    http.get(endpoint, () => bookResponse([{ ...page, completions: saved }])),
    http.post(completionsUrl, async ({ request }) => {
      if (request.headers.get('authorization') !== 'Bearer learner-token')
        return new HttpResponse(null, { status: 401 })

      const body = await request.json()
      requests.push(body)
      saved.push(completion.parse(body))

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user, unmount } = openBook()
  await openOverdue(user)
  const overdue = within(
    await screen.findByRole('form', {
      name: new RegExp(`scheduled ${monday}`),
    }),
  )

  await user.type(overdue.getByRole('spinbutton', { name: /Mistakes/ }), '1')
  await user.click(overdue.getByRole('button', { name: /Complete/ }))

  expect(await screen.findByText('Completed · 1 mistake')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Page 2', pressed: true }),
  ).toHaveFocus()
  expect(screen.getByText('Next due · 22 Dec')).toBeVisible()

  const due = within(
    screen.getByRole('form', { name: new RegExp(`scheduled ${today}`) }),
  )

  await user.type(due.getByRole('spinbutton'), '0')
  await user.click(due.getByRole('button', { name: /Complete/ }))

  expect(await screen.findByText('No outstanding recitations.')).toBeVisible()
  expect(requests).toEqual([
    { ...passage, scheduled_date: monday, mistakes: 1 },
    { ...passage, scheduled_date: today, mistakes: 0 },
  ])

  unmount()
  openBook()

  expect(await screen.findByText('Next due · 23 Dec')).toBeVisible()

  const days = screen.getAllByRole('cell')

  expect(days[0]).toHaveTextContent('Completed · 1 mistake')
  expect(days[1]).toHaveTextContent('Completed · 0 mistakes')
  expect(days[2]).toHaveTextContent('Recite')
  expect(screen.getByText('No outstanding recitations.')).toBeVisible()
})

it('shows a book error for conflicting counts on the same scheduled reading', async () => {
  const today = '2026-12-22'
  const reading = { scheduled_date: '2026-12-21', completed_date: today }
  const page = buildBookPage({
    completions: [
      { ...reading, mistakes: 1 },
      { ...reading, mistakes: 3 },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([page])))

  openBook()

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t open your book',
  )
  expect(screen.queryByText(/Completed ·/)).not.toBeInTheDocument()
})

it('distinguishes the same passage started twice by its memorisation date in the list and calendar', async () => {
  setToday('2026-12-22')
  const recent = buildBookPage({ start_date: '2026-12-21' })
  const earlier = buildBookPage()
  server.use(http.get(endpoint, () => bookResponse([recent, earlier])))

  const { user } = openBook()
  await user.click(await screen.findByText('This week'))
  await user.click(screen.getByText('Grid view'))

  const today = await screen.findAllByRole('form', {
    name: /scheduled 2026-12-22/,
  })

  expect(today).toHaveLength(1)
  expect(today[0]).toHaveTextContent('Started Monday 21 December 2026')
  await user.click(screen.getByText('Up next'))
  await user.click(
    screen.getByRole('button', { name: /Started Sunday.*22 Dec$/ }),
  )
  expect(screen.getByRole('form')).toHaveTextContent(
    'Started Sunday 20 December 2026',
  )
  expect(
    screen.getByRole('button', {
      name: /Page 2, .*started 2026-12-21/,
      pressed: true,
    }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', {
      name: /Page 2, .*started 2026-12-20/,
      pressed: false,
    }),
  ).toBeVisible()
})

it('focuses retry and keeps the mistake count when another passage is confirmed', async () => {
  setToday('2026-12-22')
  const other = buildBookPage({
    first_aayah: [1, 7],
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: '2026-12-22',
        mistakes: 1,
      },
    ],
  })

  server.use(
    http.get(endpoint, () => bookResponse([buildBookPage(), other])),
    http.post(completionsUrl, () => new HttpResponse(null, { status: 201 })),
  )

  const { user } = openBook()
  await openOverdue(user)
  const form = within(
    await screen.findByRole('form', { name: /scheduled 2026-12-21/ }),
  )

  await user.type(form.getByRole('spinbutton'), '2')
  await user.keyboard('{Enter}')

  expect(await form.findByRole('alert')).toHaveTextContent(/confirm/i)
  expect(form.getByRole('button', { name: /Retry save/ })).toHaveFocus()
  expect(form.getByRole('button', { name: /Retry save/ })).toBeEnabled()
  expect(form.getByRole('spinbutton')).toHaveValue(2)
})

it('restores the ledger and focuses Today after retrying the history load', async () => {
  setToday('2026-12-22')
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: '2026-12-21',
        mistakes: 1,
      },
    ],
  })

  server.use(
    http.get(endpoint, () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
    http.get(endpoint, () => bookResponse([page])),
  )

  const { user } = openBook()

  expect(await screen.findByRole('alert')).toHaveTextContent(/open your book/)
  expect(screen.queryByRole('form')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Retry' }))

  await screen.findByText('This week')
  expect(screen.getByRole('heading', { name: 'Today' })).toHaveFocus()
  await user.click(screen.getByText('This week'))
  await user.click(screen.getByText('Grid view'))
  expect(await screen.findByText('Completed · 1 mistake')).toBeVisible()
  expect(
    screen.getByRole('form', { name: /scheduled 2026-12-22/ }),
  ).toBeVisible()
})

it('keeps focus on the page menu when the book loads after a retry', async () => {
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(endpoint, () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
    http.get(endpoint, () => pending.promise),
  )

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'Retry' }))
  const menu = screen.getByRole('button', { name: 'Page menu' })
  menu.focus()

  pending.resolve(bookResponse([]))

  expect(await screen.findByText('No pages in your book yet')).toBeVisible()
  expect(menu).toHaveFocus()
})

it('retains the count after a lost response and shows the original saved result on retry', async () => {
  setToday('2026-12-22')
  const page = buildBookPage()
  const attempts: unknown[] = []
  const saved: BookPage['completions'] = []
  server.use(
    http.get(endpoint, () => bookResponse([{ ...page, completions: saved }])),
    http.post(completionsUrl, async ({ request }) => {
      const body = await request.json()
      attempts.push(body)

      if (attempts.length === 1) {
        saved.push(completion.parse(body))

        return HttpResponse.error()
      }

      if (
        !request.headers.get('prefer')?.includes('resolution=ignore-duplicates')
      )
        return new HttpResponse(null, { status: 409 })

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user } = openBook()
  await openOverdue(user)
  const form = within(
    await screen.findByRole('form', { name: /scheduled 2026-12-21/ }),
  )

  const mistakes = form.getByRole('spinbutton')
  await user.type(mistakes, '3')
  await user.click(form.getByRole('button', { name: /Complete/ }))

  expect(await form.findByRole('alert')).toHaveTextContent(/confirm/i)
  expect(mistakes).toHaveValue(3)
  expect(screen.getAllByRole('cell')[0]).toHaveTextContent('Overdue')

  await user.clear(mistakes)
  await user.type(mistakes, '4')
  await user.click(form.getByRole('button', { name: /Retry save/ }))

  expect(await screen.findByText('Completed · 3 mistakes')).toBeVisible()
  expect(screen.getAllByRole('cell')[1]).toHaveTextContent('Due today')
  expect(attempts).toEqual([
    expect.objectContaining({ scheduled_date: '2026-12-21', mistakes: 3 }),
    expect.objectContaining({ scheduled_date: '2026-12-21', mistakes: 4 }),
  ])
})

it('keeps the newly selected page focused when a previous recitation finishes saving', async () => {
  setToday('2026-12-21')
  const first = buildBookPage()
  const next = buildBookPage({
    page: 3,
    first_aayah: [2, 6],
    last_aayah: [2, 16],
  })

  const pending = Promise.withResolvers<Response>()
  const read = http.get(endpoint, () => bookResponse([first, next]), {
    once: true,
  })

  server.use(
    read,
    http.post(completionsUrl, () => pending.promise),
    http.get(endpoint, () =>
      bookResponse([
        {
          ...first,
          completions: [
            {
              scheduled_date: '2026-12-21',
              completed_date: '2026-12-21',
              mistakes: 0,
            },
          ],
        },
        next,
      ]),
    ),
  )

  const { user } = openBook()
  await user.click(
    await screen.findByRole('button', { name: /Complete .*Page 2/ }),
  )

  await user.click(screen.getByText('This week'))
  await user.click(screen.getByText('Grid view'))
  await user.click(screen.getByRole('button', { name: 'Page 3' }))
  pending.resolve(new HttpResponse(null, { status: 201 }))

  expect(await screen.findByText('Completed · 0 mistakes')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Page 3', pressed: true }),
  ).toHaveFocus()
})

it('saves the earlier passage once when the reader taps twice', async () => {
  setToday('2026-12-29')
  const recent = buildBookPage({ start_date: '2026-12-28' })
  const earlier = buildBookPage()
  const pending = Promise.withResolvers<Response>()
  const attempts: unknown[] = []
  const saved: BookPage['completions'] = []
  server.use(
    http.get(endpoint, () =>
      bookResponse([recent, { ...earlier, completions: saved }]),
    ),
    http.post(completionsUrl, async ({ request }) => {
      const body = await request.json()
      attempts.push(body)
      saved.push(completion.parse(body))

      return pending.promise
    }),
  )

  const { user } = openBook()
  await openOverdue(user)
  const form = within(
    await screen.findByRole('form', { name: /scheduled 2026-12-21/ }),
  )

  await user.type(form.getByRole('spinbutton'), '0')
  await user.dblClick(form.getByRole('button', { name: /Complete/ }))

  expect(form.getByRole('button', { name: /Saving/ })).toBeDisabled()
  expect(form.getByRole('spinbutton')).toBeDisabled()
  expect(screen.getByRole('button', { name: 'New page' })).toBeDisabled()

  pending.resolve(new HttpResponse(null, { status: 201 }))

  expect(await screen.findByText('Completed · 0 mistakes')).toBeVisible()
  expect(screen.getByLabelText('Memorisation date')).toHaveValue(
    earlier.start_date,
  )
  expect(
    screen.getByRole('button', { name: 'Page 2', pressed: true }),
  ).toHaveFocus()
  expect(attempts).toEqual([
    expect.objectContaining({
      start_date: earlier.start_date,
      scheduled_date: '2026-12-21',
    }),
  ])
})
