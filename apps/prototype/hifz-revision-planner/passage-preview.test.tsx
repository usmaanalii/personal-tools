import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import pageTwo from '../public/qul-1405h/p2.json'
import pageThree from '../public/qul-1405h/p3.json'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  bookResponse,
  endpoint,
  openBook,
  setToday,
  setupPreviewFonts,
} from './test-utils/book'
import { buildBookPage } from './test-utils/book-page'

it('offers the whole assignment for salah when the preferred edition lacks its last aayah', async () => {
  setupPreviewFonts()
  const today = '2026-12-21'
  setToday(today)
  const page = buildBookPage({
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 3,
        repetitions: 1,
      },
    ],
  })

  server.use(http.get(endpoint, () => bookResponse([page])))
  const { user } = openBook('qul-1405h')
  server.use(
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({
        ...pageTwo,
        lines: pageTwo.lines.slice(0, -2),
        fontIntegrity,
      }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
  )

  await user.click(
    await screen.findByRole('button', { name: 'Preview passage 2:1–5' }),
  )
  const dialog = within(await screen.findByRole('dialog', { name: '2:1–5' }))

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Couldn’t locate this passage in QUL 1405H',
  )
  expect(dialog.queryByRole('region')).toBeNull()

  await user.keyboard('{Escape}')

  expect(
    screen.getByRole('button', { name: /Recited in salah for 2:1–5/ }),
  ).toBeVisible()
})

it('keeps the edited range when the next page font fails and returns to New page', async () => {
  setupPreviewFonts()

  server.use(http.get(endpoint, () => bookResponse([])))
  const { user } = openBook()
  server.use(
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({ ...pageTwo, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p3.json'), () => HttpResponse.json(pageThree)),
    http.get(getQulAssetUrl('p3.woff2'), () => HttpResponse.error()),
  )

  await user.click(await screen.findByRole('button', { name: 'New page' }))
  await user.type(screen.getByLabelText('Page'), '2')
  const last = await screen.findByLabelText('Last aayah')
  await user.clear(last)
  await user.type(last, '2:6')
  const preview = screen.getByRole('button', { name: /Preview passage/ })
  await user.click(preview)
  const dialog = within(await screen.findByRole('dialog'))
  await dialog.findByRole('region', { name: 'Page 2' })
  await user.click(dialog.getByRole('button', { name: 'Next page' }))

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Page 3 could not be loaded',
  )
  expect(
    dialog.getByText('Use the reference above or retry the page.'),
  ).toBeVisible()
  expect(dialog.getByRole('heading', { name: '2:1–6' })).toBeVisible()

  await user.click(dialog.getByRole('button', { name: 'Close preview' }))

  expect(last).toHaveValue('2:6')
  expect(preview).toHaveFocus()
})
