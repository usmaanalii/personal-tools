import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../src/test-server'
import page291 from '../public/qul-1405h/p291.json'
import pageTwo from '../public/qul/p2.json'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import { completion } from './enrolment'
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
import { scoreMarks } from './practice'

it('counts adjacent marks once per aayah and starts a new run after a correct word', () => {
  const result = scoreMarks([
    { ref: '2:2:4', kind: 'Peek' },
    { ref: '2:2:1', kind: 'Mistake' },
    { ref: '2:2:2', kind: 'Tashkeel' },
    { ref: '2:3:5', kind: 'Tashkeel' },
  ])

  expect(result).toMatchObject({ mistakes: 3, score: 3 })
})

it('adds only the strongest overlapping highlight in each run to the score', () => {
  const result = scoreMarks([
    { ref: '2:2:9', kind: 'Peek', history: 'Green' },
    { ref: '2:2:10', kind: 'Mistake', history: 'Red' },
    { ref: '2:2:12', kind: 'Tashkeel', history: 'Yellow' },
    { ref: '2:3:1', kind: 'Peek', history: 'Green' },
  ])

  expect(result).toMatchObject({ mistakes: 3, score: 4.75 })
})

const readings = `${backend}/rest/v1/prototype_hifz_completions`

it('asks for a full page screenshot without naming the edition', async () => {
  const page = buildBookPage({ edition: 'qul-1405h' })
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([page])))

  const { user } = openBook()
  await act(() => vi.dynamicImportSettled())

  const form = within(await screen.findByRole('form', { name: /scheduled/ }))

  expect(form.queryByRole('spinbutton')).toBeNull()

  await user.click(form.getByRole('button', { name: 'Add screenshot' }))

  expect(form.getByText(/full page/i)).toBeVisible()
  expect(form.queryByRole('button', { name: /Complete/ })).toBeNull()
  expect(form.queryByText(/QUL|1405H|Mushaf/i)).not.toBeInTheDocument()

  await user.click(form.getByText('Can’t use a screenshot?'))

  expect(form.getByRole('spinbutton')).toHaveFocus()
})

it('withholds confirmation during decoding and restores manual word entry after a broken image', async () => {
  const pending = Promise.withResolvers<ImageBitmap>()
  vi.stubGlobal('createImageBitmap', () => pending.promise)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const page = buildBookPage({ edition: 'qul-1405h' })
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([page])))

  const { user } = openBook()
  const form = within(await screen.findByRole('form', { name: /scheduled/ }))
  const file = new File(['broken'], 'page.png', { type: 'image/png' })

  await user.click(form.getByRole('button', { name: 'Add screenshot' }))
  await user.upload(form.getByLabelText('Screenshot'), file)

  expect(form.getByText('Checking screenshot…')).toBeVisible()
  expect(form.queryByRole('button', { name: /Complete/ })).toBeNull()
  expect(
    form.getByRole('button', { name: 'Can’t use a screenshot?' }),
  ).toBeEnabled()

  pending.reject(new Error('Unsupported image'))

  expect(await form.findByText(/Cannot read this image/)).toBeVisible()
  await user.click(form.getByText('Can’t use a screenshot?'))
  await user.click(form.getByText('Mark words'))
  await user.type(form.getByLabelText('Word reference'), '2:2:1')
  await user.click(form.getByRole('button', { name: 'Add mark' }))

  expect(form.getByText('Count 1 · Score 1')).toBeVisible()
  expect(form.getByRole('button', { name: /Complete/ })).toBeEnabled()
})

it('saves eight corrected events, shows two for 17:92 in history and limits practice to 17:90–95', async () => {
  const today = '2026-12-21'
  const page = buildBookPage({
    page: 291,
    edition: 'qul-1405h',
    first_aayah: [17, 90],
    last_aayah: [17, 95],
  })

  const saved: unknown[] = []
  setToday(today)
  server.use(
    http.get(getQulAssetUrl('p291.json'), () => HttpResponse.json(page291)),
    http.get(endpoint, () => bookResponse([{ ...page, completions: saved }])),
    http.post(readings, async ({ request }) => {
      saved.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user } = openBook()
  const form = within(await screen.findByRole('form', { name: /scheduled/ }))
  await user.click(form.getByText('Add screenshot'))
  await user.click(form.getByText('Can’t use a screenshot?'))
  await user.click(form.getByRole('button', { name: 'Mark words' }))

  for (const word of [
    '90:1',
    '91:4',
    '92:2',
    '92:3',
    '92:8',
    '93:2',
    '93:16',
    '94:7',
    '95:5',
  ]) {
    await user.type(form.getByLabelText('Word reference'), `17:${word}`)
    await user.click(form.getByRole('button', { name: 'Add mark' }))
  }

  expect(form.getAllByRole('heading').map((item) => item.textContent)).toEqual([
    '17:90 · 1 event',
    '17:91 · 1 event',
    '17:92 · 2 events',
    '17:93 · 2 events',
    '17:94 · 1 event',
    '17:95 · 1 event',
  ])
  expect(form.getByText('Count 8 · Score 8')).toBeVisible()
  expect(await form.findByText('وَقَالُواْ', { selector: 'mark' })).toBeVisible()

  await user.click(form.getByText('Edit mark 17:92:3'))
  await user.selectOptions(form.getByLabelText('Mark 17:92:3'), 'Peek')
  await user.selectOptions(form.getByLabelText('History 17:92:3'), 'Red')
  await user.selectOptions(
    form.getByLabelText('Grouping 17:92:3'),
    'Start event',
  )

  expect(form.getByText('17:92 · 3 events')).toBeVisible()
  expect(form.getByText('Count 9 · Score 10')).toBeVisible()
  expect(saved).toEqual([])

  await user.click(form.getByText('Edit mark 17:92:8'))
  await user.selectOptions(
    form.getByLabelText('Grouping 17:92:8'),
    'Join previous',
  )
  await user.click(form.getByRole('button', { name: /Complete/ }))

  await user.click(await screen.findByText('Score breakdown'))
  expect(screen.getByText(/Red ×2.*Score reached 3/)).toBeVisible()
  expect(screen.getByText('Count 8 · Score 9')).toBeVisible()
  expect(await screen.findByText('Practise 17:90–95')).toBeVisible()
  expect(screen.getByText('Previous aayah unavailable.')).toBeVisible()
  expect(screen.getByText('Following aayah unavailable.')).toBeVisible()
  expect(saved).toEqual([
    expect.objectContaining({
      mistakes: 8,
      marks: expect.arrayContaining([
        {
          ref: '17:92:3',
          kind: 'Peek',
          history: 'Red',
          grouping: 'Start event',
        },
        { ref: '17:92:8', kind: 'Mistake', grouping: 'Join previous' },
      ]),
    }),
  ])

  await user.click(screen.getByRole('button', { name: 'Mistake history' }))

  const history = within(screen.getByRole('dialog'))
  const corrected = within(history.getByRole('region', { name: '17:92' }))
  expect(corrected.getByText('2 events · 1 session')).toBeVisible()
  expect(corrected.getByText('2 events · Score 3')).toBeVisible()
  expect(
    corrected.getByText('17:92:3 · Peek · Tarteel history: Red'),
  ).toBeVisible()
  expect(history.getAllByRole('listitem')).toHaveLength(8)
  expect(history.queryByRole('img')).toBeNull()
})

it('keeps older readings and score details folded until requested', async () => {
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

  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()

  await user.click(await screen.findByText('Reading results'))

  expect(screen.queryByText('Count 1 · Score 1')).toBeNull()

  await user.click(screen.getByText('Earlier readings'))

  expect(await screen.findByText('Count 1 · Score 1')).toBeVisible()
  expect(screen.getByText(/Manual count · No extra practice/)).not.toBeVisible()

  await user.click(screen.getByText('Score breakdown'))

  expect(screen.getByText(/Manual count · No extra practice/)).toBeVisible()
})

it('shows unweighted manual scores and offers three same-day whole-passage repetitions only at three or more', async () => {
  const today = '2026-12-21'
  const pages = [0, 2, 3, 4].map((mistakes) =>
    buildBookPage({
      last_aayah: [2, mistakes + 1],
      completions: [{ scheduled_date: today, completed_date: today, mistakes }],
    }),
  )

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse(pages)))

  openBook()

  const results = within(
    await screen.findByRole('region', { name: 'Reading results' }),
  )

  expect(results.getByText('Count 0 · Score 0')).toBeVisible()
  expect(results.getByText('Count 2 · Score 2')).toBeVisible()
  expect(results.getAllByText('Manual count · No extra practice')).toHaveLength(
    2,
  )
  expect(results.getByText('Count 3 · Score 3')).toBeVisible()
  expect(results.getByText('Count 4 · Score 4')).toBeVisible()
  expect(results.getAllByText('Manual count · Score reached 3')).toHaveLength(2)
  expect(results.getByText('Practise the whole passage · 2:1–4')).toBeVisible()
  expect(results.getByText('Practise the whole passage · 2:1–5')).toBeVisible()
  expect(results.getAllByText(/Practise the whole passage/)).toHaveLength(2)
  expect(results.getAllByText('0 of 3 repetitions · By 21 Dec')).toHaveLength(2)
  expect(
    results.getAllByRole('button', { name: /Log repetition/ }),
  ).toHaveLength(2)
})

it('saves two recurring runs as two mistakes and suggests quarter 1 with the following aayah at score three', async () => {
  const today = '2026-12-21'
  const page = buildBookPage()
  const saved: unknown[] = []
  setToday(today)
  server.use(
    http.get(getQulAssetUrl('p2.json', 'qul'), () =>
      HttpResponse.json(pageTwo),
    ),
    http.get(endpoint, ({ request }) => {
      const selection = new URL(request.url).searchParams.get('select')

      return bookResponse([
        { ...page, completions: selection?.includes('marks') ? saved : [] },
      ])
    }),
    http.post(readings, async ({ request }) => {
      saved.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user } = openBook()
  const form = within(await screen.findByRole('form', { name: /scheduled/ }))

  await user.click(form.getByRole('button', { name: 'Mark words' }))
  const word = form.getByLabelText('Word reference')
  await user.type(word, '2:2:1')
  await user.selectOptions(form.getByLabelText('History'), 'Yellow')
  await user.click(form.getByRole('button', { name: 'Add mark' }))
  await user.type(word, '2:2:3')
  await user.selectOptions(form.getByLabelText('Mark'), 'Peek')
  await user.selectOptions(form.getByLabelText('History'), 'Yellow')
  await user.click(form.getByRole('button', { name: 'Add mark' }))
  await user.click(form.getByRole('button', { name: /Complete/ }))

  expect(await screen.findByText('Count 2 · Score 3')).toBeVisible()
  expect(await screen.findByText('Practise 2:1–3')).toBeVisible()
  expect(screen.getByText('Quarter 1 · Marks on 2:2')).toBeVisible()
  await user.click(screen.getByText('Score breakdown'))
  expect(
    screen.getByText('Yellow ×1.5 + Yellow ×1.5 · Score reached 3'),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: /Log repetition/ })).toBeVisible()
  expect(saved).toEqual([
    expect.objectContaining({
      mistakes: 2,
      marks: [
        { ref: '2:2:1', kind: 'Mistake', history: 'Yellow' },
        { ref: '2:2:3', kind: 'Peek', history: 'Yellow' },
      ],
    }),
  ])
})

it('confirms one repetition after a lost response and retry, then restores all three after reopening', async () => {
  setupPreviewFonts()
  server.use(http.get(getQulAssetUrl('p2.woff2'), () => HttpResponse.error()))
  const today = '2026-12-21'
  const page = buildBookPage()
  const attempts: unknown[] = []
  setToday(today)
  server.use(
    http.get(endpoint, ({ request }) => {
      const selection = new URL(request.url).searchParams.get('select')
      const repetitions = selection?.includes('repetitions')
        ? attempts.at(-1)
        : 0

      return bookResponse([
        {
          ...page,
          completions: [
            {
              scheduled_date: today,
              completed_date: today,
              mistakes: 3,
              repetitions: repetitions ?? 0,
            },
          ],
        },
      ])
    }),
    http.patch(readings, async ({ request }) => {
      const params = Object.fromEntries(new URL(request.url).searchParams)

      expect(request.headers.get('authorization')).toBe('Bearer learner-token')
      expect(params).toMatchObject({
        user_id: `eq.${account}`,
        edition: `eq.${page.edition}`,
        page: 'eq.2',
        first_aayah: 'eq.{2,1}',
        last_aayah: 'eq.{2,5}',
        start_date: `eq.${page.start_date}`,
        scheduled_date: `eq.${today}`,
      })

      const body = await request.json()
      expect(body).toEqual({ repetitions: expect.any(Number) })

      attempts.push(
        completion.pick({ repetitions: true }).parse(body).repetitions,
      )

      if (attempts.length === 1) return HttpResponse.error()

      return new HttpResponse(null, { status: 204 })
    }),
  )

  const { user, unmount } = openBook()
  const log = () => screen.findByRole('button', { name: /Log repetition/ })

  await user.click(await log())

  expect(await screen.findByRole('alert')).toHaveTextContent(
    /confirm this repetition/,
  )
  expect(screen.getByText(/0 of 3 repetitions/)).toBeVisible()

  await user.click(screen.getByRole('button', { name: /Retry repetition/ }))

  expect(await screen.findByText(/1 of 3 repetitions/)).toBeVisible()

  await user.click(screen.getByRole('button', { name: /Preview passage/ }))
  const preview = within(await screen.findByRole('dialog'))
  await user.click(preview.getByRole('button', { name: /Log repetition/ }))

  expect(await preview.findByText(/2 of 3 repetitions/)).toBeVisible()

  await user.keyboard('{Escape}')
  await user.click(await log())

  expect(
    await screen.findByText('3 of 3 repetitions · Practice complete'),
  ).toBeVisible()

  unmount()
  openBook()
  await user.click(await screen.findByText('Reading results'))

  expect(
    await screen.findByText('3 of 3 repetitions · Practice complete'),
  ).toBeVisible()
  expect(attempts).toEqual([1, 1, 2, 3])
  expect(screen.queryByRole('button', { name: /Log repetition/ })).toBeNull()
})

it('keeps one completed repetition and marks two incomplete after the next reading on the same day', async () => {
  const today = '2026-12-22'
  const earlier = {
    scheduled_date: '2026-12-21',
    completed_date: today,
    mistakes: 4,
    repetitions: 1,
  }
  const page = buildBookPage({ completions: [earlier] })

  setToday(today)
  server.use(
    http.get(endpoint, () => bookResponse([page]), { once: true }),
    http.post(readings, () => new HttpResponse(null, { status: 201 })),
    http.get(endpoint, () =>
      bookResponse([
        {
          ...page,
          completions: [
            { scheduled_date: today, completed_date: today, mistakes: 0 },
            earlier,
          ],
        },
      ]),
    ),
  )

  const { user } = openBook()

  expect(
    await screen.findByText('1 of 3 repetitions · By 22 Dec'),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: /Complete .*Page 2/ }))

  expect(
    await screen.findByText('1 of 3 repetitions · 2 incomplete'),
  ).toBeVisible()
  expect(screen.getByText('Next due · 23 Dec')).toBeVisible()
  expect(screen.queryByRole('button', { name: /Log repetition/ })).toBeNull()
})

it('allows a second day of practice, stops before the next scheduled read and expires after two days', async () => {
  const today = '2026-12-22'
  const reading = (date: string) => ({
    scheduled_date: date,
    completed_date: date,
    mistakes: 3,
    repetitions: 2,
  })
  const pages = [
    buildBookPage({
      start_date: '2026-12-05',
      completions: [reading('2026-12-20')],
    }),
    buildBookPage({
      start_date: '2026-12-12',
      completions: [reading('2026-12-20')],
    }),
    buildBookPage({
      start_date: '2026-11-27',
      completions: [reading('2026-12-19')],
    }),
  ]

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse(pages)))

  const { user } = openBook()

  const results = within(
    await screen.findByRole('region', { name: 'Reading results' }),
  )

  expect(results.getByText('2 of 3 repetitions · By 22 Dec')).toBeVisible()
  expect(
    results.getByRole('button', { name: /Log repetition/ }),
  ).toHaveAccessibleName(/started 2026-12-05/)
  await user.click(results.getByText('Earlier readings'))
  expect(
    await results.findAllByText('2 of 3 repetitions · 1 incomplete'),
  ).toHaveLength(2)
})

it('rejects words outside the passage and lets the reader remove a mark before returning to manual entry', async () => {
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))

  const { user } = openBook()
  const form = within(await screen.findByRole('form', { name: /scheduled/ }))

  await user.click(form.getByRole('button', { name: 'Mark words' }))
  const word = form.getByLabelText('Word reference')
  await user.type(word, '2:6:1')
  await user.click(form.getByRole('button', { name: 'Add mark' }))

  expect(form.getByRole('alert')).toHaveTextContent(/2:1–2:5/)
  expect(word).toHaveFocus()

  await user.clear(word)
  await user.type(word, '2:2:2')
  await user.selectOptions(form.getByLabelText('History'), 'Red')
  await user.click(form.getByRole('button', { name: 'Add mark' }))

  expect(form.getByText('Count 1 · Score 2')).toBeVisible()
  expect(form.queryByRole('alert')).toBeNull()

  await user.click(form.getByText('Edit mark 2:2:2'))
  await user.click(form.getByRole('button', { name: 'Remove 2:2:2' }))

  expect(form.getByText('Count 0 · Score 0')).toBeVisible()

  await user.click(form.getByRole('button', { name: 'Manual count' }))

  expect(form.getByRole('spinbutton', { name: /Mistakes/ })).toHaveFocus()
})
