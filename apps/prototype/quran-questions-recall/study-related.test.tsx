import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { server } from '../src/test-server'
import {
  buildSavedQuestion,
  mockUnavailableStudyPage,
} from './test-utils/saved-questions'
import {
  openQuestionTools,
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'
import { buildQuestion } from './test-utils/study-recall-testing'

beforeEach(mockUnavailableStudyPage)

it('focuses Related questions as soon as it opens after pressing Enter on Save question', async () => {
  const saved = buildSavedQuestion()
  server.use(http.get(questions, () => HttpResponse.json([saved])))

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    saved.question,
  )

  screen.getByRole('button', { name: 'Save question' }).focus()
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
  })

  onTestFinished(() => {
    vi.useRealTimers()
  })

  await user.keyboard('{Enter}')

  expect(
    await screen.findByRole('heading', { name: 'Related questions' }),
  ).toHaveFocus()
})

it('keeps Page menu focused during comparison and restores Save question on return to the draft', async () => {
  const saved = buildSavedQuestion()
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([saved])),
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => pending.promise,
    ),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )

  const menu = screen.getByRole('button', { name: 'Page menu' })

  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    saved.question,
  )

  await user.click(screen.getByText('Enter references or ranges'))
  await user.type(
    screen.getByRole('textbox', { name: 'Confirmed passages' }),
    '1:3',
  )

  await user.click(screen.getByRole('button', { name: 'Save question' }))
  menu.focus()
  pending.resolve(HttpResponse.json({ items: chapters }))

  expect(
    await screen.findByRole('heading', { name: 'Related questions' }),
  ).toBeVisible()
  await new Promise(requestAnimationFrame)

  expect(menu).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Return to draft' }))

  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save question' })).toHaveFocus(),
  )
})

it('restores the unsaved draft when the learner closes a related question', async () => {
  const saved = buildSavedQuestion()
  const draft = `${saved.question} with a new ending`
  server.use(http.get(questions, () => HttpResponse.json([saved])))

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(screen.getByRole('textbox', { name: 'Question' }), draft)
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await user.click(await screen.findByRole('button', { name: 'Open existing' }))

  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue(draft)
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save question' })).toHaveFocus(),
  )
})

it('returns focus to Save follow-up after closing a match from another question', async () => {
  const parent = buildSavedQuestion()
  const match = buildQuestion({ question: 'Which words begin the first pair?' })
  server.use(http.get(questions, () => HttpResponse.json([parent, match])))

  const { user } = renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${parent.id}`,
  )

  await openQuestionTools(user)
  await user.click(screen.getByRole('button', { name: 'Add follow-up' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Follow-up title' }),
    match.question,
  )
  await user.click(screen.getByRole('button', { name: 'Save follow-up' }))
  await user.click(await screen.findByRole('button', { name: 'Open existing' }))

  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(screen.getByRole('textbox', { name: 'Follow-up title' })).toHaveValue(
    match.question,
  )
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Save follow-up' }),
    ).toHaveFocus(),
  )
})

it('focuses related questions and saves the draft as a follow-up after visiting a match', async () => {
  const parent = {
    id: '21900000-0000-4000-8000-000000000010',
    question: 'Which words begin the first pair?',
    display_title: 'The first pair',
    answer: 'Read each opening with what follows.',
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
  }
  const question = 'How does the first pair differ?'
  const answer = 'Compare the words after the opening.'
  const rows: unknown[] = [parent]
  server.use(
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.type(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
    answer,
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  const matches = await screen.findByRole('region', {
    name: 'Related questions',
  })

  await waitFor(() =>
    expect(within(matches).getByRole('heading')).toHaveFocus(),
  )

  expect(within(matches).getByText(parent.display_title)).toBeVisible()
  expect(
    within(matches).getByText(/Matching phrase.*the first pair/iu),
  ).toBeVisible()

  await user.click(
    within(matches).getByRole('button', { name: 'Open existing' }),
  )
  expect(await screen.findByText(parent.answer)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Return to draft' }))

  expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue(
    question,
  )
  expect(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
  ).toHaveValue(answer)

  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await user.click(
    within(
      await screen.findByRole('region', { name: 'Related questions' }),
    ).getByRole('button', { name: 'Add as follow-up' }),
  )
  await user.click(await screen.findByRole('link', { name: question }))

  const detail = await screen.findByRole('region', { name: question })
  expect(
    within(detail).getByRole('link', { name: parent.display_title }),
  ).toHaveAttribute('href', `/quran-questions-recall/?question=${parent.id}`)
})

it('preserves the draft and newer menu focus after a failed related lookup', async () => {
  const question = 'How should I recall the sequence?'
  const answer = 'Say each opening before the next.'
  const writes: string[] = []
  server.use(
    http.get(questions, () => new HttpResponse(null, { status: 503 })),
    http.post(questions, ({ request }) => {
      writes.push(request.method)

      return new HttpResponse(null, { status: 503 })
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.type(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
    answer,
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  const comparison = await screen.findByRole('region', {
    name: 'Related questions',
  })
  expect(within(comparison).getByRole('alert')).toHaveTextContent(
    'Could not look up related questions',
  )
  expect(
    within(comparison).queryByRole('button', { name: 'Add as follow-up' }),
  ).not.toBeInTheDocument()
  expect(writes).toHaveLength(0)

  const menu = screen.getByRole('button', { name: 'Page menu' })
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
  })

  onTestFinished(() => {
    vi.useRealTimers()
  })

  await user.click(
    within(comparison).getByRole('button', { name: 'Return to draft' }),
  )

  menu.focus()
  vi.advanceTimersToNextFrame()

  expect(menu).toHaveFocus()
  expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue(
    question,
  )
  expect(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
  ).toHaveValue(answer)
})
