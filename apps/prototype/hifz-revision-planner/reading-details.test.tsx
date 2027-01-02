import { fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi, onTestFinished } from 'vitest'
import { server } from '../src/test-server'
import pageThree from '../public/qul/p3.json'
import { getQulAssetUrl } from '../src/features/mushaf/mushaf.test-data'
import {
  account,
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'
import { completion } from './enrolment'

const day = '2026-12-21'
const read = {
  scheduled_date: day,
  completed_date: day,
  mistakes: 1,
  marks: [],
  salah: [],
  repeats: [],
}
const path = `${backend}/rest/v1/prototype_hifz_completions`

it('returns focus to the saved mistake’s Study questions with practice and the next page intact', async () => {
  setToday(day)
  const page = buildBookPage()
  const next = buildBookPage({
    page: 3,
    first_aayah: [2, 6],
    last_aayah: [2, 16],
  })

  const word = '2:2:1'
  server.use(
    http.get(getQulAssetUrl('p3.json', 'qul'), () =>
      HttpResponse.json(pageThree),
    ),
    http.get(endpoint, () => bookResponse([page, next])),
    http.post(path, async ({ request }) => {
      const saved = completion.parse(await request.json())

      server.use(
        http.get(endpoint, () =>
          bookResponse([{ ...page, completions: [saved] }, next]),
        ),
      )

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user } = openBook()
  const form = within(await screen.findByRole('form', { name: /Page 2 / }))

  await user.click(form.getByText('Mark words'))
  await user.type(form.getByLabelText('Word reference'), word)
  await user.click(form.getByRole('button', { name: 'Add mark' }))
  await user.click(form.getByRole('button', { name: /Complete/ }))
  await user.click(await screen.findByText('Reading results'))

  const result = within(await screen.findByRole('article', { name: /Page 2 / }))
  const questions = result.getByRole('button', {
    name: /Study questions.*1 draft/,
  })

  await user.click(questions)

  const review = within(screen.getByRole('dialog', { name: 'Study questions' }))
  expect(review.getByText(`${word} · Mistake`)).toBeVisible()
  expect(review.getByText('ما الكلمة رقم 1 في الآية 2؟')).toBeVisible()

  await user.click(review.getByRole('button', { name: 'Review later' }))

  expect(questions).toHaveFocus()
  await user.click(result.getByText('Details'))

  expect(result.getByText('Edit reading')).toBeVisible()
  expect(result.getByText('ذَٰلِكَ', { selector: 'mark' })).toBeVisible()
  expect(
    result.getByRole('button', { name: /^Recited in salah for/ }),
  ).toHaveAttribute('aria-pressed', 'false')
  expect(
    result.getByRole('button', { name: /^Repeated for .*× 0$/ }),
  ).toBeVisible()
  expect(screen.getByRole('form', { name: /Page 3 / })).toBeVisible()
})

it('keeps the other word prompt when a mark is removed from a saved reading', async () => {
  setToday(day)
  const page = buildBookPage({
    completions: [
      {
        ...read,
        mistakes: 2,
        marks: [
          { ref: '2:2:1', kind: 'Mistake' },
          { ref: '2:2:4', kind: 'Peek' },
        ],
      },
    ],
  })

  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.patch(path, async ({ request }) => {
      const changes = completion.partial().parse(await request.json())

      return HttpResponse.json([{ ...read, ...changes }])
    }),
  )

  const { user } = openBook()
  await user.click(await screen.findByText('Reading results'))
  await user.click(
    screen.getByRole('button', { name: /Study questions.*2 drafts/ }),
  )

  expect(screen.getByText('2:2:1 · Mistake')).toBeVisible()
  expect(screen.getByText('2:2:4 · Peek')).toBeVisible()

  await user.keyboard('{Escape}')
  await user.click(screen.getByText('Edit reading'))
  await user.click(screen.getByText('Edit mark 2:2:1'))
  await user.click(screen.getByRole('button', { name: 'Remove 2:2:1' }))
  await user.click(screen.getByText('Save changes'))
  await user.click(
    await screen.findByRole('button', { name: /Study questions.*1 draft/ }),
  )

  const review = within(screen.getByRole('dialog', { name: 'Study questions' }))
  expect(review.queryByText('2:2:1 · Mistake')).toBeNull()
  expect(review.getByText('2:2:4 · Peek')).toBeVisible()
  expect(review.getByText('ما الكلمة رقم 4 في الآية 2؟')).toBeVisible()
})

it.each([2, 0, null])(
  'omits Study questions for an unmarked reading with mistakes recorded as %s',
  async (mistakes) => {
    setToday(day)
    const page = buildBookPage({ completions: [{ ...read, mistakes }] })
    server.use(http.get(endpoint, () => bookResponse([page])))
    const { user } = openBook()

    await user.click(await screen.findByText('Reading results'))

    const result = within(screen.getByRole('article', { name: /Page 2 / }))
    expect(result.getByText('Edit reading')).toBeVisible()
    expect(result.queryByRole('button', { name: /Study questions/ })).toBeNull()
  },
)

it('stores actual recitation time independently from save time and corrects the same record', async () => {
  setToday(day)
  const page = buildBookPage()
  const saved: unknown[] = []
  let patch: unknown
  server.use(
    http.get(endpoint, () => bookResponse([{ ...page, completions: saved }])),
    http.post(path, async ({ request }) => {
      saved.push(await request.json())
      return new HttpResponse(null, { status: 201 })
    }),
    http.patch(path, async ({ request }) => {
      const params = Object.fromEntries(new URL(request.url).searchParams)
      expect(params).toEqual({
        page: 'eq.2',
        user_id: `eq.${account}`,
        edition: 'eq.qul-1421h',
        first_aayah: 'eq.{2,1}',
        last_aayah: 'eq.{2,5}',
        start_date: 'eq.2026-12-20',
        scheduled_date: `eq.${day}`,
      })
      patch = await request.json()
      return HttpResponse.json([
        { ...read, ...completion.partial().parse(patch) },
      ])
    }),
  )
  const { user } = openBook()
  const form = within(await screen.findByRole('form'))
  await user.type(form.getByRole('spinbutton'), '0')
  await user.click(form.getByText('Earlier'))
  fireEvent.change(form.getByLabelText('Time'), { target: { value: '07:15' } })
  await user.click(form.getByText('Use 07:15'))
  await user.click(form.getByRole('button', { name: /Complete/ }))
  expect(await screen.findByText('Page 2 saved · 0 mistakes')).toBeVisible()
  expect(screen.getByText('This week').closest('details')).not.toHaveAttribute(
    'open',
  )
  expect(
    screen.getByText('Reading results').closest('details'),
  ).not.toHaveAttribute('open')
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  expect(saved).toEqual([
    expect.objectContaining({
      mistakes: 0,
      recited_at: new Date(`${day}T07:15`).toISOString(),
      time_source: 'manual',
    }),
  ])
  const edit = within(screen.getByRole('form', { name: /Edit/ }))
  await user.click(edit.getByText('Change time'))
  await user.click(edit.getByRole('button', { name: 'Part of day' }))
  await user.selectOptions(edit.getByRole('combobox'), 'Morning')
  await user.click(edit.getByText('Use Morning'))
  await user.click(edit.getByText('Save changes'))
  expect(
    await within(screen.getByRole('dialog')).findByText(/21 Dec Morning/),
  ).toBeVisible()
  expect(patch).toMatchObject({
    mistakes: 0,
    recited_at: null,
    recited_period: 'Morning',
    time_source: 'approximate',
  })
  expect(saved).toHaveLength(1)
})

it('counts two repeats and undoes just the latest without removing salah', async () => {
  setToday('2026-12-25')
  const page = buildBookPage()
  const practice = {
    recited_date: '2026-12-25',
    from_aayah: page.first_aayah,
    to_aayah: page.last_aayah,
    recorded_at: '2026-12-25T09:00:00Z',
  }
  const url = `${backend}/rest/v1/prototype_hifz__repeats`
  let attempts: unknown[] = []

  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          ...page,
          completions: [{ ...read, salah: [practice], repeats: attempts }],
        },
      ]),
    ),
    http.post(url, async ({ request }) => {
      const body = await request.json()

      expect(body).toMatchObject({
        user_id: account,
        scheduled_date: day,
        recited_date: practice.recited_date,
      })
      attempts = [...attempts, Object.assign({}, body, practice)]

      return new HttpResponse(null, { status: 201 })
    }),
    http.delete(url, ({ request }) => {
      expect(new URL(request.url).searchParams.get('recited_date')).toBe(
        'eq.2026-12-25',
      )
      expect(attempts.at(-1)).toMatchObject({
        attempt_id: new URL(request.url).searchParams
          .get('attempt_id')
          ?.slice(3),
      })
      attempts = attempts.slice(0, -1)

      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = openBook()
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByText('Earlier readings'))
  await user.click(await screen.findByRole('button', { name: /^Repeated for/ }))
  expect(await screen.findByText('Repeated · 25 Dec')).toBeVisible()

  await user.click(screen.getByRole('button', { name: /^Repeated for/ }))

  expect(await screen.findByText('Repeated × 2')).toBeVisible()

  await user.click(screen.getByRole('button', { name: /Undo Repeated/ }))

  expect(await screen.findByText('Repeated × 1')).toBeVisible()
  expect(screen.getByText('Recited in salah · 25 Dec')).toBeVisible()
})

it('handles direct paste, clipboard denial and an unreadable replacement without discarding saved marks', async () => {
  setToday(day)
  const page = buildBookPage({ edition: 'qul-1405h' })
  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          ...page,
          completions: [
            { ...read, marks: [{ ref: '2:2:1', kind: 'Mistake' }] },
          ],
        },
      ]),
    ),
  )
  const { user } = openBook()
  const bitmap = vi.fn().mockRejectedValue(new Error('broken image'))
  vi.stubGlobal('createImageBitmap', bitmap)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  await user.click(await screen.findByText('Reading results'))
  await user.click(await screen.findByText('Details'))
  await user.click(screen.getByText('Edit reading'))
  const form = within(screen.getByRole('form', { name: /Edit/ }))
  await user.click(form.getByText('Change image'))
  await user.click(form.getByText('Paste image'))
  expect(await form.findByText(/Copy a PNG|Paste unavailable/)).toBeVisible()
  const file = new File(['broken'], 'page.png', { type: 'image/png' })
  fireEvent.paste(form.getByText('Paste image'), {
    clipboardData: { files: [file] },
  })
  expect(await form.findByText(/Cannot read this image/)).toBeVisible()
  expect(bitmap).toHaveBeenCalledWith(file)
  await user.click(form.getByText('Cancel change'))
  expect(form.getByText('Edit mark 2:2:1')).toBeVisible()
  await user.click(form.getByText('Cancel edit'))
  expect(screen.getByText('Edit reading')).toBeVisible()
})

it('keeps a draft in the queue and finds a surah by English name', async () => {
  setToday(day)
  const pages = [
    buildBookPage(),
    buildBookPage({ page: 3, first_aayah: [2, 6], last_aayah: [2, 16] }),
  ]
  server.use(http.get(endpoint, () => bookResponse(pages)))
  const { user } = openBook()
  await user.type(await screen.findByRole('spinbutton'), '3')
  await user.click(screen.getByText('Up next'))
  for (const number of [3, 2]) {
    expect(screen.getByText('Up next').closest('details')).toHaveAttribute(
      'open',
    )
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`Page ${number}.*21 Dec$`),
      }),
    )
  }
  expect(screen.getByRole('spinbutton')).toHaveValue(3)
  await user.click(screen.getByText('All pages'))
  const search = screen.getByRole('searchbox')
  await user.type(search, 'kahf')
  expect(screen.getByText('No matching pages.')).toBeVisible()
  await user.clear(search)
  await user.type(search, 'baqarah')
  expect(screen.getByRole('table', { name: 'Active pages' })).toBeVisible()
})

it('opens the next dated group and follows its page through the upcoming gaps', async () => {
  setToday(day)
  const page = buildBookPage({ completions: [read] })
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()
  const summary = await screen.findByText('Future readings')
  await user.click(summary)
  if (!summary.parentElement) throw new Error('Missing date groups')
  const future = within(summary.parentElement)
  const date = (await future.findByText(/Tue 22 Dec/)).closest('details')
  if (!date) throw new Error('Missing upcoming day')
  expect(date).toBeVisible()
  const surah = within(date).getByRole('group', { name: 'البقرة' })
  expect(
    within(surah).getByRole('button', { name: /Preview page 2,/ }),
  ).toBeVisible()
  await user.click(future.getByText('By page'))
  expect(future.getByLabelText('Change page')).toHaveDisplayValue(/Page 2/)
  expect(future.getByText('Tue 22 Dec')).toBeVisible()
  expect(future.getAllByText('1 day later')[0]).toBeVisible()
  fireEvent.change(future.getByLabelText('Go to date'), {
    target: { value: '2026-12-24' },
  })
  expect(future.getByText('In 3 days')).toBeVisible()
})

it('shows reading counts and holds back sparse time comparisons', async () => {
  setToday(day)
  const page = buildBookPage({
    completions: [{ ...read, full_page: true, recited_period: 'Morning' }],
  })
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()
  await user.click(await screen.findByText('Reading results'))
  const summary = screen.getByText('Mistakes by time of day')
  await user.click(summary)
  if (!summary.parentElement) throw new Error('Missing time comparison')
  const insights = within(summary.parentElement)
  expect(await insights.findByText('1 reading')).toBeVisible()
  expect(insights.getAllByText('Too few readings to compare')).toHaveLength(4)
  await user.click(insights.getByText('Same pages'))
  expect(insights.getByText(/At least five matched pages/)).toBeVisible()
})

it('separates catch-up readings from scheduled work and opens the completed reading', async () => {
  setToday('2026-12-22')
  const page = buildBookPage({
    completions: [{ ...read, completed_date: '2026-12-22' }],
  })
  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()
  const summary = await screen.findByText('Completed today')
  expect(screen.getByText('Scheduled · 0 of 1')).toBeVisible()
  expect(summary.closest('details')).not.toHaveAttribute('open')
  await user.click(summary)
  const section = summary.closest('details')
  if (!section) throw new Error('Missing completed readings')
  const row = within(section).getByRole('button', {
    name: /Page 2.*Due 21 Dec/i,
  })
  expect(await within(row).findByText('الٓمٓ')).toBeVisible()
  expect(row).toHaveTextContent('الٓمٓ …')
  await user.click(row)
  expect(
    within(await screen.findByRole('dialog')).getByText(/Due 21 Dec/),
  ).toBeVisible()
  await user.keyboard('{Escape}')
  expect(row).toHaveFocus()
})

it('waits for input before validating an earlier recitation', async () => {
  setToday(day)
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const { user } = openBook()
  const form = within(await screen.findByRole('form'))
  await user.click(form.getByText('Earlier'))
  expect(form.queryByText(/valid.*time/i)).not.toBeInTheDocument()
  await user.click(form.getByLabelText('Time'))
  await user.tab()
  expect(form.getByText('Enter a time.')).toBeVisible()
})

it('retains a count and word draft separately and asks before removing saved marks', async () => {
  setToday(day)
  const page = buildBookPage({
    completions: [{ ...read, marks: [{ ref: '2:2:1', kind: 'Peek' }] }],
  })
  const updates: unknown[] = []
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.patch(path, async ({ request }) => {
      updates.push(await request.json())
      return HttpResponse.json([{ ...read, mistakes: 0 }])
    }),
  )
  const { user } = openBook()
  const section = (await screen.findByText('Completed today')).closest(
    'details',
  )
  if (!section) throw new Error('Missing completed readings')
  expect(section).toHaveAttribute('open')
  await user.click(
    within(section).getByRole('button', { name: /Page 2.*1 mistake/ }),
  )
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByText('Edit reading'))
  await user.click(dialog.getByText('Manual count'))
  const count = dialog.getByRole('spinbutton')
  await user.clear(count)
  await user.type(count, '0')
  await user.click(dialog.getByText('Mark words'))
  expect(dialog.getByText('Edit mark 2:2:1')).toBeVisible()
  await user.click(dialog.getByText('Manual count'))
  expect(dialog.getByRole('spinbutton')).toHaveValue(0)
  await user.click(dialog.getByText('Save changes'))
  expect(updates).toEqual([])
  await user.click(dialog.getByText('Cancel'))
  await user.click(dialog.getByText('Save changes'))
  await user.click(dialog.getByText('Remove marks and save'))
  expect(await dialog.findByText('Edit reading')).toBeVisible()
  expect(updates).toEqual([
    expect.objectContaining({ marks: [], mistakes: 0, image_added_at: null }),
  ])
})

it('opens the oldest missed reading from page details, keeping the next date distinct', async () => {
  setToday('2026-12-23')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const { user } = openBook()
  await user.click(await screen.findByText('All pages'))
  await user.click(screen.getByRole('button', { name: /Page 2.*Overdue/ }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Next due · 23 Dec')).toBeVisible()
  await user.click(dialog.getByText('Read overdue · 21 Dec'))
  const form = within(
    await screen.findByRole('form', { name: /scheduled 2026-12-21/ }),
  )
  await user.click(form.getByText('Earlier'))
  fireEvent.change(form.getByLabelText('Recited on'), {
    target: { value: '2026-12-22' },
  })
  await user.click(form.getByText('Use 22 Dec without a time'))
  expect(form.getByText('Recited on Tue 22 Dec · Time unknown')).toBeVisible()
  await user.click(form.getByText('Earlier'))
  fireEvent.change(form.getByLabelText('Time'), { target: { value: '09:15' } })
  await user.click(form.getByText('Use 09:15'))
  await user.click(form.getByText('Clear time'))
  expect(form.getByText('Recited on Tue 22 Dec · Time unknown')).toBeVisible()
})
