import { readFileSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import {
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
  buildFontResponse,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  questions,
  renderStudyLibraryPage,
} from './test-utils/study-library-testing'

const editionPages = 'https://edition.example.test/pages'
const editionFonts = 'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2'

function serveStudyEditions() {
  mockPageFontAndGetRegistry()
  vi.stubEnv('VITE_QURAN_COM_MUSHAF_HOSTED_URL', `${editionPages}/1`)
  const foundationFont = new Uint8Array(readFileSync('public/qul/p1.woff2'))
    .buffer
  server.use(
    http.get(getQulAssetUrl('p3.json'), () =>
      HttpResponse.json({
        page: 3,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', ref: '2:6:1', text: 'إِنَّ' }],
          },
        ],
      }),
    ),
    http.get(getQulAssetUrl('p3.woff2'), buildFontResponse),
    http.get(`${editionPages}/:page`, ({ params }) => {
      const page = Number(params.page)
      if (page !== 3 && page !== 4)
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json({
        number: page,
        fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
        lines: [
          {
            number: 3,
            tokens: [
              {
                kind: 'word',
                reference: page === 3 ? '2:5:1' : '2:6:1',
                arabic: 'إِنَّ',
                glyph: 'ﱁ',
              },
              ...(page === 4
                ? [
                    {
                      kind: 'word',
                      reference: '2:6:2',
                      arabic: 'ٱلَّذِينَ',
                      glyph: 'ﱂ',
                    },
                  ]
                : []),
            ],
          },
        ],
      })
    }),
    http.get(`${editionFonts}/:file`, () =>
      HttpResponse.arrayBuffer(foundationFont),
    ),
    http.get(questions, () =>
      HttpResponse.json([
        {
          id: '4ba125c7-28c4-4154-86e0-9a5294006557',
          question: 'What is the first word?',
          answer: null,
          edition: 'qul-1421h',
          page: 3,
          surah: 2,
          aayah: 6,
          word: '2:6:1',
        },
      ]),
    ),
  )
}

it('keeps the linked word on the destination page and restores it on return after inspecting another word', async () => {
  serveStudyEditions()
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?page=3`,
  )
  await user.click(
    await screen.findByRole('link', { name: 'What is the first word?' }),
  )
  const source = screen.getByRole('combobox', { name: 'Mushaf source' })

  await user.selectOptions(source, 'quran-com')

  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  expect(
    within(foundation).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'Quran Foundation 1441H · Page 4' }),
  ).toBeVisible()

  await user.click(within(foundation).getByRole('button', { name: 'ٱلَّذِينَ' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  await user.click(
    screen.getByRole('button', { name: 'Return to original study page' }),
  )

  const qul = await screen.findByRole('region', { name: 'Mushaf page 3' })
  expect(
    within(qul).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'QUL 1421H · Page 3' }),
  ).toBeVisible()
  expect(source).toHaveFocus()
})

it('saves a word from Quran Foundation with its own edition and page', async () => {
  serveStudyEditions()
  const saved: unknown[] = []
  server.use(
    http.post(questions, async ({ request }) => {
      saved.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?page=3`,
  )
  await screen.findByRole('region', { name: 'Mushaf page 3' })
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })

  await user.click(within(foundation).getByRole('button', { name: 'إِنَّ' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    'A question saved from Quran Foundation',
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(saved).toEqual([
    expect.objectContaining({
      page: 4,
      edition: 'foundation-1441h',
      surah: 2,
      aayah: 6,
      word: '2:6:1',
    }),
  ])
})

it('reopens a saved Quran Foundation origin after a direct detail load', async () => {
  serveStudyEditions()
  const id = '4ba125c7-28c4-4154-86e0-9a5294006557'
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        {
          id,
          question: 'Which word appears on the Foundation page?',
          answer: null,
          edition: 'foundation-1441h',
          page: 4,
          surah: 2,
          aayah: 6,
          word: '2:6:1',
        },
      ]),
    ),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${id}`,
  )
  const original = await screen.findByRole('button', {
    name: 'Open original Mushaf page',
  })

  await user.click(original)

  const page = await screen.findByRole('region', { name: 'Mushaf page 4' })
  expect(
    within(page).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toHaveFocus()
  expect(
    screen.getByRole('heading', { name: 'Quran Foundation 1441H · Page 4' }),
  ).toBeVisible()
})

it('finds the selected occurrence on the second page of a split aayah', async () => {
  serveStudyEditions()
  const foundationFont = new Uint8Array(readFileSync('public/qul/p1.woff2'))
    .buffer
  server.use(
    http.get(getQulAssetUrl('p3.json'), () =>
      HttpResponse.json({
        page: 3,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', ref: '2:6:2', text: 'إِنَّ' }],
          },
        ],
      }),
    ),
    http.get(`${editionPages}/:page`, ({ params }) => {
      const page = Number(params.page)
      if (page !== 3 && page !== 4)
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json({
        number: page,
        fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
        lines: [
          {
            number: 3,
            tokens: [
              {
                kind: 'word',
                reference: `2:6:${page - 2}`,
                arabic: 'إِنَّ',
                glyph: 'ﱁ',
              },
            ],
          },
        ],
      })
    }),
    http.get(`${editionFonts}/:file`, () =>
      HttpResponse.arrayBuffer(foundationFont),
    ),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?page=3`,
  )
  const qul = await screen.findByRole('region', { name: 'Mushaf page 3' })
  await user.click(within(qul).getByRole('button', { name: 'إِنَّ' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )

  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  expect(
    within(foundation).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toBeVisible()
})

it('opens a Foundation note on its own word and restores the previous Foundation selection on close', async () => {
  serveStudyEditions()
  const firstQuestion = 'The first Foundation word'
  const nextQuestion = 'The second Foundation word'
  server.use(
    http.get(questions, () =>
      HttpResponse.json(
        [
          [firstQuestion, '2:6:1'],
          [nextQuestion, '2:6:2'],
        ].map(([question, word], index) => ({
          id: `4ba125c7-28c4-4154-86e0-9a529400655${index}`,
          question,
          word,
          answer: null,
          edition: 'foundation-1441h',
          page: 4,
          surah: 2,
          aayah: 6,
        })),
      ),
    ),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?page=3`,
  )
  await screen.findByRole('region', { name: 'Mushaf page 3' })
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  const first = within(foundation).getByRole('button', { name: 'إِنَّ' })
  const second = within(foundation).getByRole('button', { name: 'ٱلَّذِينَ' })
  await user.click(first)
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  const note = screen.getByRole('link', { name: nextQuestion })

  await user.click(note)

  expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(first).toHaveAttribute('aria-pressed', 'false')

  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(note).toHaveFocus()
})

it('keeps the verified QUL page after a failed switch and identifies the aayah if the retried word differs', async () => {
  serveStudyEditions()
  const foundationFont = new Uint8Array(readFileSync('public/qul/p1.woff2'))
    .buffer
  const attempts = { pageFour: 0 }
  server.use(
    http.get(`${editionPages}/4`, () => {
      attempts.pageFour += 1
      if (attempts.pageFour === 1)
        return new HttpResponse(null, { status: 503 })

      return HttpResponse.json({
        number: 4,
        fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
        lines: [
          {
            number: 3,
            tokens: [
              { kind: 'word', reference: '2:6:1', arabic: 'إِنَّهُ', glyph: 'ﱁ' },
            ],
          },
        ],
      })
    }),
    http.get(`${editionFonts}/:file`, () =>
      HttpResponse.arrayBuffer(foundationFont),
    ),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?page=3`,
  )
  await user.click(
    await screen.findByRole('link', { name: 'What is the first word?' }),
  )

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify this passage',
  )
  expect(
    within(screen.getByRole('region', { name: 'Mushaf page 3' })).getByRole(
      'button',
      { name: 'إِنَّ', pressed: true },
    ),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry edition switch' }))

  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  expect(within(foundation).queryByRole('button', { pressed: true })).toBeNull()
  expect(screen.getByText(/^Showing aayah/)).toHaveTextContent(
    'Showing aayah 2:6. The exact word could not be verified',
  )
})

it('returns to the Foundation origin after checking the aayah in QUL without an exact word match', async () => {
  serveStudyEditions()
  const id = '4ba125c7-28c4-4154-86e0-9a5294006557'
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        {
          id,
          question: 'Which word appears on this Foundation page?',
          answer: null,
          edition: 'foundation-1441h',
          page: 4,
          surah: 2,
          aayah: 6,
          word: '2:6:2',
        },
      ]),
    ),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${id}`,
  )
  await user.click(
    await screen.findByRole('button', { name: 'Open original Mushaf page' }),
  )
  await screen.findByRole('region', { name: 'Mushaf page 4' })

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'tarteel',
  )

  const qul = await screen.findByRole('region', { name: 'Mushaf page 3' })
  expect(within(qul).queryByRole('button', { pressed: true })).toBeNull()
  expect(screen.getByText(/^Showing aayah/)).toHaveTextContent(
    'Showing aayah 2:6. The exact word could not be verified',
  )
  expect(
    screen.getByRole('link', {
      name: 'Which word appears on this Foundation page?',
    }),
  ).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Return to original study page' }),
  )

  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  expect(
    within(foundation).getByRole('button', { name: 'ٱلَّذِينَ', pressed: true }),
  ).toBeVisible()
})
