import { act, renderHook, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import { completion, type Reading } from './enrolment'
import {
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'
import { useRevisionClock } from './revision-deadline'

function resume(time: string) {
  vi.setSystemTime(new Date(time))
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
}

it('keeps Monday open past midnight and saves the actual Tuesday time against Monday', async () => {
  setToday('2026-12-21')
  const completions: Reading[] = []
  server.use(
    http.get(endpoint, () => bookResponse([buildBookPage({ completions })])),
    http.post(
      `${backend}/rest/v1/prototype_hifz_completions`,
      async ({ request }) => {
        completions.push(completion.parse(await request.json()))
        return new HttpResponse(null, { status: 201 })
      },
    ),
  )
  const { user } = openBook()
  await screen.findByRole('form', { name: /scheduled 2026-12-21/ })
  resume('2026-12-22T01:00:00')
  expect(screen.getByText('Mon 21 Dec 2026')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Just now' }))
  await user.click(screen.getByRole('button', { name: /Complete Page 2/ }))
  expect(await screen.findByText('Scheduled · 1 of 1')).toBeVisible()
  expect(screen.getByText('Completed today')).toBeVisible()
  expect(completions[0]).toMatchObject({
    scheduled_date: '2026-12-21',
    completed_date: '2026-12-22',
    recited_at: new Date('2026-12-22T01:00:00').toISOString(),
  })
  resume('2026-12-22T06:00:00')
  expect(
    screen.getByRole('form', { name: /scheduled 2026-12-22/ }),
  ).toBeVisible()
  expect(screen.queryByText('Completed today')).toBeNull()
})

it('moves an unfinished reading to overdue at the cutoff and keeps its draft', async () => {
  setToday('2026-12-21')
  vi.setSystemTime(new Date('2026-12-22T05:59:59'))
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const { user } = openBook()
  await user.type(await screen.findByRole('spinbutton'), '2')
  await user.click(screen.getByText('This week'))
  await user.click(screen.getByText('Grid view'))
  expect(screen.getByRole('cell', { name: 'Due today' })).toBeVisible()
  expect(screen.queryByRole('cell', { name: 'Overdue' })).toBeNull()
  resume('2026-12-22T06:00:00')
  expect(screen.getByRole('cell', { name: 'Overdue' })).toBeVisible()
  expect(screen.getByRole('spinbutton')).toHaveValue(2)
  expect(screen.getByRole('columnheader', { name: '22 Dec' })).toHaveAttribute(
    'aria-current',
    'date',
  )
})

it('keeps the fallback deadline when location is unavailable', async () => {
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const { user } = openBook()
  const deadline = await screen.findByRole('button', {
    name: 'Sunrise settings, due by Tue 6:00 am',
    expanded: false,
  })
  expect(deadline.textContent).toBe('')
  expect(screen.queryByText(/Due by Tue/)).toBeNull()
  await user.click(deadline)
  await user.click(
    screen.getByRole('button', { name: 'Use location for sunrise' }),
  )
  expect(await screen.findByText(/Location unavailable/)).toBeVisible()
  expect(screen.getByText('Due by Tue 6:00 am')).toBeVisible()
  await user.click(deadline)
  expect(deadline).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByText(/Due by Tue/)).toBeNull()
})

it('updates an open book at the cutoff without a focus event', () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  try {
    vi.setSystemTime(new Date('2026-12-21T23:59:59'))
    const { result, unmount } = renderHook(useRevisionClock)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current.local).toBe('2026-12-22')
    expect(result.current.today).toBe('2026-12-21')
    act(() => {
      vi.advanceTimersByTime(6 * 3600000)
    })
    expect(result.current.today).toBe('2026-12-22')
    unmount()
  } finally {
    vi.useRealTimers()
  }
})
