import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '@prototype/src/test-server'
import {
  bookResponse,
  backend,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from '../test-utils/book'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import { buildBookPage } from '../test-utils/book-page'
import pageTwo from '@prototype/public/qul-1405h/p2.json'

it('shows linked repeats on a completed day and today’s practice on today alone, leaving overdue and future pages blank', async () => {
  setToday('2026-12-23')
  const monday = '2026-12-21'
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: monday,
        completed_date: monday,
        mistakes: 0,
        repeats: [monday, monday, '2026-12-23'].map((recited_date) => ({
          recited_date,
          recorded_at: `${recited_date}T13:00:00Z`,
          from_aayah: [2, 2],
          to_aayah: [2, 3],
        })),
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook()

  await user.click(await screen.findByText('This week'))

  async function pageOn(label: string) {
    const heading = screen.getByText(label)
    const day = heading.closest('details')

    if (!day) throw new Error('Missing day')
    if (!day.open) await user.click(heading)

    return within(day).getByRole('button', { name: /Preview page 2/ })
  }

  expect(await pageOn('Mon 21 Dec')).toHaveTextContent('×3')
  expect(await pageOn('Tue 22 Dec')).toHaveTextContent(/^2$/)
  expect(await pageOn('Wed 23 Dec')).toHaveTextContent('×1')
  expect(await pageOn('Thu 24 Dec')).toHaveTextContent(/^2$/)
})

it('compares a finished practice with the selected day even when a newer reading exists', async () => {
  setupPreviewFonts()
  setToday('2026-12-22')
  const first = '2026-12-21'
  const latest = '2026-12-22'
  const page = buildBookPage({
    edition: 'qul-1405h',
    completions: [
      { scheduled_date: first, completed_date: first, mistakes: 2 },
      { scheduled_date: latest, completed_date: latest, mistakes: 0 },
    ],
  })

  const attempts: unknown[] = []
  server.use(
    http.get(endpoint, () =>
      bookResponse([
        {
          ...page,
          completions: page.completions.map((read) => ({
            ...read,
            repeats: read.scheduled_date === first ? attempts : [],
          })),
        },
      ]),
    ),
    http.post(
      `${backend}/rest/v1/prototype_hifz__repeats`,
      async ({ request }) => {
        const attempt = await request.json()

        if (!attempt || typeof attempt !== 'object') return HttpResponse.error()

        attempts.push({ ...attempt, recorded_at: new Date().toISOString() })

        return new HttpResponse(null, { status: 201 })
      },
    ),
  )

  const { user } = openBook(page.edition)
  server.use(
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
  )

  await user.click(await screen.findByText('This week'))
  const monday = screen.getByText('Mon 21 Dec')
  await user.click(monday)
  const day = monday.closest('details')

  if (!day) throw new Error('Missing Monday')

  await user.click(within(day).getByRole('button', { name: /Preview page 2,/ }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByRole('heading', { name: 'Page 2 البقرة' })).toBeVisible()
  expect(dialog.getByText(/Mon 21 Dec · 2 mistakes/)).toBeVisible()
  expect(
    await dialog.findByRole('button', { name: /Whole page.*الٓمٓ.*ٱلۡمُفۡلِحُونَ/ }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(dialog.queryByRole('region', { name: 'Page 2' })).toBeNull()

  await user.click(dialog.getByRole('button', { name: /View on page/ }))
  expect(await dialog.findByRole('region', { name: 'Page 2' })).toBeVisible()
  await user.click(
    await dialog.findByRole('button', { name: 'Practise 2:1–5' }),
  )
  await user.click(dialog.getByRole('button', { name: 'Practise manually' }))
  await user.click(dialog.getByRole('button', { name: 'Finish' }))

  expect(attempts).toMatchObject([{ scheduled_date: first }])
  expect(await dialog.findByText('Reading · 2 mistakes')).toBeVisible()
})

it('groups completed pages with their mistake counts and opens reading details through the preview', async () => {
  const date = '2026-12-21'
  setupPreviewFonts()
  setToday(date)
  const read = { scheduled_date: date, completed_date: date }
  const pages = [
    buildBookPage({ completions: [{ ...read, mistakes: 0 }] }),
    buildBookPage({
      page: 3,
      first_aayah: [2, 6],
      last_aayah: [2, 16],
      completions: [{ ...read, mistakes: null }],
    }),
  ]

  server.use(http.get(endpoint, () => bookResponse(pages)))
  const { user } = openBook('qul-1405h')
  server.use(http.get(getQulAssetUrl('p2.woff2'), buildFontResponse))

  await user.click(await screen.findByText('This week'))

  const day = screen.getByText('Mon 21 Dec').closest('details')

  if (!day) throw new Error('Missing Monday')

  const group = within(within(day).getByRole('group', { name: 'البقرة' }))
  expect(group.getByText('Mistakes')).toBeVisible()
  expect(group.getByText('—')).toBeVisible()
  expect(group.getByText('0')).toBeVisible()
  expect(screen.queryByText('× = recitations')).toBeNull()

  await user.click(group.getByRole('button', { name: /Preview page 2,/ }))
  await user.click(
    await screen.findByRole('button', { name: /Reading details/ }),
  )

  const details = within(
    await screen.findByRole('dialog', { name: /Page 2 ·/ }),
  )
  expect(details.getByText(/21 Dec.*0 mistakes/)).toBeVisible()
})
