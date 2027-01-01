import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished } from 'vitest'
import { server } from '../../src/test-server'
import { readStudyReviews } from '../study-review-schedule'
import { serveComparison, servePage } from '../test-utils/comparison-reader'
import { buildPageExamples } from '../test-utils/page-practice'
import {
  buildExplanationExample,
  buildReadingExample,
} from '../test-utils/saved-comparison'
import { buildQuestion } from '../test-utils/study-recall-testing'
import {
  accountId,
  openStudyTool,
  questions,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

async function openPagePractice() {
  onTestFinished(() => localStorage.clear())
  servePage()
  const items = buildPageExamples().map((example) => buildQuestion(example))
  server.use(http.get(questions, () => HttpResponse.json(items)))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await screen.findByRole('region', { name: 'Page 9' }, { timeout: 5000 })
  await openStudyTool(user, 'Compare and recall')
  const cue = await screen.findByRole('button', {
    name: '4 questions on page 9',
  })

  await user.click(cue)
  const dialog = await screen.findByRole('dialog')

  return { user, items, cue, dialog, panel: within(dialog) }
}

it('keeps later answers covered and records four recalls in page order before returning focus', async () => {
  const { user, items, cue, dialog, panel } = await openPagePractice()

  expect(panel.getByText('وَإِذۡ قُلۡنَا ٱدۡخُلُواْ')).toBeVisible()
  expect(panel.getByText('فَبَدَّلَ ٱلَّذِينَ ظَلَمُواْ')).toBeVisible()
  expect(dialog).not.toHaveTextContent('فَكُلُواْ')
  expect(dialog).not.toHaveTextContent('قَوۡلًا')

  await user.click(panel.getByRole('button', { name: 'Practise page' }))

  const answers = ['وَقُولُواْ حِطَّةٞ', 'فَكُلُواْ', 'قَوۡلًا', 'لِقَوۡمِهِۦ']

  for (const [index, answer] of answers.entries()) {
    expect(panel.getByText(`${index + 1} of 4`)).toBeVisible()
    expect(dialog).not.toHaveTextContent(answer)

    await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

    expect(dialog).toHaveTextContent(answer)

    for (const pending of answers.slice(index + 1))
      expect(dialog).not.toHaveTextContent(pending)

    await user.click(panel.getByRole('button', { name: 'Recalled' }))
  }

  expect(panel.getByText('4 of 4 recalled')).toBeVisible()
  expect(await panel.findByRole('region', { name: 'Page 9' })).toBeVisible()
  expect(panel.getAllByText('Missing word')).toHaveLength(9)
  expect(
    readStudyReviews(accountId).map(({ questionId }) => questionId),
  ).toEqual([items[1]?.id, items[2]?.id, items[3]?.id, items[0]?.id])

  await user.click(panel.getByRole('button', { name: 'Return to page 9' }))

  expect(cue).toHaveFocus()
})

it('retries the chosen prompt under cover and counts only that question', async () => {
  const { user, items, panel, dialog } = await openPagePractice()
  const prompt = 'How does the command to eat begin?'

  await user.click(panel.getByRole('button', { name: prompt }))
  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(dialog).toHaveTextContent('فَكُلُواْ')
  expect(dialog).not.toHaveTextContent('حِطَّةٞ')

  await user.click(panel.getByRole('button', { name: 'Try again' }))

  expect(panel.getByRole('heading', { name: prompt })).toBeVisible()
  expect(panel.getByText('1 of 1')).toBeVisible()
  expect(dialog).not.toHaveTextContent('فَكُلُواْ')
  expect(readStudyReviews(accountId)).toEqual([])

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))
  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(panel.getByText('1 of 1 recalled')).toBeVisible()
  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: items[2]?.id },
  ])
})

it('shows the count for each aayah and finishes after the two questions on 2:58', async () => {
  const { user, items, panel } = await openPagePractice()

  expect(panel.getByText('2:59 · 1 question')).toBeVisible()
  expect(panel.getByText('2:60 · 1 question')).toBeVisible()

  await user.click(
    panel.getByRole('button', { name: 'Practise 2:58 · 2 questions' }),
  )

  for (const position of [1, 2]) {
    expect(panel.getByText(`${position} of 2`)).toBeVisible()

    await user.click(panel.getByRole('button', { name: 'Reveal answer' }))
    await user.click(panel.getByRole('button', { name: 'Recalled' }))
  }

  expect(panel.getByText('2 of 2 recalled')).toBeVisible()
  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: items[1]?.id },
    { questionId: items[2]?.id },
  ])
})

it('opens a comparison-only page from its linked marker and returns there on Escape', async () => {
  serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  const marker = await screen.findByRole(
    'button',
    {
      name: 'Aayah 2:58 · 1 question',
    },
    { timeout: 5000 },
  )

  await user.click(marker)

  const panel = within(await screen.findByRole('dialog', { name: 'Page 9' }))

  expect(panel.getByText('2:58 · 1 question')).toBeVisible()
  expect(panel.queryByText(/حِطَّةٞ/)).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Practise page' }))

  expect(panel.getByText('1 of 1')).toBeVisible()
  expect(panel.getAllByText('Missing word')).toHaveLength(6)

  await user.keyboard('{Escape}')

  expect(marker).toHaveFocus()
  expect(screen.getByRole('region', { name: 'Page 9' })).toBeVisible()
})

it('lets a learner skip a protected answer without counting it as recalled', async () => {
  onTestFinished(() => localStorage.clear())
  servePage()
  const example = buildExplanationExample()
  const saved = example.capture_details.explanation
  const blocked = buildQuestion({
    ...example,
    capture_details: {
      ...example.capture_details,
      explanation: {
        ...saved,
        entry: {
          ...saved.entry,
          recall: { ...saved.entry.recall, reveal: 'Compare with وقولوا حطة.' },
        },
      },
    },
  })

  const comparison = buildQuestion(buildReadingExample())
  server.use(
    http.get(questions, () => HttpResponse.json([blocked, comparison])),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await user.click(
    await screen.findByRole('button', { name: 'Aayah 2:58 · 2 questions' }),
  )

  const dialog = await screen.findByRole('dialog')
  const panel = within(dialog)
  await user.click(panel.getByRole('button', { name: 'Practise page' }))
  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(dialog).not.toHaveTextContent('وقولوا حطة')
  expect(dialog).not.toHaveTextContent('حِطَّةٞ')

  await user.click(panel.getByRole('button', { name: 'Skip question' }))

  expect(panel.getByText('2 of 2')).toBeVisible()
  expect(dialog).not.toHaveTextContent('فَكُلُواْ')

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))
  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(panel.getByText('1 of 2 recalled')).toBeVisible()
  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: comparison.id },
  ])
})

it('leaves an empty page readable without offering practice', async () => {
  servePage()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  const page = await screen.findByRole('region', { name: 'Page 9' })

  await openStudyTool(user, 'Compare and recall')

  expect(page).toHaveTextContent('فَكُلُواْ')
  expect(within(page).getByRole('button', { name: 'Aayah 2:58' })).toBeVisible()
  expect(
    screen.getByText('No comparisons or recall prompts on this page.'),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: /questions? on page 9/ }),
  ).toBeNull()
})
