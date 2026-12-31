import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'
import { completion, type Reading } from './enrolment'

it('restores open and closed section choices on reopening this tab’s book for the same account', async () => {
  setToday('2026-12-21')
  server.use(http.get(endpoint, () => bookResponse([buildBookPage()])))
  const book = openBook()
  await book.user.click(await screen.findByText('Today'))
  await book.user.click(screen.getByText('Tomorrow'))
  await book.user.click(screen.getByText('This week'))
  await book.user.click(screen.getByText('Grid view'))
  await book.user.click(screen.getByText('Future readings'))
  expect(await screen.findByLabelText('Go to date')).toBeVisible()
  book.unmount()
  const next = openBook()
  expect(
    (await screen.findByText('Today')).closest('details'),
  ).not.toHaveAttribute('open')
  expect(screen.getByText('Tomorrow').closest('details')).toHaveAttribute(
    'open',
  )
  expect(screen.getByRole('region', { name: 'Weekly calendar' })).toBeVisible()
  expect(screen.getByLabelText('Go to date')).toBeVisible()
  next.switchAccount('22600000-0000-4000-8000-000000000002', 'other-token')
  expect(await screen.findByRole('form')).toBeVisible()
  expect(screen.getByText('Tomorrow').closest('details')).not.toHaveAttribute(
    'open',
  )
})

it('keeps a closed Completed today list closed when the last reading is saved', async () => {
  setToday('2026-12-22')
  const readings: Reading[] = [
    { scheduled_date: '2026-12-21', completed_date: '2026-12-22', mistakes: 0 },
  ]
  server.use(
    http.get(endpoint, () =>
      bookResponse([buildBookPage({ completions: readings })]),
    ),
    http.post(
      `${backend}/rest/v1/prototype_hifz_completions`,
      async ({ request }) => {
        readings.push(completion.parse(await request.json()))
        return new HttpResponse(null, { status: 201 })
      },
    ),
  )
  const { user } = openBook()
  const summary = await screen.findByText('Completed today')
  await user.click(summary)
  await user.click(summary)
  await user.click(screen.getByRole('button', { name: /Complete Page 2/ }))
  expect(await screen.findByText('No outstanding recitations.')).toBeVisible()
  expect(summary.closest('summary')).toHaveTextContent('2 readings')
  expect(summary.closest('details')).not.toHaveAttribute('open')
})
