import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import page291 from '../../public/qul-1405h/p291.json'
import {
  getQulAssetUrl,
  fontIntegrity,
  buildFontResponse,
} from '../../src/features/mushaf/mushaf.test-data'
import { server } from '../../src/test-server'
import {
  bookResponse,
  createDraftStore,
  endpoint,
  openBook,
  setToday,
} from './book'
import { buildBookPage } from './book-page'

export const today = '2026-12-24'

export function openResearchBook(records = createDraftStore()) {
  setToday(today)
  const page = buildBookPage({
    page: 291,
    edition: 'qul-1405h',
    first_aayah: [17, 87],
    last_aayah: [17, 96],
    completions: [
      {
        scheduled_date: today,
        completed_date: today,
        mistakes: 4,
        marks: [
          { ref: '17:90:6', kind: 'Mistake' },
          { ref: '17:92:8', kind: 'Peek' },
          { ref: '17:93:1', kind: 'Mistake' },
          { ref: '17:95:5', kind: 'Mistake' },
        ],
      },
    ],
  })

  server.use(
    http.get(
      'https://book.example.test/functions/v1/quran-reader/v3/chapters',
      () =>
        HttpResponse.json({
          items: [
            {
              id: 17,
              name: 'Al-Isra',
              arabic: 'الإسراء',
              meaning: 'The Night Journey',
              verses: 111,
              place: 'Meccan',
            },
          ],
        }),
    ),
    http.get(endpoint, () => bookResponse([page])),
    http.get(getQulAssetUrl('p291.json'), () =>
      HttpResponse.json({ ...page291, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p291.woff2'), buildFontResponse),
  )

  const book = openBook(undefined, undefined, records)

  return { ...book, page }
}

export async function openResearch(
  records = createDraftStore(),
  secondWord = '17:95:5',
) {
  const book = openResearchBook(records)
  const { user } = book
  await user.click(await screen.findByText('Study drafts'))
  await user.click(screen.getByRole('button', { name: /Page 291 .* drafts/ }))
  await user.click(screen.getByRole('checkbox', { name: /17:90:6/ }))
  await user.click(
    screen.getByRole('checkbox', { name: new RegExp(secondWord) }),
  )
  await user.click(await screen.findByRole('button', { name: 'Qaf research' }))

  return book
}
