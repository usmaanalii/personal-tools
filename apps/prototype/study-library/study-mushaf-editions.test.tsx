import { readFileSync } from 'node:fs'
import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi, onTestFinished } from 'vitest'
import { chapters } from '../quran/quran-fixtures.test-data'
import {
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
  buildFontResponse,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { questionSchema, type StudyQuestion } from './study-question-client'
import { buildQuestion } from './test-utils/study-recall-testing'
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
      const page = Number(params['page'])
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
  await user.click(await screen.findByRole('button', { name: 'Keep both' }))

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
      const page = Number(params['page'])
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

it('returns focus to Add Mushaf location after removing the last extra location', async () => {
  serveStudyEditions()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderStudyLibraryPage('/study-library/?page=3')
  await user.click(await screen.findByRole('button', { name: 'إِنَّ' }))
  const add = screen.getByRole('button', { name: 'Add Mushaf location' })
  await user.click(add)
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  await user.click(await screen.findByRole('button', { name: 'ٱلَّذِينَ' }))

  await user.click(screen.getByRole('button', { name: /Remove location/ }))

  expect(
    screen.queryByRole('list', { name: 'Additional Mushaf locations' }),
  ).not.toBeInTheDocument()
  expect(add).toHaveFocus()
})

it('adds locations through a labelled icon and reopens each word on its saved edition and page', async () => {
  serveStudyEditions()
  const rows: StudyQuestion[] = []
  const title = 'A comparison in three Mushaf locations'
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({
        page: 2,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [
              { glyph: '', ref: '2:5:1', text: 'أُو۟لَـٰٓئِكَ' },
              { glyph: '', ref: null, text: '٥' },
            ],
          },
        ],
      }),
    ),
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(questionSchema.parse(await request.json()))
      return new HttpResponse(null, { status: 201 })
    }),
  )

  const route = `${import.meta.env.BASE_URL}study-library/`
  const { user, unmount } = renderStudyLibraryPage(`${route}?page=3`)
  const qul = await screen.findByRole('region', { name: 'Mushaf page 3' })
  await user.click(within(qul).getByRole('button', { name: 'إِنَّ' }))
  const question = screen.getByRole('textbox', { name: 'Question' })
  await user.type(question, title)
  const add = screen.getByRole('button', { name: 'Add Mushaf location' })

  expect(add.querySelector('svg')).toBeVisible()
  expect(add).toHaveTextContent('Add Mushaf location')

  await user.click(add)
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  await user.click(within(foundation).getByRole('button', { name: 'ٱلَّذِينَ' }))
  const additions = screen.getByRole('list', {
    name: 'Additional Mushaf locations',
  })
  expect(
    within(additions).getByText(
      '2:6 · Quran Foundation 1441H · Page 4 · Word 2',
    ),
  ).toBeVisible()
  expect(question).toHaveValue(title)

  await user.click(screen.getByRole('button', { name: 'Add Mushaf location' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'tarteel',
  )
  const pageInput = screen.getByRole('spinbutton', { name: 'Mushaf page' })
  await user.clear(pageInput)
  await user.type(pageInput, '2')
  await user.click(screen.getByRole('button', { name: 'Go to page' }))
  const secondQul = await screen.findByRole('region', { name: 'Mushaf page 2' })
  await user.click(
    screen.getByRole('checkbox', { name: 'Link the whole aayah' }),
  )
  await user.click(within(secondQul).getByRole('button', { name: 'أُو۟لَـٰٓئِكَ' }))
  expect(within(additions).getByText('2:5 · QUL 1421H · Page 2')).toBeVisible()
  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: 'Add Mushaf location' }),
    ).toHaveFocus()
  })

  const references = screen.getByRole('textbox', { name: 'Confirmed passages' })
  await user.type(references, '1:8')
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter valid aayahs or ranges',
  )
  expect(references).toBeInvalid()
  expect(references).toHaveAccessibleDescription(
    /separated by commas.*Enter valid aayahs or ranges/,
  )
  expect(references).toHaveFocus()
  expect(question).toHaveValue(title)
  expect(within(additions).getAllByRole('listitem')).toHaveLength(2)
  expect(rows).toHaveLength(0)

  await user.clear(references)
  await user.type(references, '1:6–7')
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  const notes = screen.getByRole('region', { name: 'Page notes' })
  expect(
    await within(notes).findAllByRole('link', { name: title }),
  ).toHaveLength(1)
  expect(rows).toEqual([
    expect.objectContaining({
      edition: 'qul-1421h',
      page: 3,
      word: '2:6:1',
      passages: [
        {
          surah: 2,
          start: 6,
          end: 6,
          location: { edition: 'foundation-1441h', page: 4, occurrence: 2 },
        },
        {
          surah: 2,
          start: 5,
          end: 5,
          location: { edition: 'qul-1421h', page: 2 },
        },
        { surah: 1, start: 6, end: 7 },
      ],
    }),
  ])
  unmount()

  const detailRoute = `${route}?question=${rows[0]?.id}`
  const direct = renderStudyLibraryPage(detailRoute)
  await direct.user.click(
    await screen.findByRole('button', {
      name: 'Open passage 2:6 · Quran Foundation 1441H · Page 4 · Word 2',
    }),
  )
  const reopenedFoundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  expect(
    within(reopenedFoundation).getByRole('button', {
      name: 'ٱلَّذِينَ',
      pressed: true,
    }),
  ).toBeVisible()
  const foundationNotes = screen.getByRole('region', { name: 'Page notes' })
  expect(
    within(foundationNotes).getAllByRole('link', { name: title }),
  ).toHaveLength(1)
  await direct.user.click(
    within(foundationNotes).getByRole('link', { name: title }),
  )
  expect(
    within(reopenedFoundation).getByRole('button', {
      name: 'ٱلَّذِينَ',
      pressed: true,
    }),
  ).toBeVisible()
  direct.unmount()

  const additionalQul = renderStudyLibraryPage(detailRoute)
  await additionalQul.user.click(
    await screen.findByRole('button', {
      name: 'Open passage 2:5 · QUL 1421H · Page 2',
    }),
  )
  const reopenedAdditionalQul = await screen.findByRole('region', {
    name: 'Mushaf page 2',
  })
  expect(
    within(reopenedAdditionalQul).getByRole('img', {
      name: 'Search result: 2:5',
    }),
  ).toBeVisible()
  additionalQul.unmount()

  const primary = renderStudyLibraryPage(detailRoute)
  await primary.user.click(
    await screen.findByRole('button', { name: 'Open original Mushaf page' }),
  )
  const reopenedQul = await screen.findByRole('region', {
    name: 'Mushaf page 3',
  })
  expect(
    within(reopenedQul).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toBeVisible()
})

it('enables confirmed passages after a map section interrupts opening the original page', async () => {
  onTestFinished(() => localStorage.clear())
  serveStudyEditions()
  const question = buildQuestion({
    edition: 'foundation-1441h',
    page: 3,
    surah: 2,
    aayah: 5,
    passages: [{ surah: 2, start: 6, end: 6 }],
  })

  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([question])),
    http.get(`${editionPages}/3`, () => pending.promise),
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  const link = await screen.findByRole('link', { name: question.question })
  await user.click(link)
  await user.click(await screen.findByText('Memorisation map'))
  await user.type(screen.getByLabelText('Theme'), 'Opening')
  await user.type(screen.getByLabelText('Aayah range'), '2:6')
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  const map = screen.getByRole('list', { name: 'Map sections' })
  const section = await within(map).findByRole('button', { name: '2:6' })
  await user.click(
    screen.getByRole('button', { name: 'Open original Mushaf page' }),
  )
  const confirmed = screen.getByRole('button', { name: 'Open passage 2:6' })
  expect(confirmed).toBeDisabled()

  await user.click(section)
  pending.resolve(new HttpResponse(null, { status: 404 }))
  await user.click(
    screen.getByRole('button', { name: 'Return to library results' }),
  )
  await user.click(link)

  expect(
    await screen.findByRole('button', { name: 'Open passage 2:6' }),
  ).toBeEnabled()
})

it('opens a map section in its original edition after switching to Foundation', async () => {
  onTestFinished(() => localStorage.clear())
  serveStudyEditions()
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?page=3`,
  )

  await user.click(
    await screen.findByRole('link', { name: 'What is the first word?' }),
  )
  await user.click(screen.getByText('Memorisation map'))
  await user.type(screen.getByLabelText('Theme'), 'Opening')
  await user.type(screen.getByLabelText('Aayah range'), '2:6–7')
  await user.click(screen.getByRole('button', { name: 'Save section' }))
  await screen.findByText('Opening')
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  await screen.findByRole('region', { name: 'Mushaf page 4' })

  await user.click(
    screen.getByRole('button', { name: '2:6–7 · QUL 1421H · Page 3' }),
  )

  const page = await screen.findByRole('region', { name: 'Mushaf page 3' })
  expect(within(page).getByRole('button', { name: 'إِنَّ' })).toHaveFocus()
})
