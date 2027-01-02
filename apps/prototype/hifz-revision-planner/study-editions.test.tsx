import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import pageEleven from '../public/qul-1405h/p11.json'
import page106 from '../public/qul/p106.json'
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

it('keeps pending answers out of the surah opening and a plain spelling out of the edited question', async () => {
  setupPreviewFonts()
  const date = '2026-12-21'
  const page = buildBookPage({
    page: 106,
    first_aayah: [4, 176],
    last_aayah: [5, 2],
    completions: [
      {
        scheduled_date: date,
        completed_date: date,
        mistakes: 2,
        marks: [
          { ref: '4:176:3', kind: 'Mistake' },
          { ref: '4:176:11', kind: 'Peek' },
        ],
      },
    ],
  })

  setToday(date)
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p106.json', 'qul'), () =>
      HttpResponse.json({ ...page106, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p106.woff2', 'qul'), buildFontResponse),
  )

  const { user } = openBook()
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByRole('button', { name: /Study questions/ }))
  await user.click(screen.getByRole('button', { name: 'Edit 4:176:11' }))
  const question = await screen.findByLabelText('Question')
  await user.clear(question)
  await user.type(question, 'هل نقول له؟')

  await user.click(screen.getByRole('button', { name: 'Preview changes' }))

  const sheet = await screen.findByRole('region', { name: 'Page 106' })
  expect(sheet).not.toHaveTextContent('بِسْمِ اللَّهِ')
  expect(within(sheet).queryByText('ٱللَّهُ')).toBeNull()
  expect(within(sheet).queryByText('لَهُۥ')).toBeNull()
  expect(screen.getByRole('dialog')).not.toHaveTextContent('له؟')

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(within(sheet).getByText('لَهُۥ')).toBeInTheDocument()
  expect(sheet).not.toHaveTextContent('بِسْمِ اللَّهِ')
  expect(within(sheet).queryByText('ٱللَّهُ')).toBeNull()
})

it('covers a word printed with the quarter marker until its own reveal', async () => {
  setupPreviewFonts()
  const date = '2026-12-21'
  const page = buildBookPage({
    edition: 'qul-1405h',
    page: 11,
    first_aayah: [2, 70],
    last_aayah: [2, 76],
    completions: [
      {
        scheduled_date: date,
        completed_date: date,
        mistakes: 1,
        marks: [{ ref: '2:75:1', kind: 'Mistake' }],
      },
    ],
  })

  setToday(date)
  server.use(
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p11.json'), () =>
      HttpResponse.json({ ...pageEleven, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p11.woff2'), buildFontResponse),
  )

  const { user } = openBook()
  await user.click(await screen.findByText('Reading results'))
  await user.click(screen.getByRole('button', { name: /Study questions/ }))

  await user.click(screen.getByRole('button', { name: 'Preview 2:75:1' }))

  const sheet = await screen.findByRole('region', { name: 'Page 11' })
  expect(sheet).not.toHaveTextContent('أَفَتَطۡمَعُونَ')

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(sheet).toHaveTextContent('۞ أَفَتَطۡمَعُونَ')
})
