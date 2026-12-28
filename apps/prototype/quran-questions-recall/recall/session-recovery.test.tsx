import { screen } from '@testing-library/react'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { mockPageFontAndGetRegistry } from '@prototype/src/features/mushaf/mushaf.test-data'
import {
  buildQuestion,
  openRecall,
  recallUrl,
} from '../test-utils/study-recall-testing'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'

beforeEach(() => {
  mockPageFontAndGetRegistry()
})

it('keeps the question in difficult practice until it is rated Recalled', async () => {
  const difficult = buildQuestion({ answer: 'Explanation to practise again.' })
  const recalled = buildQuestion({ answer: 'Explanation already recalled.' })
  const unrated = buildQuestion()
  server.use(
    http.get(questions, () =>
      HttpResponse.json([recalled, difficult, unrated]),
    ),
  )

  const original = openRecall()

  await original.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await original.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  await original.user.click(screen.getByRole('button', { name: 'Recalled' }))
  await original.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  await original.user.click(screen.getByRole('button', { name: 'Try again' }))
  original.unmount()
  sessionStorage.clear()
  const { user } = openRecall()

  await user.selectOptions(
    await screen.findByRole('combobox', { name: 'Choose questions' }),
    'difficult',
  )
  expect(screen.getByRole('status')).toHaveTextContent(
    '1 answered question available.',
  )
  await user.click(screen.getByRole('button', { name: 'Start recall' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
  expect(screen.getByText(difficult.answer ?? '')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Recalled' }))
  await user.click(screen.getByRole('button', { name: 'Practise again' }))

  expect(screen.getByRole('status')).toHaveTextContent(
    '0 answered questions available.',
  )
})

it('blocks stale difficult practice when storage fails and restores all questions on clear', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await user.click(screen.getByRole('button', { name: 'Practise again' }))

  const selection = screen.getByRole('combobox', { name: 'Choose questions' })
  const start = screen.getByRole('button', { name: 'Start recall' })
  const blocked = vi
    .spyOn(Storage.prototype, 'getItem')
    .mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'SecurityError')
    })

  onTestFinished(() => blocked.mockRestore())

  await user.selectOptions(selection, 'difficult')

  expect(start).toBeDisabled()
  expect(screen.getByRole('status')).toHaveTextContent(
    'Could not load difficult questions. Choose another group or clear selection.',
  )
  expect(
    screen.queryByText(/answered questions? available/),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Clear selection' }))

  expect(selection).toHaveFocus()
  expect(start).toBeEnabled()
  expect(screen.getByRole('status')).toHaveTextContent(
    '1 answered question available.',
  )
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('counts Try again in the summary when the browser cannot save difficult questions', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { user } = openRecall()
  const start = await screen.findByRole('button', { name: 'Start recall' })
  const setItem = Storage.prototype.setItem
  const blocked = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(function (this: Storage, key, value) {
      if (this === localStorage)
        throw new DOMException('Storage unavailable', 'SecurityError')

      setItem.call(this, key, value)
    })

  onTestFinished(() => blocked.mockRestore())

  await user.click(start)
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not update difficult questions in this browser.',
  )
  expect(screen.getByText('Try again: 1')).toBeVisible()
})

it('resumes at the next question after refresh and counts each rating once in the summary', async () => {
  const first = buildQuestion({ answer: 'First example answer.' })
  const second = buildQuestion({ answer: 'Second example answer.' })
  server.use(http.get(questions, () => HttpResponse.json([first, second])))
  const original = openRecall()

  await original.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await original.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  await original.user.dblClick(screen.getByRole('button', { name: 'Recalled' }))
  original.unmount()
  const refreshed = renderQuranQuestionsRecallPage(recallUrl)

  expect(
    await screen.findByRole('heading', { name: 'Question 2 of 2' }),
  ).toBeVisible()
  expect(screen.queryByText(first.answer ?? '')).not.toBeInTheDocument()

  await refreshed.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  expect(screen.getByText(second.answer ?? '')).toBeVisible()

  await refreshed.user.click(screen.getByRole('button', { name: 'Try again' }))

  expect(screen.getByRole('heading', { name: 'Session summary' })).toHaveFocus()
  expect(screen.getByText('Recalled: 1')).toBeVisible()
  expect(screen.getByText('Try again: 1')).toBeVisible()
})

it('skips a removed question after refresh and keeps the recorded ratings', async () => {
  const first = buildQuestion()
  const removed = buildQuestion()
  const last = buildQuestion({ answer: 'Last example answer.' })
  server.use(
    http.get(questions, () => HttpResponse.json([first, removed, last])),
  )
  const original = openRecall()

  await original.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await original.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  await original.user.click(screen.getByRole('button', { name: 'Recalled' }))
  original.unmount()
  server.use(http.get(questions, () => HttpResponse.json([first, last])))
  const refreshed = openRecall()

  expect(
    await screen.findByText('This question is no longer available.'),
  ).toBeVisible()

  await refreshed.user.click(
    screen.getByRole('button', { name: 'Skip question' }),
  )
  expect(screen.getByRole('heading', { name: 'Question 3 of 3' })).toHaveFocus()

  await refreshed.user.click(
    screen.getByRole('button', { name: 'Reveal answer' }),
  )
  expect(screen.getByText(last.answer ?? '')).toBeVisible()

  await refreshed.user.click(screen.getByRole('button', { name: 'Recalled' }))

  expect(screen.getByText('Recalled: 2')).toBeVisible()
  expect(screen.getByText('Skipped: 1')).toBeVisible()
})

it('starts a fresh session after completing the previous one', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Recalled' }))
  await user.click(screen.getByRole('button', { name: 'Practise again' }))

  expect(screen.getByRole('heading', { name: 'Practise recall' })).toHaveFocus()
  expect(
    screen.queryByRole('heading', { name: 'Session summary' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Start recall' }))

  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
  expect(screen.queryByText(item.answer ?? '')).not.toBeInTheDocument()
})

it('warns that progress may be lost but still counts a recall when storage is blocked', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { user } = openRecall()
  const start = await screen.findByRole('button', { name: 'Start recall' })
  const blocked = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'SecurityError')
    })
  onTestFinished(() => blocked.mockRestore())

  await user.click(start)

  expect(screen.getByRole('status')).toHaveTextContent(
    'Progress since the last save will be lost if you refresh.',
  )
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
  await user.click(screen.getByRole('button', { name: 'Recalled' }))

  expect(screen.getByText('Recalled: 1')).toBeVisible()
})
