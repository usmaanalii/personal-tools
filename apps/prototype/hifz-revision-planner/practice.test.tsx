import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../src/test-server'
import page291 from '../public/qul-1405h/p291.json'
import pageTwo from '../public/qul/p2.json'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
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
import { countMarks } from './practice'

it('counts adjacent marks once per aayah and starts a new run after a correct word', () => {
  const result = countMarks([
    { ref: '2:2:4', kind: 'Peek' },
    { ref: '2:2:1', kind: 'Mistake' },
    { ref: '2:2:2', kind: 'Tashkeel' },
    { ref: '2:3:5', kind: 'Tashkeel' },
  ])

  expect(result).toMatchObject({ mistakes: 3 })
})

it('keeps each run at one mistake regardless of history colour', () => {
  const result = countMarks([
    { ref: '2:2:9', kind: 'Peek', history: 'Green' },
    { ref: '2:2:10', kind: 'Mistake', history: 'Red' },
    { ref: '2:2:12', kind: 'Tashkeel', history: 'Yellow' },
    { ref: '2:3:1', kind: 'Peek', history: 'Green' },
  ])

  expect(result).toMatchObject({ mistakes: 3 })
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

  expect(form.getByText(/full page/i)).toBeVisible()
  expect(form.queryByRole('button', { name: /Complete/ })).toBeNull()
  expect(form.queryByText(/QUL|1405H|Mushaf/i)).not.toBeInTheDocument()

  await user.click(form.getByText('Enter mistakes manually'))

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

  await user.upload(form.getByLabelText('Screenshot'), file)

  expect(form.getByText('Checking screenshot…')).toBeVisible()
  expect(form.queryByRole('button', { name: /Complete/ })).toBeNull()
  expect(
    form.getByRole('button', { name: 'Enter mistakes manually' }),
  ).toBeEnabled()

  pending.reject(new Error('Unsupported image'))

  expect(await form.findByText(/Cannot read this image/)).toBeVisible()
  await user.click(form.getByText('Enter mistakes manually'))
  await user.click(form.getByText('Mark words'))
  await user.type(form.getByLabelText('Word reference'), '2:2:1')
  await user.click(form.getByRole('button', { name: 'Add mark' }))

  expect(form.getByText('1 mistake')).toBeVisible()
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
  await user.click(form.getByText('Enter mistakes manually'))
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
  expect(form.getByText('8 mistakes')).toBeVisible()
  const highlight = await form.findByText('وَقَالُواْ', { selector: 'mark' })
  expect(highlight).toBeVisible()
  expect(highlight.closest('button')).toHaveAccessibleName(
    /وَقَالُواْ.*Edit Mistake 17:90:1/,
  )

  await user.click(form.getByText('Edit mark 17:92:3'))
  await user.selectOptions(form.getByLabelText('Mark 17:92:3'), 'Peek')
  await user.selectOptions(form.getByLabelText('History 17:92:3'), 'Red')
  await user.selectOptions(
    form.getByLabelText('Grouping 17:92:3'),
    'Start event',
  )

  expect(form.getByText('17:92 · 3 events')).toBeVisible()
  expect(form.getByText('9 mistakes')).toBeVisible()
  expect(saved).toEqual([])

  await user.click(form.getByText('Edit mark 17:92:8'))
  await user.selectOptions(
    form.getByLabelText('Grouping 17:92:8'),
    'Join previous',
  )
  await user.click(form.getByRole('button', { name: /Complete/ }))

  await user.click(await screen.findByText('Reading results'))
  await user.click(await screen.findByText('Details'))
  expect(screen.queryByText(/score/i)).toBeNull()
  expect(
    within(screen.getByRole('region', { name: 'Reading results' })).getByText(
      '8 mistakes',
    ),
  ).toBeVisible()
  expect(
    await screen.findByText('Suggested for salah · 17:90–95'),
  ).toBeVisible()
  expect(
    screen.getByText('Previous aayah outside this assignment.'),
  ).toBeVisible()
  expect(
    screen.getByText('Following aayah outside this assignment.'),
  ).toBeVisible()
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

  await user.click(screen.getByText('This week'))
  await user.click(screen.getByText('Grid view'))
  await user.click(screen.getByRole('button', { name: 'Mistake history' }))

  const history = within(screen.getByRole('dialog'))
  const corrected = within(history.getByRole('region', { name: '17:92' }))
  await user.click(corrected.getByText('Marked in 1 reading'))
  expect(corrected.getByText(/2 mistakes · Scheduled/)).toBeVisible()
  expect(
    corrected.getByText('17:92:3 · Peek · Tarteel history: Red'),
  ).toBeVisible()
  expect(history.getAllByRole('region')).toHaveLength(6)
  expect(history.queryByRole('img')).toBeNull()
})

it('keeps older readings folded until requested', async () => {
  setToday('2026-12-23')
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

  expect(
    within(screen.getByRole('region', { name: 'Reading results' })).queryByText(
      '1 mistake',
    ),
  ).toBeNull()

  await user.click(screen.getByText('Earlier readings'))

  expect(
    await within(
      screen.getByRole('region', { name: 'Reading results' }),
    ).findByText('1 mistake'),
  ).toBeVisible()
  expect(screen.queryByText(/score/i)).toBeNull()
})

it('uses only manual counts to suggest the whole assignment at three or more', async () => {
  const today = '2026-12-21'
  const pages = [0, 2, 3, 4].map((mistakes) =>
    buildBookPage({
      last_aayah: [2, mistakes + 1],
      completions: [{ scheduled_date: today, completed_date: today, mistakes }],
    }),
  )

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse(pages)))

  const { user } = openBook()

  const results = within(
    await screen.findByRole('region', { name: 'Reading results' }),
  )

  expect(results.getByText('0 mistakes')).toBeVisible()
  expect(results.getByText('2 mistakes')).toBeVisible()
  expect(results.getByText('3 mistakes')).toBeVisible()
  await user.click(results.getByText('3 mistakes'))
  expect(results.getByText('4 mistakes')).toBeVisible()
  await user.click(results.getByText('4 mistakes'))
  expect(
    results.getByText('Suggested for salah · Whole passage · 2:1–4'),
  ).toBeVisible()
  expect(
    results.getByText('Suggested for salah · Whole passage · 2:1–5'),
  ).toBeVisible()
  expect(
    results.getAllByText(/Suggested for salah · Whole passage/),
  ).toHaveLength(2)
  expect(results.queryByText(/repetitions|incomplete/i)).toBeNull()
  expect(
    results.getByRole('button', { name: /Recited in salah for 2:1–4/ }),
  ).toBeVisible()
  expect(
    results.getByRole('button', { name: /Recited in salah for 2:1–5/ }),
  ).toBeVisible()
})

it('saves two recurring runs as two mistakes without suggesting extra practice', async () => {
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
  await user.click(await screen.findByText('Reading results'))
  await user.click(await screen.findByText('Details'))

  expect(
    await within(
      await screen.findByRole('region', { name: 'Reading results' }),
    ).findByText('2 mistakes'),
  ).toBeVisible()
  expect(screen.queryByText(/Suggested for salah/)).toBeNull()
  expect(
    screen.getByRole('button', { name: /Repeated for 2:1–5/ }),
  ).toBeVisible()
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

it('shows the new local date on one salah entry logged after midnight, retried and reopened', async () => {
  setupPreviewFonts()
  const today = '2026-12-22'
  const scheduled = '2026-12-21'
  const page = buildBookPage()
  const reading = {
    scheduled_date: scheduled,
    completed_date: scheduled,
    mistakes: 3,
  }
  const path = `${backend}/rest/v1/prototype_hifz__salah`
  const saved = new Map<string, Record<string, unknown>>()
  const attempts: unknown[] = []
  setToday(scheduled)
  server.use(
    http.get(getQulAssetUrl('p2.woff2'), () => HttpResponse.error()),
    http.get(endpoint, ({ request }) => {
      const selection = new URL(request.url).searchParams.get('select')
      const salah = selection?.includes('salah:prototype_hifz__salah')
        ? [...saved.values()].map((row) => ({
            ...row,
            recorded_at: '2026-12-22T11:00:00Z',
          }))
        : []

      return bookResponse([{ ...page, completions: [{ ...reading, salah }] }])
    }),
    http.post(path, async ({ request }) => {
      const body = z.record(z.string(), z.unknown()).parse(await request.json())
      attempts.push(body)
      saved.set(JSON.stringify(body), body)

      if (attempts.length === 1) return HttpResponse.error()

      expect(request.headers.get('authorization')).toBe('Bearer learner-token')
      expect(request.headers.get('prefer')).toContain(
        'resolution=ignore-duplicates',
      )

      return new HttpResponse(null, { status: 201 })
    }),
    http.delete(path, ({ request }) => {
      expect(
        Object.fromEntries(new URL(request.url).searchParams),
      ).toMatchObject({
        user_id: `eq.${account}`,
        page: 'eq.2',
        edition: `eq.${page.edition}`,
        first_aayah: 'eq.{2,1}',
        last_aayah: 'eq.{2,5}',
        start_date: `eq.${page.start_date}`,
        from_aayah: 'eq.{2,1}',
        to_aayah: 'eq.{2,5}',
        recited_date: `eq.${today}`,
      })
      saved.clear()

      return new HttpResponse(null, { status: 204 })
    }),
  )

  const { user, unmount } = openBook()
  await user.click(
    await screen.findByRole('button', { name: /Preview passage/ }),
  )
  const preview = within(await screen.findByRole('dialog'))

  vi.setSystemTime(new Date(`${today}T00:01:00`))
  await user.click(preview.getByRole('button', { name: /Recited in salah/ }))

  expect(await preview.findByText(/Couldn’t confirm/)).toBeVisible()
  await user.click(preview.getByRole('button', { name: /Retry salah/ }))

  expect(await preview.findByText('Recited in salah · 22 Dec')).toBeVisible()
  expect(attempts).toHaveLength(2)
  expect(attempts[0]).toEqual({
    user_id: account,
    edition: page.edition,
    page: page.page,
    first_aayah: page.first_aayah,
    last_aayah: page.last_aayah,
    start_date: page.start_date,
    scheduled_date: scheduled,
    recited_date: today,
    from_aayah: page.first_aayah,
    to_aayah: page.last_aayah,
  })
  expect(attempts[1]).toEqual(attempts[0])
  unmount()

  const reopened = openBook()
  expect(await screen.findByText('Recited in salah · 22 Dec')).toBeVisible()
  await reopened.user.click(screen.getByRole('button', { name: /Undo/ }))

  expect(
    await screen.findByRole('button', { name: /Recited in salah/ }),
  ).toBeEnabled()
  expect(saved.size).toBe(0)
  expect(
    within(screen.getByRole('region', { name: 'Reading results' })).getByText(
      '3 mistakes',
    ),
  ).toBeVisible()
  expect(screen.queryByText(/repetitions|incomplete/i)).toBeNull()
})

it('offers a bounded salah passage for yesterday’s low count while older results stay folded', async () => {
  const today = '2026-12-23'
  const page = buildBookPage({
    first_aayah: [2, 2],
    completions: [
      {
        scheduled_date: '2026-12-21',
        completed_date: '2026-12-21',
        mistakes: 4,
        repetitions: 2,
      },
      {
        scheduled_date: '2026-12-22',
        completed_date: '2026-12-22',
        mistakes: 1,
      },
    ],
  })

  setToday(today)
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()

  await user.click(await screen.findByText('Reading results'))
  expect(
    within(screen.getByRole('region', { name: 'Reading results' })).getByText(
      '1 mistake',
    ),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: /Recited in salah/ })).toBeVisible()
  await user.click(screen.getByText('Change passage'))
  const first = screen.getByLabelText('First aayah')
  const last = screen.getByLabelText('Last aayah')

  await user.clear(first)
  await user.type(first, '2:1')

  expect(screen.getByRole('alert')).toHaveTextContent('2:2–5')
  expect(screen.queryByRole('button', { name: /Recited in salah/ })).toBeNull()

  await user.clear(first)
  await user.type(first, '2:3')
  await user.clear(last)
  await user.type(last, '2:4')

  expect(
    screen.getByRole('button', { name: /Recited in salah for 2:3–4/ }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Preview passage 2:3–4' }),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Whole passage' }))
  expect(
    screen.getByRole('button', { name: /Recited in salah for 2:2–5/ }),
  ).toBeVisible()
  await user.click(screen.getByText('Earlier readings'))

  expect(
    await within(
      screen.getByRole('region', { name: 'Reading results' }),
    ).findByText('4 mistakes'),
  ).toBeVisible()
  expect(screen.queryByText(/repetitions|incomplete/i)).toBeNull()
  expect(
    screen.getAllByRole('button', { name: /Recited in salah/ }),
  ).toHaveLength(1)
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

  expect(form.getByText('1 mistake')).toBeVisible()
  expect(form.queryByRole('alert')).toBeNull()

  await user.click(form.getByText('Edit mark 2:2:2'))
  await user.click(form.getByRole('button', { name: 'Remove 2:2:2' }))

  expect(form.getByText('0 mistakes')).toBeVisible()

  await user.click(form.getByRole('button', { name: 'Manual count' }))

  expect(form.getByRole('spinbutton', { name: /Mistakes/ })).toHaveFocus()
})
