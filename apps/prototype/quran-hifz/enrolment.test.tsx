import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../src/test-server'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import page291 from '../public/qul/p291.json'
import { chapters } from '../quran/quran-fixtures.test-data'
import { entry } from './enrolment'
import {
  account,
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

it('shows both pages when the server returns one enrolment per ordered request', async () => {
  const start_date = new Date().toLocaleDateString('sv-SE')
  const records = [
    {
      edition: 'qul-1421h',
      completions: [],
      page: 2,
      first_aayah: [2, 1],
      last_aayah: [2, 5],
      start_date,
    },
    {
      edition: 'qul-1421h',
      completions: [],
      page: 3,
      first_aayah: [2, 6],
      last_aayah: [2, 16],
      start_date,
    },
  ]

  server.use(
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      const offset = Number(query.get('offset'))

      if (
        query.get('user_id') !== `eq.${account}` ||
        query.get('order') !==
          'start_date.desc,page.asc,edition.asc,first_aayah.asc,last_aayah.asc' ||
        query.get('select') !==
          'edition,page,first_aayah,last_aayah,start_date,completions:prototype_hifz_completions(scheduled_date,completed_date,mistakes)' ||
        query.get('limit') !== '100' ||
        request.headers.get('prefer') !== 'count=exact' ||
        !records[offset]
      )
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json([records[offset]], {
        status: 206,
        headers: { 'Content-Range': `${offset}-${offset}/${records.length}` },
      })
    }),
  )

  openBook()

  expect(await screen.findByRole('button', { name: 'Page 2' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Page 3' })).toBeVisible()
})

it.each([
  { failure: 'repeats the first range', status: 206, range: '0-0/2' },
  { failure: 'omits the requested count', status: 200, range: undefined },
])(
  'shows a load error instead of a partial book when the server $failure',
  async ({ status, range }) => {
    const record = {
      edition: 'qul-1421h',
      completions: [],
      page: 2,
      first_aayah: [2, 1],
      last_aayah: [2, 5],
      start_date: new Date().toLocaleDateString('sv-SE'),
    }

    server.use(
      http.get(endpoint, () =>
        HttpResponse.json([record], {
          status,
          headers: range ? { 'Content-Range': range } : {},
        }),
      ),
    )

    openBook()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t open your book',
    )
    expect(
      screen.queryByRole('button', { name: 'Page 2' }),
    ).not.toBeInTheDocument()
  },
)

it('keeps the local Day 1 date when a QUL page saved in Tokyo reopens in Los Angeles', async () => {
  vi.stubEnv('TZ', 'Asia/Tokyo')
  vi.setSystemTime(new Date('2026-12-24T16:00:00Z'))
  onTestFinished(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  const records: unknown[] = []
  server.use(
    http.get(endpoint, () =>
      bookResponse(records.map((record) => buildBookPage(entry.parse(record)))),
    ),
    http.post(endpoint, async ({ request }) => {
      if (request.headers.get('authorization') !== 'Bearer learner-token')
        return new HttpResponse(null, { status: 401 })
      records.push(await request.json())
      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user, unmount } = openBook()
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByRole('spinbutton', { name: 'Page' }), '2')

  expect(await screen.findByText('QUL 1421H · Page 2 · 2:1–2:5')).toBeVisible()
  expect(screen.getByLabelText('First aayah')).toHaveValue('2:1')
  expect(screen.getByLabelText('Last aayah')).toHaveValue('2:5')

  await user.click(screen.getByRole('button', { name: 'Start today' }))
  await screen.findByText(/Day 1 · Memorisation/)

  expect(records).toEqual([
    {
      user_id: account,
      edition: 'qul-1421h',
      page: 2,
      first_aayah: [2, 1],
      last_aayah: [2, 5],
      start_date: '2026-12-25',
    },
  ])

  unmount()
  vi.stubEnv('TZ', 'America/Los_Angeles')
  openBook()

  expect(new Date().getDate()).toBe(24)
  expect(await screen.findByText('QUL 1421H · Page 2 · 2:1–2:5')).toBeVisible()
  expect(screen.getByText('Day 1 · Memorisation · 2026-12-25')).toBeVisible()
})

it('retries the edited passage with its original Start today date after midnight', async () => {
  vi.setSystemTime(new Date('2026-12-24T23:59:50'))
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const attempts: unknown[] = []
  server.use(
    http.get(endpoint, () => bookResponse([])),
    http.get(getQulAssetUrl('p291.json'), () => HttpResponse.json(page291)),
    http.get(`${backend}/functions/v1/quran-reader/v3/chapters`, () =>
      HttpResponse.json({
        items: [...chapters, { ...chapters[0], id: 17, verses: 111 }],
      }),
    ),
    http.post(endpoint, async ({ request }) => {
      attempts.push(await request.json())
      if (attempts.length === 1) return HttpResponse.error()
      return new HttpResponse(null, {
        status: request.headers
          .get('prefer')
          ?.includes('resolution=ignore-duplicates')
          ? 201
          : 409,
      })
    }),
  )

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByLabelText('Page'), '291')
  const first = await screen.findByLabelText('First aayah')
  const last = screen.getByLabelText('Last aayah')
  await user.clear(first)
  await user.type(first, '17:86')
  await user.clear(last)
  await user.type(last, '17:97')

  vi.setSystemTime(new Date('2026-12-25T00:01:00'))
  await user.click(screen.getByRole('button', { name: 'Start today' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/save/i)
  expect(first).toHaveValue('17:86')
  expect(last).toHaveValue('17:97')
  expect(first).toBeDisabled()
  expect(last).toBeDisabled()
  expect(screen.getByText('QUL 1421H · Page 291 · 17:87–17:96')).toBeVisible()

  vi.setSystemTime(new Date('2026-12-26T00:01:00'))
  await user.click(screen.getByRole('button', { name: 'Retry save' }))

  expect(
    await screen.findByRole('heading', {
      name: 'QUL 1421H · Page 291 · 17:86–17:97',
    }),
  ).toBeVisible()
  expect(attempts).toEqual([
    expect.objectContaining({
      page: 291,
      start_date: '2026-12-25',
      first_aayah: [17, 86],
      last_aayah: [17, 97],
    }),
    attempts[0],
  ])
})

it('describes invalid ranges on both aayah fields and blocks saving', async () => {
  const save = vi.fn(() => new HttpResponse(null, { status: 201 }))
  server.use(
    http.get(endpoint, () => bookResponse([])),
    http.post(endpoint, save),
    http.get(`${backend}/functions/v1/quran-reader/v3/chapters`, () =>
      HttpResponse.json({ items: chapters }),
    ),
  )

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByLabelText('Page'), '2')
  const first = await screen.findByLabelText('First aayah')
  const last = screen.getByLabelText('Last aayah')

  for (const [start, end] of [
    ['2:5', '2:1'],
    ['2:1', '2:287'],
    ['2:6', '2:7'],
    ['2:1', '2:1e2'],
  ] as const) {
    await user.clear(first)
    await user.type(first, start)
    await user.clear(last)
    await user.type(last, end)
    await user.click(screen.getByRole('button', { name: 'Start today' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid.*page 2/i)
    expect(first).toBeInvalid()
    expect(last).toBeInvalid()
    expect(first).toHaveAccessibleDescription(/valid range.*page 2/i)
    expect(last).toHaveAccessibleDescription(/valid range.*page 2/i)
  }

  expect(save).not.toHaveBeenCalled()
})

it('replaces the QUL boundaries and saves the selected Foundation edition without loading fonts', async () => {
  vi.stubEnv(
    'VITE_QURAN_COM_MUSHAF_HOSTED_URL',
    'https://edition.example.test/pages/1',
  )
  const saved: unknown[] = []
  server.use(
    http.get(endpoint, () => bookResponse([])),
    http.post(endpoint, async ({ request }) => {
      saved.push(await request.json())
      return new HttpResponse(null, { status: 201 })
    }),
    http.get('https://edition.example.test/pages/2', () =>
      HttpResponse.json({
        number: 2,
        fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
        lines: [
          {
            number: 3,
            tokens: [
              { kind: 'word', reference: '2:4:1', arabic: 'وَ', glyph: 'ﱁ' },
              { kind: 'word', reference: '2:6:1', arabic: 'إِنَّ', glyph: 'ﱂ' },
            ],
          },
        ],
      }),
    ),
  )

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByLabelText('Page'), '2')
  await screen.findByText('QUL 1421H · Page 2 · 2:1–2:5')
  await user.selectOptions(screen.getByLabelText('Mushaf source'), 'quran-com')

  expect(
    await screen.findByText('Quran Foundation 1441H · Page 2 · 2:4–2:6'),
  ).toBeVisible()
  expect(screen.getByLabelText('First aayah')).toHaveValue('2:4')
  expect(screen.getByLabelText('Last aayah')).toHaveValue('2:6')

  await user.click(screen.getByRole('button', { name: 'Start today' }))
  await screen.findByText(/Day 1 · Memorisation/)

  expect(saved).toEqual([
    expect.objectContaining({
      edition: 'foundation-1441h',
      page: 2,
      first_aayah: [2, 4],
      last_aayah: [2, 6],
    }),
  ])
})

it.each(['empty', 'populated'])(
  'focuses the new calendar entry after saving when the book is %s',
  async (book) => {
    const pending = Promise.withResolvers<Response>()
    const pages =
      book === 'empty'
        ? []
        : [buildBookPage({ page: 3, first_aayah: [2, 6], last_aayah: [2, 16] })]

    server.use(
      http.get(endpoint, () => bookResponse(pages)),
      http.post(endpoint, () => pending.promise),
    )

    const { user } = openBook()
    await user.click(await screen.findByRole('button', { name: 'New page' }))

    expect(screen.getByRole('heading', { name: 'New page' })).toHaveFocus()

    await user.type(screen.getByLabelText('Page'), '2')
    await user.click(await screen.findByRole('button', { name: 'Start today' }))

    expect(screen.getByLabelText('Page')).toBeDisabled()
    expect(screen.getByLabelText('Mushaf source')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Back to Today' })).toBeDisabled()

    pending.resolve(new HttpResponse(null, { status: 201 }))

    expect(
      await screen.findByRole('button', { name: 'Page 2', pressed: true }),
    ).toHaveFocus()
    expect(
      screen.getByRole('region', { name: 'Weekly calendar' }),
    ).toHaveTextContent('Memorisation')
  },
)

it('reopens an earlier week and distinguishes passages with different start dates', async () => {
  const earlier = buildBookPage({ start_date: '2026-10-31' })
  const later = buildBookPage({ start_date: '2026-11-01' })

  server.use(
    http.get(endpoint, () =>
      bookResponse([
        buildBookPage({ start_date: '2026-12-25' }),
        later,
        earlier,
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

it('explains invalid pages, clears old boundaries and returns focus when cancelled', async () => {
  server.use(http.get(endpoint, () => bookResponse([])))

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  const pageInput = screen.getByLabelText('Page')

  await user.type(pageInput, '2')
  await screen.findByLabelText('First aayah')
  await user.clear(pageInput)
  await user.type(pageInput, '605')

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a page from 1 to 604.',
  )
  expect(pageInput).toBeInvalid()
  expect(pageInput).toHaveAccessibleDescription('Enter a page from 1 to 604.')
  expect(screen.queryByLabelText('First aayah')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Start today' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Back to Today' }))

  expect(screen.getByRole('button', { name: 'New page' })).toHaveFocus()
})

it('shows Monday overdue and Tuesday due for the same passage with Wednesday still scheduled', async () => {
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

it('shows independent daily readings, next due dates and entry into 1–1 across the autumn clock change', async () => {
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

it('shows rest and reading days through 1–9, skips rest for the next due date and stops at the last interval', async () => {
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
