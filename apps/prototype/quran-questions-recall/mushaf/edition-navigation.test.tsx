import { readFileSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { expect, it, onTestFinished, vi } from 'vitest'
import {
  buildFontResponse,
  buildQulPageResponse,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import { editionPages, serveStudyEditions } from '../test-utils/study-editions'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import { buildQuestion } from '../test-utils/study-recall-testing'
import {
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

it('saves the default edition privately and links to the page by number', async () => {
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

  const { user } = renderQuranQuestionsRecallPage(
    `${base}quran-questions-recall/?page=1`,
  )

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    'Where does this word occur?',
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(screen.queryByLabelText('Mushaf source')).not.toBeInTheDocument()
  await openStudyTool(user, 'Page notes')
  expect(screen.getByRole('link', { name: 'Reader' })).toHaveAttribute(
    'href',
    `${base}quran-questions-recall/?page=1`,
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

it('opens study tools from the page menu with the current page as the return destination', async () => {
  serveStudyEditions()
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/`
  const { user } = renderQuranQuestionsRecallPage(`${path}?page=3`)
  await screen.findByRole('region', { name: 'Page 3' })

  await user.click(screen.getByRole('button', { name: 'Page menu' }))

  const menu = within(screen.getByRole('dialog'))
  expect(menu.getByRole('link', { name: 'Library' })).toHaveAttribute(
    'href',
    `${path}?view=library&page=3`,
  )
  expect(menu.getByRole('link', { name: 'Recall' })).toHaveAttribute(
    'href',
    `${path}?view=recall&page=3`,
  )
  expect(menu.getByRole('button', { name: 'Mistake history' })).toBeVisible()
  expect(menu.getByRole('button', { name: /Reading settings/ })).toBeVisible()
  expect(menu.getByRole('link', { name: /Profile/ })).toBeVisible()

  await user.click(menu.getByRole('button', { name: 'Page notes' }))

  expect(screen.getByRole('heading', { name: 'Page notes' })).toHaveFocus()
})

it('turns the selected edition forward and back with page buttons and arrow keys', async () => {
  serveStudyEditions()
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/`
  const { user } = renderQuranQuestionsRecallPage(
    `${path}?page=3`,
    'foundation-1441h',
  )
  await screen.findByRole('region', { name: 'Page 3' })

  await user.click(screen.getByRole('button', { name: 'Next page' }))

  const next = await screen.findByRole('region', { name: 'Page 4' })
  expect(screen.getByRole('button', { name: 'Next page' })).toHaveFocus()
  expect(within(next).getByRole('button', { name: 'ٱلَّذِينَ' })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Return to original study page' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Previous page' }))
  expect(await screen.findByRole('region', { name: 'Page 3' })).toBeVisible()

  await user.keyboard('{ArrowLeft}')
  expect(await screen.findByRole('region', { name: 'Page 4' })).toBeVisible()

  await user.keyboard('{ArrowRight}')
  expect(await screen.findByRole('region', { name: 'Page 3' })).toBeVisible()
})

it('opens the page containing a searched reference in the selected edition', async () => {
  serveStudyEditions()
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=3`,
    'foundation-1441h',
  )

  await screen.findByRole('region', { name: 'Page 3' })

  await user.click(screen.getByRole('button', { name: 'Search' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic phrase or passage reference' }),
    '2:6',
  )
  await user.click(screen.getByRole('button', { name: 'Open passage' }))

  expect(await screen.findByRole('region', { name: 'Page 4' })).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('links to the current page without the legacy source parameter', async () => {
  serveStudyEditions()
  server.use(...buildPageHandlers('qul/p120'))
  const href = `${import.meta.env.BASE_URL}quran-questions-recall/?page=120&source=tarteel`

  const { user } = renderQuranQuestionsRecallPage(href, 'qul-1421h')

  expect(await screen.findByRole('heading', { name: 'Page 120' })).toBeVisible()
  await openStudyTool(user, 'Page notes')
  expect(screen.getByRole('link', { name: 'Reader' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=120`,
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

  const { user } = renderQuranQuestionsRecallPage(
    `${base}quran-questions-recall/?page=1&source=qul-1405h`,
  )

  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.click(screen.getByRole('button', { name: 'Add location' }))
  const input = screen.getByRole('spinbutton', { name: 'Page' })
  await user.clear(input)
  await user.type(input, '2')
  await user.click(screen.getByRole('button', { name: 'Go to page' }))
  await screen.findByRole('region', { name: 'Page 2' })
  await user.click(
    screen.getByRole('button', { name: 'Return to original study page' }),
  )

  expect(await screen.findByRole('heading', { name: 'Page 1' })).toBeVisible()
})

it('opens a saved 1405H word on its original page for a 1421H account', async () => {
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
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
    'qul-1421h',
  )

  await user.click(await screen.findByRole('link', { name: item.question }))
  await user.click(screen.getByRole('button', { name: 'Open original page' }))

  expect(await screen.findByRole('heading', { name: 'Page 121' })).toBeVisible()
  expect(
    await screen.findByRole('button', { name: 'قُلۡ', pressed: true }),
  ).toBeVisible()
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
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=4`,
    'foundation-1441h',
  )
  const foundation = await screen.findByRole('region', {
    name: 'Page 4',
  })

  await user.click(within(foundation).getByRole('button', { name: 'إِنَّ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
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

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  const link = await screen.findByRole('link', { name: question.question })
  const name = 'Open original page'
  await user.click(link)
  await user.click(screen.getByRole('button', { name }))

  await user.click(screen.getByRole('button', { name: 'Close question' }))
  await user.click(link)
  await user.click(screen.getByRole('button', { name }))

  expect(await screen.findByRole('region', { name: 'Page 4' })).toBeVisible()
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

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  await user.click(await screen.findByRole('link', { name: first.question }))
  await user.click(screen.getByRole('button', { name: 'Open original page' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify the original page',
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

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${question.id}`,
  )

  await user.click(
    await screen.findByRole('button', { name: 'Open original page' }),
  )

  return { user, question, signal: await started.promise }
}

it('cancels the original page request when editing starts', async () => {
  const { user, signal } = await openPendingOriginalPage()

  await user.click(screen.getByRole('button', { name: 'Edit question' }))

  expect(signal.aborted).toBe(true)
  expect(screen.getByRole('textbox', { name: 'Display title' })).toHaveFocus()
  expect(
    screen.getByRole('button', { name: 'Open original page' }),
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
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${id}`,
  )
  const original = await screen.findByRole('button', {
    name: 'Open original page',
  })

  await user.click(original)

  const page = await screen.findByRole('region', { name: 'Page 4' })
  expect(
    within(page).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toHaveFocus()
  expect(screen.getByRole('heading', { name: 'Page 4' })).toBeVisible()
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
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=4`,
    'foundation-1441h',
  )
  const foundation = await screen.findByRole('region', {
    name: 'Page 4',
  })
  const first = within(foundation).getByRole('button', { name: 'إِنَّ' })
  const second = within(foundation).getByRole('button', { name: 'ٱلَّذِينَ' })
  await user.click(first)
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
  })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await openStudyTool(user, 'Page notes')
  const note = screen.getByRole('link', { name: nextQuestion })

  await user.click(note)

  expect(second).toHaveAttribute('aria-pressed', 'true')
  expect(first).toHaveAttribute('aria-pressed', 'false')

  await user.click(screen.getByRole('button', { name: 'Close question' }))
  vi.advanceTimersToNextFrame()

  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(note).toHaveFocus()
})
