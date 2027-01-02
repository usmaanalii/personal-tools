import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished } from 'vitest'
import isra from '../../public/qul-1405h/p288.json'
import { server } from '../../src/test-server'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import { buildOccurrencesExample } from '../test-utils/saved-occurrences'
import { buildQuestion, openRecall } from '../test-utils/study-recall-testing'
import {
  accountId,
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'
import { readStudyReviews } from '../study-review-schedule'

function serveOccurrences() {
  onTestFinished(() => localStorage.clear())
  mockPageFontAndGetRegistry()
  const example = buildOccurrencesExample()
  const question = buildQuestion(example)
  const { recall } = example.capture_details.occurrences.entry
  server.use(
    http.get(questions, () => HttpResponse.json([question])),
    http.get(getQulAssetUrl('p288.json'), () =>
      HttpResponse.json({ ...isra, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p288.woff2'), buildFontResponse),
  )

  return { example, question, recall }
}

it('focuses the covered passage cue in a dismissible tool and returns to the page menu', async () => {
  const { example } = serveOccurrences()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )
  await user.click(await screen.findByRole('link', { name: example.question }))
  await user.click(await screen.findByRole('button', { name: 'Next match' }))

  await user.click(
    screen.getByRole('button', {
      name: 'Open passage 17:62 · Page 288 · Word 1',
    }),
  )

  expect(
    await screen.findByRole('button', { name: 'Recall 17:62' }),
  ).toHaveFocus()

  await user.keyboard('{Escape}')

  expect(screen.queryByRole('button', { name: 'Recall 17:62' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Page menu' })).toHaveFocus()
})

it('covers all three positions from the middle aayah and rates the revealed question once', async () => {
  const { example, question, recall } = serveOccurrences()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=288',
  )
  await openStudyTool(user, 'Compare and recall')
  const trigger = await screen.findByRole('button', { name: 'Recall 17:62' })

  await user.click(trigger)

  const panel = within(await screen.findByRole('dialog'))
  const page = await panel.findByRole('region', { name: 'Page 288' })

  expect(within(page).getAllByText('Missing word')).toHaveLength(3)
  expect(page).not.toHaveTextContent('قَالَ')
  expect(panel.getByText(recall.prompt)).toBeVisible()
  expect(panel.queryByText(example.answer)).toBeNull()
  expect(panel.queryByText(recall.reveal)).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(panel.getByText(recall.reveal)).toBeVisible()
  expect(within(page).queryByText('Missing word')).toBeNull()
  expect(page).toHaveTextContent('قَالَ')

  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(trigger).toHaveFocus()
  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: question.id, rating: 'recalled' },
  ])
})

it('shows one prompt without the printed answer in library recall and reveals the distinction', async () => {
  const example = buildOccurrencesExample()
  const { recall } = example.capture_details.occurrences.entry
  const question = buildQuestion(example)
  server.use(http.get(questions, () => HttpResponse.json([question])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))

  expect(screen.getByText(recall.prompt)).toBeVisible()
  expect(screen.getByText('Question 1 of 1')).toBeVisible()
  expect(screen.queryByText(/Page 288/)).toBeNull()
  expect(screen.queryByText(recall.reveal)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText(recall.reveal)).toBeVisible()
})

it('starts Study at the middle occurrence and steps to the preceding and following matches', async () => {
  serveOccurrences()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=288',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 17:62' }))
  await user.click(await screen.findByRole('button', { name: 'Study' }))

  const panel = within(screen.getByRole('dialog'))
  expect(panel.getByText('17:62 · Word 1')).toBeVisible()

  await user.click(panel.getByRole('button', { name: 'Previous match' }))

  expect(panel.getByText('17:61 · Word 9')).toBeVisible()

  await user.click(panel.getByRole('button', { name: 'Next match' }))
  await user.click(panel.getByRole('button', { name: 'Next match' }))

  expect(panel.getByText('17:63 · Word 1')).toBeVisible()
})

it('keeps a quoted match out of the library prompt until reveal', async () => {
  const example = buildOccurrencesExample()
  const { recall } = example.capture_details.occurrences.entry
  recall.prompt = 'Where does «قال» appear?'
  server.use(
    http.get(questions, () => HttpResponse.json([buildQuestion(example)])),
  )
  const { user } = openRecall()
  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  expect(screen.getByText('Question 1 of 1')).toBeVisible()
  expect(screen.queryByText(recall.prompt)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  expect(screen.getByText(recall.reveal)).toBeVisible()
})

it('counts three linked aayaat as one page question and saves one review', async () => {
  const { question } = serveOccurrences()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=288',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(
    await screen.findByRole('button', { name: '1 question on page 288' }),
  )
  const panel = within(await screen.findByRole('dialog'))

  expect(panel.getByText('17:61 · 1 question')).toBeVisible()
  expect(panel.getByText('17:62 · 1 question')).toBeVisible()
  expect(panel.getByText('17:63 · 1 question')).toBeVisible()
  expect(panel.queryByText(/قَالَ/)).toBeNull()

  await user.click(panel.getByRole('button', { name: 'Practise page' }))

  expect(panel.getByText('1 of 1')).toBeVisible()

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))
  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(panel.getByText('1 of 1 recalled')).toBeVisible()
  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: question.id },
  ])
})
