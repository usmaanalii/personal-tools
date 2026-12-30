import { fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi, onTestFinished } from 'vitest'
import { server } from '../src/test-server'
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
  await user.click(await screen.findByText('Edit reading'))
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
  expect(await screen.findByText(/21 Dec Morning/)).toBeVisible()
  expect(patch).toMatchObject({
    mistakes: 0,
    recited_at: null,
    recited_period: 'Morning',
    time_source: 'approximate',
  })
  expect(saved).toHaveLength(1)
})

it('logs and undoes a repeat several days into a gap without removing salah', async () => {
  setToday('2026-12-25')
  const page = buildBookPage()
  const practice = {
    recited_date: '2026-12-25',
    from_aayah: page.first_aayah,
    to_aayah: page.last_aayah,
    recorded_at: '2026-12-25T09:00:00Z',
  }
  const url = `${backend}/rest/v1/prototype_hifz__repeats`
  let repeated = false
  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          ...page,
          completions: [
            { ...read, salah: [practice], repeats: repeated ? [practice] : [] },
          ],
        },
      ]),
    ),
    http.post(url, async ({ request }) => {
      expect(await request.json()).toMatchObject({
        user_id: account,
        scheduled_date: day,
        recited_date: practice.recited_date,
      })
      repeated = true
      return new HttpResponse(null, { status: 201 })
    }),
    http.delete(url, ({ request }) => {
      expect(new URL(request.url).searchParams.get('recited_date')).toBe(
        'eq.2026-12-25',
      )
      repeated = false
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = openBook()
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByText('Earlier readings'))
  await user.click(await screen.findByRole('button', { name: /^Repeated for/ }))
  expect(await screen.findByText('Repeated · 25 Dec')).toBeVisible()
  await user.click(screen.getByRole('button', { name: /Undo Repeated/ }))
  expect(
    await screen.findByRole('button', { name: /^Repeated for/ }),
  ).toHaveAttribute('aria-pressed', 'false')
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
  for (const number of [3, 2]) {
    await user.click(screen.getByText('Up next'))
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
  expect(within(date).getByRole('group', { name: 'البقرة' })).toHaveTextContent(
    'Page 2',
  )
  await user.click(future.getByText('By page'))
  expect(future.getByLabelText('Change page')).toHaveDisplayValue(/Page 2/)
  expect(future.getByText('Tue 22 Dec')).toBeVisible()
  expect(future.getAllByText('1 day later')[0]).toBeVisible()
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
