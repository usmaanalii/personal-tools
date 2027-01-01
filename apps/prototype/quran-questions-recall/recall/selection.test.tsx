import { screen } from '@testing-library/react'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import { buildQuestion, openRecall } from '../test-utils/study-recall-testing'
import {
  questions,
  openQuestionTools,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'

beforeEach(() => {
  mockPageFontAndGetRegistry()
})

it('reveals the formatted Qaf section heading during recall', async () => {
  const saved = buildQuestion({
    answer: '## الفروق اللفظية',
    capture_details: { summary: 'Qaf · المقارنة · Question', qaf_works: [] },
  })

  server.use(http.get(questions, () => HttpResponse.json([saved])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByRole('heading', { name: 'الفروق اللفظية' })).toBeVisible()
})

it('starts with five questions when six have answers and one is unanswered', async () => {
  const unanswered = buildQuestion({ answer: null })
  const saved = [
    unanswered,
    ...Array.from({ length: 6 }, () => buildQuestion()),
  ]

  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
  const { user } = openRecall()

  await screen.findByText('6 answered questions available.')
  await user.click(screen.getByRole('button', { name: 'Start recall' }))

  expect(screen.getByText('Question 1 of 5')).toBeVisible()
})

it('starts a Surah session with the answer linked to that Surah', async () => {
  const linked = buildQuestion({
    answer: 'Answer linked to two Surahs.',
    passages: [
      { surah: 19, start: 65, end: 66 },
      { surah: 20, start: 112, end: 112 },
    ],
  })
  const other = buildQuestion({ surah: 1, aayah: 1 })
  server.use(http.get(questions, () => HttpResponse.json([other, linked])))
  const { user } = openRecall()

  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Choose questions' }),
    'surah',
  )
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Surah' }),
    '20',
  )

  expect(screen.getByRole('status')).toHaveTextContent(
    '1 answered question available.',
  )

  await user.click(screen.getByRole('button', { name: 'Start recall' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
  expect(screen.getByText('Answer linked to two Surahs.')).toBeVisible()
})

it('reveals the answer matching the selected topic', async () => {
  const tagged = buildQuestion({
    topics: ['Review', 'معاني'],
    answer: 'Answer tagged for review.',
  })
  const nearMatch = buildQuestion({ topics: ['Review notes'] })
  const unanswered = buildQuestion({ topics: ['Review'], answer: null })
  server.use(
    http.get(questions, () =>
      HttpResponse.json([nearMatch, unanswered, tagged]),
    ),
  )

  const { user } = openRecall()

  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Choose questions' }),
    'topic',
  )
  await user.type(screen.getByRole('textbox', { name: 'Topic' }), ' review ')
  expect(screen.getByRole('status')).toHaveTextContent(
    '1 answered question available.',
  )

  const start = screen.getByRole('button', { name: 'Start recall' })

  expect(start.querySelector('svg')).toBeVisible()
  expect(start).toHaveTextContent('Start recall')

  await user.click(start)
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
  expect(screen.getByText(tagged.answer ?? '')).toBeVisible()
})

it('restores the available question and returns focus after Clear selection', async () => {
  const answered = buildQuestion({ topics: ['Review'] })
  server.use(http.get(questions, () => HttpResponse.json([answered])))
  const { user } = openRecall()
  const selection = await screen.findByRole('combobox', {
    name: 'Choose questions',
  })

  await user.selectOptions(selection, 'topic')
  await user.type(
    screen.getByRole('textbox', { name: 'Topic' }),
    'Unknown topic',
  )

  expect(screen.getByRole('status')).toHaveTextContent(
    '0 answered questions available.',
  )
  expect(screen.getByRole('button', { name: 'Start recall' })).toBeDisabled()

  const clear = screen.getByRole('button', { name: 'Clear selection' })

  expect(clear.querySelector('svg')).toBeVisible()
  expect(clear).toHaveTextContent('Clear selection')

  await user.click(clear)

  expect(screen.getByRole('status')).toHaveTextContent(
    '1 answered question available.',
  )
  expect(screen.getByRole('button', { name: 'Start recall' })).toBeEnabled()
  expect(selection).toHaveFocus()
})

it('counts five distinct answers as recalled in a random session', async () => {
  const saved = Array.from({ length: 6 }, (_, index) =>
    buildQuestion({ answer: `Random fixture answer ${index + 1}.` }),
  )
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.999)
  onTestFinished(() => random.mockRestore())
  server.use(http.get(questions, () => HttpResponse.json(saved)))
  const { user } = openRecall()

  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Choose questions' }),
    'random',
  )
  expect(screen.getByRole('status')).toHaveTextContent(
    '6 answered questions available.',
  )
  await user.click(screen.getByRole('button', { name: 'Start recall' }))

  for (const question of saved.slice(1).reverse()) {
    await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
    expect(screen.getByText(question.answer ?? '')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Recalled' }))
  }

  expect(screen.getByRole('heading', { name: 'Session summary' })).toBeVisible()
  expect(screen.getByText('Recalled: 5')).toBeVisible()
})

it('shows an empty state when every saved question is unanswered', async () => {
  const saved = [
    buildQuestion({ answer: null }),
    buildQuestion({ answer: '   ' }),
  ]
  server.use(http.get(questions, () => HttpResponse.json(saved)))

  openRecall()

  expect(
    await screen.findByText('Save an answer in the Library to start recall.'),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Start recall' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Library' })).toBeVisible()
})

it('starts recall with the answer selected from its saved question', async () => {
  const other = buildQuestion({ answer: 'Another explanation.' })
  const selected = buildQuestion({ answer: 'Selected explanation.' })
  server.use(http.get(questions, () => HttpResponse.json([other, selected])))
  const detail = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${selected.id}`,
  )

  await openQuestionTools(detail.user)
  const link = await screen.findByRole('link', { name: 'Practise this answer' })
  const target = link.getAttribute('href') ?? ''
  detail.unmount()
  onTestFinished(() => sessionStorage.clear())
  const { user } = renderQuranQuestionsRecallPage(target)

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText(selected.answer ?? '')).toBeVisible()
  expect(screen.queryByText(other.answer ?? '')).not.toBeInTheDocument()
})
