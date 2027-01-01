import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../src/test-server'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import page291 from '../public/qul-1405h/p291.json'
import page121 from '../public/qul-1405h/p121.json'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { entry } from './enrolment'
import {
  account,
  backend,
  bookResponse,
  endpoint,
  openBook,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

it('defaults to QUL 1405H and reopens page 121 with its 5:77–5:82 range', async () => {
  const records: unknown[] = []
  server.use(
    http.get(`${import.meta.env.BASE_URL}qul-1405h/p121.json`, () =>
      HttpResponse.json(page121),
    ),
    http.get(endpoint, () =>
      bookResponse(records.map((record) => buildBookPage(entry.parse(record)))),
    ),
    http.post(endpoint, async ({ request }) => {
      records.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user, unmount } = openBook()
  const passage = 'Page 121 · 5:77–5:82'

  await user.click(await screen.findByRole('button', { name: 'New page' }))
  expect(screen.queryByLabelText('Mushaf source')).not.toBeInTheDocument()
  await user.click(screen.getByLabelText('Page'))
  await user.paste('121')
  await screen.findByText(passage)
  await user.click(screen.getByRole('button', { name: 'Start today' }))
  await screen.findByText(/Day 1 · Memorisation/)
  unmount()
  openBook()
  await user.click(await screen.findByText('This week'))

  expect(await screen.findByText(passage)).toBeVisible()
})

it('shows both enrolments when the book loads one at a time', async () => {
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
          'edition,page,first_aayah,last_aayah,start_date,standalone:prototype_hifz__repeats(recited_date,from_aayah,to_aayah,recorded_at,attempt_id,marks),completions:prototype_hifz_completions(recited_at,recited_timezone,recited_period,time_source,image_added_at,full_page,scheduled_date,completed_date,mistakes,marks,repetitions,recorded_at,repeats:prototype_hifz__repeats(recited_date,from_aayah,to_aayah,recorded_at,attempt_id,marks),salah:prototype_hifz__salah(recited_date,from_aayah,to_aayah,recorded_at))' ||
        query.get('standalone.scheduled_date') !== 'is.null' ||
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

  const { user } = openBook()
  await user.click(await screen.findByText('This week'))

  await user.click(screen.getByText('Grid view'))
  expect(await screen.findByRole('button', { name: 'Page 2' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Page 3' })).toBeVisible()
})

it('shows a book error when consecutive ranges repeat the same enrolment', async () => {
  const record = buildBookPage()

  server.use(
    http.get(endpoint, ({ request }) => {
      const offset = new URL(request.url).searchParams.get('offset')

      return HttpResponse.json([record], {
        status: 206,
        headers: { 'Content-Range': `${offset}-${offset}/2` },
      })
    }),
  )

  openBook()

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Couldn’t open your book',
  )
  expect(
    screen.queryByRole('button', { name: 'Page 2' }),
  ).not.toBeInTheDocument()
})

it.each([
  { failure: 'repeats the first range', status: 206, range: '0-0/2' },
  { failure: 'omits the requested count', status: 200, range: undefined },
])('shows a book error when the server $failure', async ({ status, range }) => {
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
})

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

  expect(await screen.findByText('Page 2 · 2:1–2:5')).toBeVisible()
  expect(
    screen.getByText('Memorise today · Friday 25 December 2026'),
  ).toBeVisible()
  expect(screen.getByLabelText('First aayah')).toHaveValue('2:1')
  expect(screen.getByLabelText('Last aayah')).toHaveValue('2:5')

  await user.click(screen.getByRole('button', { name: 'Start today' }))
  await screen.findByText(/Day 1 · Memorisation/)

  expect(records).toEqual([
    {
      user_id: account,
      edition: 'qul-1405h',
      page: 2,
      first_aayah: [2, 1],
      last_aayah: [2, 5],
      start_date: '2026-12-25',
    },
  ])

  unmount()
  vi.stubEnv('TZ', 'America/Los_Angeles')
  openBook()
  await user.click(await screen.findByText('This week'))

  expect(new Date().getDate()).toBe(24)
  expect(await screen.findByText('Page 2 · 2:1–2:5')).toBeVisible()
  expect(
    screen.getByText('Day 1 · Memorisation · Friday 25 December 2026'),
  ).toBeVisible()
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
  expect(screen.getByText('Page 291 · 17:87–17:96')).toBeVisible()

  vi.setSystemTime(new Date('2026-12-26T00:01:00'))
  await user.click(screen.getByRole('button', { name: 'Retry save' }))

  expect(
    await screen.findByRole('heading', {
      name: 'Page 291 · 17:86–17:97',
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

it('focuses the invalid range, blocks saving and clears feedback on edit', async () => {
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
    expect(first).toHaveFocus()
    expect(first).toBeInvalid()
    expect(last).toBeInvalid()
    expect(first).toHaveAccessibleDescription(/valid range.*page 2/i)
    expect(last).toHaveAccessibleDescription(/valid range.*page 2/i)

    await user.clear(last)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(first).toBeValid()
    expect(last).toBeValid()
  }

  expect(save).not.toHaveBeenCalled()
})

it('saves the Foundation account’s page with its own aayah range', async () => {
  vi.stubEnv(
    'VITE_MUSHAF_READER_HOSTED_URL',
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

  const { user } = openBook('foundation-1441h')
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByLabelText('Page'), '2')

  expect(await screen.findByText('Page 2 · 2:4–2:6')).toBeVisible()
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

it('selects the saved entry without taking focus from the page menu', async () => {
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(endpoint, () => bookResponse([])),
    http.post(endpoint, () => pending.promise),
  )

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByLabelText('Page'), '2')
  await user.click(await screen.findByRole('button', { name: 'Start today' }))
  const menu = screen.getByRole('button', { name: 'Page menu' })
  menu.focus()

  pending.resolve(new HttpResponse(null, { status: 201 }))

  expect(
    await screen.findByRole('heading', { name: 'Page 2 · 2:1–2:5' }),
  ).toBeVisible()
  expect(menu).toHaveFocus()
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
