import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '../../src/test-server'
import { readStudyReviews } from '../study-review-schedule'
import { buildReadingExample, comparison } from '../test-utils/saved-comparison'
import { buildQuestion, openRecall } from '../test-utils/study-recall-testing'
import { servePage, serveComparison } from '../test-utils/comparison-reader'
import {
  accountId,
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

it('shows only the recall prompt and masks the matched words on both pages', async () => {
  const question = serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 2:58' }))

  const dialog = await screen.findByRole('dialog', {
    name: comparison.entry.recall.prompt,
  })

  const panel = within(dialog)
  const first = await panel.findByRole('region', { name: 'Page 9' })

  expect(first).not.toHaveTextContent('حِطَّةٞ')
  expect(within(first).getAllByText('Missing word')).toHaveLength(6)
  expect(first).not.toHaveTextContent('ٱلۡبَابَ')
  expect(dialog).not.toHaveTextContent(question.question)
  expect(dialog).not.toHaveTextContent(comparison.entry.answer)
  expect(dialog).not.toHaveTextContent('Reading order')
  expect(dialog).not.toHaveTextContent('QUL 1405H')

  await user.click(panel.getByRole('button', { name: '7:161' }))

  const second = await panel.findByRole('region', { name: 'Page 171' })

  expect(within(second).getAllByText('Missing word')).toHaveLength(3)
  expect(second).not.toHaveTextContent('حِطَّةٞ')
  expect(
    panel.queryByText(comparison.entry.recall.reveal),
  ).not.toBeInTheDocument()
})

it('covers the revealed wording again and returns to 7:161 unrated on Escape', async () => {
  serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=171',
  )

  await openStudyTool(user, 'Compare and recall')
  const cue = await screen.findByRole('button', { name: 'Recall 7:161' })
  await user.click(cue)

  const panel = within(await screen.findByRole('dialog'))
  const page = await panel.findByRole('region', { name: 'Page 171' })

  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))

  expect(page).toHaveTextContent('حِطَّةٞ')
  expect(panel.getByText(comparison.entry.recall.reveal)).toBeVisible()
  expect(panel.getByRole('button', { name: 'Try again' })).toHaveFocus()

  await user.keyboard('{Enter}')

  expect(page).not.toHaveTextContent('حِطَّةٞ')
  expect(
    panel.queryByText(comparison.entry.recall.reveal),
  ).not.toBeInTheDocument()
  expect(panel.getByRole('button', { name: 'Reveal answer' })).toHaveFocus()

  await user.click(panel.getByRole('button', { name: '2:58' }))
  await panel.findByRole('region', { name: 'Page 9' })
  await user.keyboard('{Escape}')

  expect(cue).toHaveFocus()
  expect(readStudyReviews(accountId)).toEqual([])
})

it('records one recalled review after a retry and returns focus to page 9', async () => {
  onTestFinished(() => localStorage.clear())
  const question = serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await openStudyTool(user, 'Compare and recall')
  const cue = await screen.findByRole('button', { name: 'Recall 2:58' })
  await user.click(cue)

  const panel = within(await screen.findByRole('dialog'))
  await user.click(panel.getByRole('button', { name: '7:161' }))
  await panel.findByRole('region', { name: 'Page 171' })
  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))
  await user.click(panel.getByRole('button', { name: 'Try again' }))
  await user.click(panel.getByRole('button', { name: 'Reveal answer' }))
  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(cue).toHaveFocus()
  expect(readStudyReviews(accountId)).toMatchObject([
    { questionId: question.id, rating: 'recalled' },
  ])
})

it('removes a difficult comparison from difficult practice after a direct recall', async () => {
  serveComparison()
  const session = openRecall()

  await session.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await session.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  await session.user.click(screen.getByRole('button', { name: 'Try again' }))
  session.unmount()
  sessionStorage.clear()

  const reader = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await openStudyTool(reader.user, 'Compare and recall')
  await reader.user.click(
    await screen.findByRole('button', { name: 'Recall 2:58' }),
  )
  await reader.user.click(
    await screen.findByRole('button', { name: 'Reveal answer' }),
  )
  await reader.user.click(screen.getByRole('button', { name: 'Recalled' }))
  reader.unmount()

  const { user } = openRecall()

  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Choose questions' }),
    'difficult',
  )

  expect(screen.getByRole('status')).toHaveTextContent(
    '0 answered questions available.',
  )
})

it('keeps the answer open for retry when the rating cannot be saved', async () => {
  serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 2:58' }))

  const panel = within(await screen.findByRole('dialog'))
  await user.click(await panel.findByRole('button', { name: 'Reveal answer' }))

  const storage = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementationOnce(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })
  onTestFinished(() => storage.mockRestore())

  await user.click(panel.getByRole('button', { name: 'Recalled' }))

  expect(panel.getByRole('alert')).toHaveTextContent('Could not save')
  expect(panel.getByText(comparison.entry.recall.reveal)).toBeVisible()
  expect(readStudyReviews(accountId)).toEqual([])
})

it('withholds the recall cue for an answer marked for correction', async () => {
  serveComparison([
    ...comparison.entry.details,
    { title: 'Correction', text: 'Check the order.', sourceNumbers: [] },
  ])

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await openStudyTool(user, 'Compare and recall')
  expect(
    await screen.findByRole('button', { name: 'Compare 2:58' }),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Recall 2:58' }),
  ).not.toBeInTheDocument()
})

it('withholds recall when the linked reference is still marked unresolved', async () => {
  servePage()
  const example = buildReadingExample()
  const question = buildQuestion({
    ...example,
    capture_details: {
      ...example.capture_details,
      unlinked_references: [
        { reference: '7:161', message: 'Check the wording.' },
      ],
    },
  })

  server.use(http.get(questions, () => HttpResponse.json([question])))

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await openStudyTool(user, 'Compare and recall')
  expect(
    await screen.findByRole('button', { name: 'Compare 2:58' }),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Recall 2:58' }),
  ).not.toBeInTheDocument()
})

it('blocks practice from 7:161 when the saved excerpt on page 9 disagrees with the print', async () => {
  servePage()
  const example = buildReadingExample()
  const question = buildQuestion({
    ...example,
    capture_details: {
      ...example.capture_details,
      comparison: {
        ...comparison,
        matches: comparison.matches.map((pair) => ({
          ...pair,
          left: pair.left && { ...pair.left, text: 'كلمة' },
        })),
      },
    },
  })

  server.use(http.get(questions, () => HttpResponse.json([question])))

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=171',
  )

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Recall 7:161' }))

  const panel = within(await screen.findByRole('dialog'))

  expect(await panel.findByRole('alert')).toHaveTextContent(
    'Could not verify both passages',
  )
  expect(
    panel.queryByText(comparison.entry.recall.prompt),
  ).not.toBeInTheDocument()
})
