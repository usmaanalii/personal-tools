import { readFileSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { expect, it, onTestFinished, vi } from 'vitest'
import {
  buildFontResponse,
  buildQulPageResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import {
  editionFonts,
  editionPages,
  serveStudyEditions,
} from '../test-utils/study-editions'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import { buildQuestion } from '../test-utils/study-recall-testing'
import {
  questions,
  renderStudyLibraryPage,
} from '../test-utils/study-library-testing'

it('defaults to 1405H for the Mushaf link and saved question', async () => {
  serveStudyEditions()
  const saved: unknown[] = []
  const base = import.meta.env.BASE_URL
  server.use(
    http.get(`${base}qul-1405h/p1.json`, buildQulPageResponse),
    http.get(`${base}qul-1405h/p1.woff2`, buildFontResponse),
    http.post(questions, async ({ request }) => {
      saved.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user } = renderStudyLibraryPage(`${base}study-library/?page=1`)

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    'Where does this word occur?',
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(screen.getByRole('link', { name: 'Mushaf' })).toHaveAttribute(
    'href',
    `${base}study-library/?page=1&source=qul-1405h`,
  )
  expect(saved).toEqual([
    expect.objectContaining({ edition: 'qul-1405h', page: 1, word: '1:1:1' }),
  ])
})

function buildPageHandlers(path: string) {
  const base = import.meta.env.BASE_URL

  return [
    http.get(`${base}${path}.json`, () =>
      HttpResponse.text(readFileSync(`public/${path}.json`, 'utf8')),
    ),
    http.get(`${base}${path}.woff2`, () =>
      HttpResponse.arrayBuffer(
        new Uint8Array(readFileSync(`public/${path}.woff2`)).buffer,
      ),
    ),
  ]
}

it('keeps the 1421H source and page in the Study Mushaf link from Tarteel', async () => {
  serveStudyEditions()
  server.use(...buildPageHandlers('qul/p120'))
  const href = `${import.meta.env.BASE_URL}study-library/?page=120&source=tarteel`

  renderStudyLibraryPage(href)

  expect(
    await screen.findByRole('heading', { name: 'QUL 1421H · Page 120' }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Mushaf' })).toHaveAttribute(
    'href',
    href,
  )
})

it('returns to the original 1405H page after browsing another page for a location', async () => {
  serveStudyEditions()
  const base = import.meta.env.BASE_URL
  server.use(
    http.get(`${base}qul-1405h/p1.json`, buildQulPageResponse),
    http.get(`${base}qul-1405h/p1.woff2`, buildFontResponse),
    ...buildPageHandlers('qul-1405h/p2'),
  )

  const { user } = renderStudyLibraryPage(
    `${base}study-library/?page=1&source=qul-1405h`,
  )

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Add Mushaf location' }))
  const input = screen.getByRole('spinbutton', { name: 'Mushaf page' })
  await user.clear(input)
  await user.type(input, '2')
  await user.click(screen.getByRole('button', { name: 'Go to page' }))
  await screen.findByRole('region', { name: 'Mushaf page 2' })
  await user.click(
    screen.getByRole('button', { name: 'Return to original study page' }),
  )

  expect(
    await screen.findByRole('heading', { name: 'QUL 1405H · Page 1' }),
  ).toBeVisible()
})

it('opens a saved 1405H word on page 121, follows it to 1421H page 120 and returns', async () => {
  serveStudyEditions()
  const item = buildQuestion({
    edition: 'qul-1405h',
    page: 121,
    surah: 5,
    aayah: 77,
    word: '5:77:1',
  })
  server.use(
    http.get(questions, () => HttpResponse.json([item])),
    ...buildPageHandlers('qul-1405h/p121'),
    ...buildPageHandlers('qul/p120'),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  await user.click(await screen.findByRole('link', { name: item.question }))
  await user.click(
    screen.getByRole('button', { name: 'Open original Mushaf page' }),
  )

  const source = await screen.findByLabelText('Mushaf source')
  expect(
    await screen.findByRole('heading', { name: 'QUL 1405H · Page 121' }),
  ).toBeVisible()
  expect(source).toHaveDisplayValue('QUL 1405H')

  await user.selectOptions(source, 'tarteel')

  expect(
    await screen.findByRole('heading', { name: 'QUL 1421H · Page 120' }),
  ).toBeVisible()
  expect(
    await screen.findByRole('button', { name: 'قُلۡ', pressed: true }),
  ).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Return to original study page' }),
  )

  expect(
    await screen.findByRole('heading', { name: 'QUL 1405H · Page 121' }),
  ).toBeVisible()
  expect(
    await screen.findByRole('button', { name: 'قُلۡ', pressed: true }),
  ).toBeVisible()
})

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
    screen.getByRole('heading', { name: 'QUL 1405H · Page 3' }),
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

it('opens the original page on retry after closing a question during loading', async () => {
  serveStudyEditions()
  const question = buildQuestion({
    edition: 'foundation-1441h',
    page: 4,
    surah: 2,
    aayah: 6,
    word: '2:6:1',
  })

  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 404 })))

  server.use(
    http.get(questions, () => HttpResponse.json([question])),
    http.get(`${editionPages}/4`, () => pending.promise, { once: true }),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  const link = await screen.findByRole('link', { name: question.question })
  const name = 'Open original Mushaf page'
  await user.click(link)
  await user.click(screen.getByRole('button', { name }))

  await user.click(screen.getByRole('button', { name: 'Close question' }))
  await user.click(link)
  await user.click(screen.getByRole('button', { name }))

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 4' }),
  ).toBeVisible()
})

it('shows the next question without the previous page verification error', async () => {
  serveStudyEditions()
  const first = buildQuestion({
    edition: 'foundation-1441h',
    page: 4,
    surah: 2,
    aayah: 6,
  })

  const next = buildQuestion({ question: 'What follows this passage?' })
  server.use(
    http.get(questions, () => HttpResponse.json([first, next])),
    http.get(
      `${editionPages}/4`,
      () => new HttpResponse(null, { status: 404 }),
    ),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  await user.click(await screen.findByRole('link', { name: first.question }))
  await user.click(
    screen.getByRole('button', { name: 'Open original Mushaf page' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify the original Mushaf page',
  )

  await user.click(screen.getByRole('link', { name: next.question }))

  expect(screen.getByRole('heading', { name: next.question })).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

async function openPendingOriginalPage() {
  serveStudyEditions()
  const question = buildQuestion({
    edition: 'foundation-1441h',
    page: 4,
    surah: 2,
    aayah: 6,
  })

  const started = Promise.withResolvers<AbortSignal>()
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 404 })))

  server.use(
    http.get(questions, () => HttpResponse.json([question])),
    http.get(`${editionPages}/4`, ({ request }) => {
      started.resolve(request.signal)

      return pending.promise
    }),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${question.id}`,
  )

  await user.click(
    await screen.findByRole('button', { name: 'Open original Mushaf page' }),
  )

  return { user, question, signal: await started.promise }
}

it('cancels the original page request when editing starts', async () => {
  const { user, signal } = await openPendingOriginalPage()

  await user.click(screen.getByRole('button', { name: 'Edit question' }))

  expect(signal.aborted).toBe(true)
  expect(screen.getByRole('textbox', { name: 'Display title' })).toHaveFocus()
  expect(
    screen.getByRole('button', { name: 'Open original Mushaf page' }),
  ).toBeEnabled()
})

it('cancels the original page request when starting a follow-up', async () => {
  const { user, signal } = await openPendingOriginalPage()

  await user.click(screen.getByRole('button', { name: 'Add follow-up' }))

  expect(signal.aborted).toBe(true)
  expect(screen.getByRole('textbox', { name: 'Follow-up title' })).toBeVisible()
})

it('cancels the original page request when its question is removed', async () => {
  const { user, question, signal } = await openPendingOriginalPage()
  server.use(http.delete(questions, () => HttpResponse.json([question])))

  await user.click(screen.getByRole('button', { name: 'Remove question' }))

  expect(
    await screen.findByRole('button', { name: 'Undo removal' }),
  ).toBeVisible()
  expect(signal.aborted).toBe(true)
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

it('restores the previous word and keeps focus on the note after a quick draft cancellation', async () => {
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
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
  })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  const note = screen.getByRole('link', { name: nextQuestion })

  await user.click(note)

  expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(first).toHaveAttribute('aria-pressed', 'false')

  await user.click(screen.getByRole('button', { name: 'Close question' }))
  vi.advanceTimersToNextFrame()

  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(note).toHaveFocus()
})

it('shows the aayah after retrying an edition switch when the exact word differs', async () => {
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
    'qul-1405h',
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
