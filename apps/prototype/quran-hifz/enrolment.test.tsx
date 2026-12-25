import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import App from '../src/app/app'
import { server } from '../src/test-server'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import pageTwo from '../public/qul/p2.json'
import page291 from '../public/qul/p291.json'
import { chapters } from '../quran/quran-fixtures.test-data'

const backend = 'https://book.example.test'
const endpoint = `${backend}/rest/v1/prototype_hifz_pages`
const account = '22600000-0000-4000-8000-000000000001'

function bookResponse(records: readonly unknown[]) {
  const count = records.length

  return HttpResponse.json(records, {
    headers: { 'Content-Range': count ? `0-${count - 1}/${count}` : '*/0' },
  })
}

function openBook() {
  vi.stubEnv('VITE_SUPABASE_URL', backend)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  window.history.replaceState({}, '', `${import.meta.env.BASE_URL}quran-hifz/`)
  onTestFinished(() => {
    vi.unstubAllEnvs()
    window.history.replaceState({}, '', '/')
  })

  server.use(
    http.get(getQulAssetUrl('p2.json'), () => HttpResponse.json(pageTwo)),
  )

  return {
    user: userEvent.setup(),
    ...render(
      <App
        auth={{
          observeSession(listener) {
            listener({
              status: 'authenticated',
              identity: { id: account, label: 'Learner' },
            })
            return () => {}
          },
          getAccountAccessToken: async () => 'learner-token',
          signIn: async () => {},
          signOut: async () => {},
        }}
      />,
    ),
  }
}

it('shows both pages when the server returns one enrolment per ordered request', async () => {
  const start_date = new Date().toLocaleDateString('sv-SE')
  const records = [
    {
      edition: 'qul-1421h',
      page: 2,
      first_aayah: [2, 1],
      last_aayah: [2, 5],
      start_date,
    },
    {
      edition: 'qul-1421h',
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
          'edition,page,first_aayah,last_aayah,start_date' ||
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

it('starts the full QUL page as Day 1 and restores its local memorisation date after reopening', async () => {
  const records: unknown[] = []
  server.use(
    http.get(endpoint, () => bookResponse(records)),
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

  const date = new Date().toLocaleDateString('sv-SE')
  expect(records).toEqual([
    {
      user_id: account,
      edition: 'qul-1421h',
      page: 2,
      first_aayah: [2, 1],
      last_aayah: [2, 5],
      start_date: date,
    },
  ])

  unmount()
  openBook()

  expect(await screen.findByText('QUL 1421H · Page 2 · 2:1–2:5')).toBeVisible()
  expect(screen.getByText(`Day 1 · Memorisation · ${date}`)).toBeVisible()
})

it('keeps crossover edits after a lost response and retries once with page 291 as the primary page', async () => {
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
  await user.click(screen.getByRole('button', { name: 'Start today' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/save/i)
  expect(first).toHaveValue('17:86')
  expect(last).toHaveValue('17:97')
  expect(screen.getByText('QUL 1421H · Page 291 · 17:87–17:96')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry save' }))

  expect(
    await screen.findByText('QUL 1421H · Page 291 · 17:86–17:97'),
  ).toBeVisible()
  expect(attempts).toEqual([
    expect.objectContaining({
      page: 291,
      first_aayah: [17, 86],
      last_aayah: [17, 97],
    }),
    attempts[0],
  ])
})

it('blocks reversed, nonexistent and unrelated passages before saving', async () => {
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

it('focuses New page, locks the pending save and returns focus to the calendar entry', async () => {
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(endpoint, () => bookResponse([])),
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
})

it('reopens an earlier week and distinguishes two passages on the same page', async () => {
  const stored = {
    edition: 'qul-1421h',
    page: 2,
    first_aayah: [2, 1],
    last_aayah: [2, 5],
    start_date: '2026-12-25',
  }
  server.use(
    http.get(endpoint, () =>
      bookResponse([
        stored,
        { ...stored, start_date: '2026-11-01' },
        { ...stored, start_date: '2026-11-01', first_aayah: [1, 7] },
      ]),
    ),
  )

  const { user } = openBook()
  await user.selectOptions(
    await screen.findByLabelText('Memorisation date'),
    '2026-11-01',
  )
  await user.click(
    screen.getByRole('button', { name: 'Page 2, QUL 1421H, 1:7–2:5' }),
  )

  expect(screen.getByText('QUL 1421H · Page 2 · 1:7–2:5')).toBeVisible()
  expect(screen.getByText('Day 1 · Memorisation · 2026-11-01')).toBeVisible()
})

it('explains invalid pages, clears old boundaries and returns focus when cancelled', async () => {
  server.use(http.get(endpoint, () => bookResponse([])))

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'New page' }))
  const page = screen.getByLabelText('Page')
  await user.type(page, '2')
  await screen.findByLabelText('First aayah')
  await user.clear(page)
  await user.type(page, '605')

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter a page from 1 to 604.',
  )
  expect(screen.queryByLabelText('First aayah')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Start today' })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Back to Today' }))

  expect(screen.getByRole('button', { name: 'New page' })).toHaveFocus()
})

it('shows independent daily readings, next due dates and entry into 1–1 across the autumn clock change', async () => {
  vi.setSystemTime(new Date('2026-10-25T12:00:00Z'))
  onTestFinished(() => {
    vi.useRealTimers()
  })

  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          edition: 'qul-1421h',
          page: 3,
          first_aayah: [2, 6],
          last_aayah: [2, 16],
          start_date: '2026-10-25',
        },
        {
          edition: 'qul-1421h',
          page: 2,
          first_aayah: [2, 1],
          last_aayah: [2, 5],
          start_date: '2026-10-24',
        },
      ]),
    ),
  )

  const { user } = openBook()

  expect(await screen.findByText('Next due · 2026-10-26')).toBeVisible()
  expect(screen.getByRole('cell', { name: 'Recite' })).toBeVisible()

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
  vi.setSystemTime(new Date('2026-04-02T12:00:00'))
  onTestFinished(() => {
    vi.useRealTimers()
  })

  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          edition: 'qul-1421h',
          page: 2,
          first_aayah: [2, 1],
          last_aayah: [2, 5],
          start_date: '2026-03-27',
        },
      ]),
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
  vi.setSystemTime(new Date('2026-03-08T12:00:00'))
  onTestFinished(() => {
    vi.useRealTimers()
  })

  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          edition: 'qul-1421h',
          page: 2,
          first_aayah: [2, 1],
          last_aayah: [2, 5],
          start_date: '2026-01-01',
        },
      ]),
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
