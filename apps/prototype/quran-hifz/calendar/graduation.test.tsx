import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '@prototype/src/test-server'
import { completion } from '../enrolment'
import {
  backend,
  bookResponse,
  endpoint,
  openBook,
  setToday,
} from '../test-utils/book'
import { buildBookPage } from '../test-utils/book-page'

const completionsUrl = `${backend}/rest/v1/prototype_hifz_completions`

function mockFinalSave(response: Response) {
  const page = buildBookPage({ start_date: '2026-01-01' })

  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.post(
      completionsUrl,
      async ({ request }) => {
        const saved = completion.parse(await request.json())

        server.use(
          http.get(endpoint, () =>
            bookResponse([{ ...page, completions: [saved] }]),
          ),
        )

        return response
      },
      { once: true },
    ),
  )
}

it('returns focus to Today and shows one graduation after retrying a lost final save', async () => {
  setToday('2026-03-18')
  server.use(
    http.post(completionsUrl, ({ request }) => {
      if (request.headers.get('prefer') !== 'resolution=ignore-duplicates')
        return new HttpResponse(null, { status: 409 })

      return new HttpResponse(null, { status: 201 })
    }),
  )

  mockFinalSave(HttpResponse.error())
  const { user } = openBook()

  await user.click(
    await screen.findByRole('button', {
      name: /Complete .*scheduled 2026-03-13/,
    }),
  )

  const retry = await screen.findByRole('button', { name: /Retry save/ })
  expect(screen.getByRole('region', { name: 'Weekly calendar' })).toBeVisible()

  await user.click(retry)

  expect(await screen.findByText('Graduated · 2026-03-18')).toBeVisible()
  expect(screen.getByRole('heading', { name: 'Today' })).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Progression' }))

  const archive = within(screen.getByRole('region', { name: 'Graduated' }))
  expect(archive.getByText('Graduated · 2026-03-18')).toBeVisible()
  expect(screen.queryByRole('table', { name: 'Page progression' })).toBeNull()
})

it('shows one dated graduate with its history after reopening and keeps an unfinished passage active', async () => {
  setToday('2026-03-21')
  const startDate = '2026-01-01'
  const graduated = buildBookPage({
    start_date: startDate,
    completions: [
      {
        scheduled_date: '2026-03-13',
        completed_date: '2026-03-19',
        mistakes: 0,
      },
      {
        scheduled_date: '2026-03-03',
        completed_date: '2026-03-20',
        mistakes: 2,
      },
    ],
  })

  const overdue = buildBookPage({
    start_date: startDate,
    page: 3,
    first_aayah: [2, 6],
    last_aayah: [2, 16],
  })

  server.use(http.get(endpoint, () => bookResponse([graduated, overdue])))
  const book = openBook()

  await book.user.click(
    await screen.findByRole('button', { name: 'Progression' }),
  )

  expect(await screen.findByText('Graduated')).toBeVisible()

  book.unmount()

  const { user } = openBook()
  await user.click(await screen.findByRole('button', { name: 'Progression' }))

  const active = within(screen.getByRole('table', { name: 'Page progression' }))
  expect(
    active.getByRole('cell', { name: /Page 3, 1–9, Overdue/ }),
  ).toBeVisible()
  expect(active.queryByRole('button', { name: 'Page 2' })).toBeNull()

  const archive = within(screen.getByRole('region', { name: 'Graduated' }))
  expect(archive.getByText('Page 2 · 2:1–2:5')).toBeVisible()
  expect(archive.getByText('Started · 2026-01-01')).toBeVisible()
  expect(archive.getByText('Graduated · 2026-03-19')).toBeVisible()

  await user.click(archive.getByRole('button', { name: 'Mistake history' }))

  const history = within(screen.getByRole('dialog'))
  expect(
    history.getByRole('article', { name: 'Scheduled 2026-03-03' }),
  ).toHaveTextContent('Manual count 2')
  expect(
    history.getByRole('article', { name: 'Scheduled 2026-03-13' }),
  ).toHaveTextContent('Manual count 0')
})

it('moves a weak final reading out of the calendar but keeps missed readings and practice available', async () => {
  setToday('2026-03-13')
  mockFinalSave(new HttpResponse(null, { status: 201 }))
  const { user } = openBook()
  const final = within(
    await screen.findByRole('form', { name: /scheduled 2026-03-13/ }),
  )

  expect(screen.getByRole('region', { name: 'Weekly calendar' })).toBeVisible()

  await user.type(final.getByRole('spinbutton'), '4')
  await user.click(final.getByRole('button', { name: /Complete/ }))

  expect(await screen.findByText('Graduated · 2026-03-13')).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Weekly calendar' })).toBeNull()
  expect(
    screen.getByRole('button', { name: /Complete .*scheduled 2026-03-03/ }),
  ).toBeEnabled()
  expect(
    screen.getByRole('button', {
      name: /Log repetition .*scheduled 2026-03-13/,
    }),
  ).toBeEnabled()
})
