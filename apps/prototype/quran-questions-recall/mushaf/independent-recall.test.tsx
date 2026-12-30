import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished } from 'vitest'
import { server } from '../../src/test-server'
import { readStudyReviews } from '../study-review-schedule'
import {
  buildReadingExample,
  buildExplanationExample,
  comparison,
} from '../test-utils/saved-comparison'
import { buildQuestion } from '../test-utils/study-recall-testing'
import { servePage } from '../test-utils/comparison-reader'
import {
  accountId,
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

function openReader(example = buildExplanationExample()) {
  onTestFinished(() => localStorage.clear())
  servePage()
  const order = buildQuestion(buildReadingExample())
  const explanation = buildQuestion(example)
  server.use(http.get(questions, () => HttpResponse.json([order, explanation])))

  return {
    ...renderQuranQuestionsRecallPage('/quran-questions-recall/?page=9'),
    order,
    explanation,
    prompt: example.capture_details.explanation.entry.recall.prompt,
  }
}

it('covers both answers on return and records only the second prompt after switching', async () => {
  const { user, explanation, prompt } = openReader()
  await openStudyTool(user, 'Compare and recall')
  const cue = await screen.findByRole('button', { name: 'Recall 2:58' })

  await user.click(cue)

  const dialog = await screen.findByRole('dialog')
  const panel = within(dialog)
  const page = await panel.findByRole('region', { name: 'Page 9' })

  expect(
    panel.getByRole('button', {
      name: comparison.entry.recall.prompt,
      pressed: true,
    }),
  ).toBeVisible()
  expect(within(page).getAllByText('Missing word')).toHaveLength(7)
  expect(dialog).not.toHaveTextContent('فَكُلُواْ')
  expect(dialog).not.toHaveTextContent('حِطَّةٞ')

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(page).toHaveTextContent('حِطَّةٞ')
  expect(dialog).not.toHaveTextContent('فَكُلُواْ')

  await user.click(panel.getByRole('button', { name: prompt }))

  expect(dialog).not.toHaveTextContent('حِطَّةٞ')
  expect(dialog).not.toHaveTextContent('فَكُلُواْ')
  expect(panel.getByText('Active word 6')).toBeVisible()

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(page).toHaveTextContent('فَكُلُواْ')
  expect(dialog).not.toHaveTextContent('ٱلۡبَابَ')
  expect(dialog).not.toHaveTextContent('حِطَّةٞ')

  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(cue).toHaveFocus()
  expect(screen.getByRole('region', { name: 'Page 9' })).not.toHaveTextContent(
    'فَكُلُواْ',
  )
  expect(screen.getByRole('region', { name: 'Page 9' })).not.toHaveTextContent(
    'حِطَّةٞ',
  )
  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: explanation.id, rating: 'recalled' },
  ])
})

it('keeps shared words covered and explains why the reveal would give away the order', async () => {
  const example = buildExplanationExample()
  const saved = example.capture_details.explanation
  const { user, prompt } = openReader({
    ...example,
    passages: [
      {
        surah: 2,
        start: 58,
        end: 58,
        location: { edition: 'qul-1405h', page: 9, occurrence: 15 },
      },
    ],
    capture_details: {
      ...example.capture_details,
      explanation: {
        ...saved,
        entry: {
          ...saved.entry,
          data: { ...saved.entry.data, phrase: 'حطة' },
          recall: { ...saved.entry.recall, reveal: 'Answer (حطة).' },
        },
        spans: [{ text: 'حِطَّةٞ', start: '2:58:15', end: '2:58:15', page: 9 }],
      },
    },
  })

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 2:58' }))
  const dialog = await screen.findByRole('dialog')
  const panel = within(dialog)
  await user.click(panel.getByRole('button', { name: prompt }))
  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(dialog).not.toHaveTextContent('حطة')
  expect(dialog).not.toHaveTextContent('حِطَّةٞ')
  expect(panel.getByRole('status')).toHaveTextContent(
    'This answer would reveal another question.',
  )
  expect(
    panel.queryByRole('button', { name: 'Recalled' }),
  ).not.toBeInTheDocument()
})

it('uncovers one phrase for reading and opens only the selected study evidence without rating', async () => {
  const { user, prompt } = openReader()
  await openStudyTool(user, 'Compare and recall')
  const cue = await screen.findByRole('button', { name: 'Recall 2:58' })

  await user.click(cue)
  const dialog = await screen.findByRole('dialog')
  const panel = within(dialog)
  await user.click(panel.getByRole('button', { name: prompt }))
  await user.click(panel.getByRole('button', { name: 'Read phrase' }))

  expect(dialog).toHaveTextContent('فَكُلُواْ')
  expect(dialog).not.toHaveTextContent('حِطَّةٞ')
  expect(
    panel.queryByRole('button', { name: 'Recalled' }),
  ).not.toBeInTheDocument()
  expect(dialog).not.toHaveTextContent('Example commentary')

  await user.click(panel.getByRole('button', { name: 'Study' }))
  await user.click(panel.getByText('Sources and works'))

  expect(panel.getByText('Commentary')).toBeVisible()
  expect(panel.getByText('Example commentary · Note 6')).toBeVisible()
  expect(dialog).not.toHaveTextContent('Reading order')

  await user.keyboard('{Escape}')
  await user.click(cue)

  expect(await screen.findByRole('dialog')).not.toHaveTextContent('فَكُلُواْ')
  expect(readStudyReviews(accountId)).toEqual([])
})

it('waits for the signed-in questions before displaying the printed answers', async () => {
  servePage()
  const pending = Promise.withResolvers<Response>()
  server.use(http.get(questions, () => pending.promise))
  onTestFinished(() => pending.resolve(HttpResponse.error()))

  renderQuranQuestionsRecallPage('/quran-questions-recall/?page=9')

  expect(await screen.findByText('Loading your questions…')).toBeVisible()
  expect(screen.queryByText('Loading page 9…')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('region', { name: 'Page 9' }),
  ).not.toBeInTheDocument()

  pending.resolve(
    HttpResponse.json([
      buildQuestion(buildReadingExample()),
      buildQuestion(buildExplanationExample()),
    ]),
  )

  const page = await screen.findByRole('region', { name: 'Page 9' })

  expect(page).not.toHaveTextContent('فَكُلُواْ')
  expect(page).not.toHaveTextContent('حِطَّةٞ')
})

it('covers both occurrences of a repeated phrase and uncovers only the first for reading', async () => {
  const example = buildExplanationExample()
  const saved = example.capture_details.explanation
  const phrase = 'ٱلَّذِينَ ظَلَمُواْ'
  const repeated = buildQuestion({
    ...example,
    passages: [
      {
        surah: 2,
        start: 59,
        end: 59,
        location: { edition: 'qul-1405h', page: 9 },
      },
    ],
    capture_details: {
      ...example.capture_details,
      explanation: {
        ...saved,
        entry: {
          ...saved.entry,
          data: { ref: '2:59', phrase, basis: 'wording' },
          recall: { prompt: 'Which words recur?', reveal: phrase },
        },
        spans: [
          { text: phrase, start: '2:59:2', end: '2:59:3', page: 9 },
          { text: phrase, start: '2:59:11', end: '2:59:12', page: 9 },
        ],
      },
    },
  })
  servePage()
  server.use(http.get(questions, () => HttpResponse.json([repeated])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 2:59' }))

  const panel = within(await screen.findByRole('dialog'))
  const printed = within(await panel.findByRole('region', { name: 'Page 9' }))

  expect(printed.getAllByText('Missing word')).toHaveLength(4)

  await user.click(panel.getByRole('button', { name: 'Read phrase' }))

  expect(printed.getAllByText('Missing word')).toHaveLength(2)
  expect(printed.getByText('ظَلَمُواْ')).toBeInTheDocument()
})

it('keeps the explanation covered after crossing from 7:161 and rates the comparison alone', async () => {
  onTestFinished(() => localStorage.clear())
  servePage()
  const order = buildQuestion(buildReadingExample())
  const explanation = buildQuestion(buildExplanationExample())
  server.use(http.get(questions, () => HttpResponse.json([order, explanation])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=171',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 7:161' }))
  const panel = within(await screen.findByRole('dialog'))
  await user.click(panel.getByRole('button', { name: '2:58' }))
  const page = await panel.findByRole('region', { name: 'Page 9' })

  expect(page).not.toHaveTextContent('فَكُلُواْ')

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(page).toHaveTextContent('حِطَّةٞ')
  expect(page).not.toHaveTextContent('فَكُلُواْ')

  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: order.id, rating: 'recalled' },
  ])
})

it('replaces a prompt that quotes the protected order with a neutral choice', async () => {
  const example = buildExplanationExample()
  const saved = example.capture_details.explanation
  const { user } = openReader({
    ...example,
    capture_details: {
      ...example.capture_details,
      explanation: {
        ...saved,
        entry: {
          ...saved.entry,
          recall: { ...saved.entry.recall, prompt: 'Before وقولوا حطة؟' },
        },
      },
    },
  })

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 2:58' }))

  const dialog = await screen.findByRole('dialog')

  expect(dialog).not.toHaveTextContent('وقولوا حطة')
  expect(
    within(dialog).getByRole('button', { name: 'Question 2 · Prompt hidden' }),
  ).toBeVisible()
})

it('offers a return to reading when the only explanation needs correction', async () => {
  servePage()
  const question = buildQuestion({
    ...buildExplanationExample(),
    answer: 'Revised answer',
  })
  server.use(http.get(questions, () => HttpResponse.json([question])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )
  await openStudyTool(user, 'Compare and recall')
  const cue = await screen.findByRole('button', { name: 'Recall 2:58' })

  await user.click(cue)
  const panel = within(await screen.findByRole('dialog'))

  expect(
    panel.getByText('Check the saved answers before recall.'),
  ).toBeVisible()
  expect(
    panel.queryByRole('button', { name: 'Reveal answer' }),
  ).not.toBeInTheDocument()

  await user.click(panel.getByRole('button', { name: 'Return to reading' }))

  expect(cue).toHaveFocus()
})
