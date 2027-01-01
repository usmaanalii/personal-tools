import { screen, within } from '@testing-library/react'
import '../study-passage-index'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '@prototype/src/test-server'
import { serveComparison, servePage } from '../test-utils/comparison-reader'
import {
  buildExplanationExample,
  buildReadingExample,
  comparison,
} from '../test-utils/saved-comparison'
import { buildSequenceExample } from '../test-utils/saved-sequence'
import previous from '../../public/qul-1405h/p309.json'
import maryam from '../../public/qul-1405h/p310.json'
import { getQulAssetUrl } from '@prototype/src/features/mushaf/mushaf.test-data'
import { readStudyReviews } from '../study-review-schedule'
import {
  accountId,
  questions,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'
import {
  buildQuestion,
  openRecall,
  recallUrl,
} from '../test-utils/study-recall-testing'

function openPractice() {
  const { user, unmount } = openRecall()

  async function press(name: string) {
    await user.click(await screen.findByRole('button', { name }))
  }

  return { press, unmount, user }
}

it('offers no flagged practice after the only flagged question is removed', async () => {
  const removed = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([removed])))
  const { press, unmount } = openPractice()

  await press('Start recall')
  await press('Flag question')
  await press('Reveal answer')
  await press('Recalled')

  expect(screen.getByRole('button', { name: 'Practise flagged' })).toBeVisible()

  unmount()
  server.use(http.get(questions, () => HttpResponse.json([])))
  openRecall()

  expect(await screen.findByText('Practised: 1')).toBeVisible()
  expect(screen.getByText('Flagged: 0')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Practise flagged' }),
  ).not.toBeInTheDocument()
})

it('offers Keep flagged after the final opening of a retried sequence', async () => {
  const sequence = buildQuestion(buildSequenceExample())
  server.use(
    http.get(questions, () => HttpResponse.json([sequence])),
    http.get(getQulAssetUrl('p309.json'), () => HttpResponse.json(previous)),
    http.get(getQulAssetUrl('p310.json'), () => HttpResponse.json(maryam)),
  )

  const { press } = openPractice()

  async function revealSequence() {
    await press('Reveal opening')
    await press('Next step')
    await press('Reveal opening')
  }

  await press('Start recall')
  await press('Flag question')
  await revealSequence()
  await press('Recalled')
  await press('Practise flagged')
  await revealSequence()

  expect(screen.getByRole('button', { name: 'Keep flagged' })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Review tomorrow' }),
  ).not.toBeInTheDocument()
})

it('finishes a paused selection at the starting page without leaving a question to resume', async () => {
  const question = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([question])))
  const original = renderQuranQuestionsRecallPage(`${recallUrl}&page=9`)

  await original.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await original.user.click(
    screen.getByRole('button', { name: 'Flag question' }),
  )
  await original.user.click(screen.getByRole('button', { name: 'Pause' }))
  const finish = screen.getByRole('link', {
    name: 'Finish and return to reading',
  })

  expect(finish).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=9`,
  )

  await original.user.click(finish)
  original.unmount()
  openRecall()

  expect(
    await screen.findByRole('button', { name: 'Start recall' }),
  ).toBeEnabled()
  expect(readStudyReviews(accountId)).toEqual([])
})

it('lets the learner skip an unverifiable flagged comparison without exposing its prompt', async () => {
  serveComparison()
  server.use(http.get(getQulAssetUrl('p171.json'), () => HttpResponse.error()))
  const { press } = openPractice()

  await press('Start recall')
  await press('Flag question')
  await press('7:161')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not verify both passages.',
  )
  expect(
    screen.queryByText(comparison.entry.recall.prompt),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Reveal answer' }),
  ).not.toBeInTheDocument()

  await press('Skip question')

  expect(screen.getByText('Practised: 0')).toBeVisible()
  expect(screen.getByText('Flagged: 0')).toBeVisible()
  expect(screen.getByText('Skipped: 1')).toBeVisible()
  expect(readStudyReviews(accountId)).toEqual([])
})

it.each(['text only', 'with the passage'])(
  'withholds a comparison reveal that quotes the next question’s hidden answer (%s)',
  async (view) => {
    servePage()
    const example = buildReadingExample()
    const explanation = buildExplanationExample()
    const reveal = explanation.capture_details.explanation.entry.recall.reveal
    const entry = {
      ...comparison.entry,
      recall: { ...comparison.entry.recall, reveal },
    }

    const first = buildQuestion({
      ...example,
      capture_details: {
        ...example.capture_details,
        comparison: { ...comparison, entry },
      },
    })

    const next = buildQuestion(explanation)
    server.use(http.get(questions, () => HttpResponse.json([first, next])))
    const { press } = openPractice()

    await press('Start recall')
    await press('Flag question')

    if (view === 'with the passage') {
      await press('2:58')
      await screen.findByRole('region', { name: 'Page 9' })
    }

    await press('Reveal answer')

    expect(screen.queryByText(reveal)).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'This answer would reveal another question.',
    )
    expect(
      screen.queryByRole('button', { name: 'Recalled' }),
    ).not.toBeInTheDocument()

    await press('Skip question')

    expect(
      screen.getByRole('heading', { name: 'Question 2 of 2' }),
    ).toHaveFocus()
  },
)

it('hides a comparison prompt quoting a covered word on entry and on flagged retry', async () => {
  servePage()
  const example = buildReadingExample()
  const prompt = 'What comes before ٱلۡبَابَ?'
  const entry = {
    ...comparison.entry,
    recall: { ...comparison.entry.recall, prompt },
  }

  const item = buildQuestion({
    ...example,
    capture_details: {
      ...example.capture_details,
      comparison: { ...comparison, entry },
    },
  })

  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { press } = openPractice()

  await press('Start recall')

  expect(screen.queryByText(prompt)).not.toBeInTheDocument()

  await press('Flag question')
  await press('Reveal answer')
  await press('Recalled')
  await press('Practise flagged')

  expect(await screen.findByText('Recall the saved explanation.')).toBeVisible()
  expect(screen.queryByText(prompt)).not.toBeInTheDocument()
})

it('counts both passages as one flag and covers both again on retry', async () => {
  serveComparison()
  const { press } = openPractice()

  await press('Start recall')
  await press('Flag question')
  await press('7:161')

  expect(
    await screen.findByRole('region', { name: 'Page 171' }),
  ).not.toHaveTextContent('حِطَّةٞ')
  expect(
    screen.getByRole('button', { name: 'Flag question', pressed: true }),
  ).toBeVisible()

  await press('Reveal answer')

  expect(screen.getByRole('region', { name: 'Page 171' })).toHaveTextContent(
    'حِطَّةٞ',
  )

  await press('Recalled')

  expect(screen.getByText('Flagged: 1')).toBeVisible()

  await press('Practise flagged')

  expect(
    await screen.findByRole('region', { name: 'Page 9' }),
  ).not.toHaveTextContent('ٱلۡبَابَ')

  await press('7:161')

  expect(
    await screen.findByRole('region', { name: 'Page 171' }),
  ).not.toHaveTextContent('حِطَّةٞ')
  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
})

it('keeps the other flagged word on the same aayah covered when revealing the first', async () => {
  servePage()
  const first = buildQuestion({ page: 9, word: '2:58:6', edition: 'qul-1405h' })
  const second = buildQuestion({
    page: 9,
    word: '2:58:12',
    edition: 'qul-1405h',
  })

  server.use(http.get(questions, () => HttpResponse.json([first, second])))
  const { press, user } = openPractice()

  await user.click(await screen.findByRole('radio', { name: 'Missing word' }))
  await press('Start recall')
  await press('Flag question')
  await press('Reveal answer')
  await press('Recalled')
  await press('Flag question')
  await press('Reveal answer')
  await press('Recalled')
  await press('Practise flagged')
  const page = await screen.findByRole('region', { name: 'Page 9' })

  expect(page).not.toHaveTextContent('فَكُلُواْ')
  expect(page).not.toHaveTextContent('ٱلۡبَابَ')
  expect(within(page).getAllByText('Missing word')).toHaveLength(2)

  await press('Reveal answer')

  expect(page).toHaveTextContent('فَكُلُواْ')
  expect(page).not.toHaveTextContent('ٱلۡبَابَ')

  await press('Recalled')
  const next = await screen.findByRole('region', { name: 'Page 9' })

  expect(next).not.toHaveTextContent('ٱلۡبَابَ')

  await press('Reveal answer')

  expect(next).toHaveTextContent('ٱلۡبَابَ')
})

it('resumes the flagged question covered and unrated after retry and pause', async () => {
  const answer = 'Opening words'
  const question = buildQuestion({ answer })
  server.use(http.get(questions, () => HttpResponse.json([question])))
  const { press, unmount } = openPractice()

  await press('Start recall')
  await press('Flag question')
  await press('Reveal answer')
  await press('Cover again')

  expect(screen.queryByText(answer)).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Flag question', pressed: true }),
  ).toBeVisible()

  await press('Reveal answer')
  await press('Pause')

  expect(screen.queryByText(answer)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Resume' })).toHaveFocus()

  await press('Resume')

  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toHaveFocus()
  expect(screen.queryByText(answer)).not.toBeInTheDocument()

  unmount()
  openRecall()

  expect(
    await screen.findByRole('button', { name: 'Flag question', pressed: true }),
  ).toBeVisible()
  expect(screen.queryByText(answer)).not.toBeInTheDocument()
  expect(readStudyReviews(accountId)).toEqual([])
})

it('repeats only flagged questions until the last one is recalled without changing review dates', async () => {
  servePage()
  const location = { page: 9, surah: 2, aayah: 58 }
  const first = buildQuestion({ ...location, answer: 'First explanation' })
  const middle = buildQuestion({ ...location, answer: 'Unflagged explanation' })
  const last = buildQuestion({
    page: 171,
    surah: 7,
    aayah: 161,
    answer: 'Last explanation',
  })

  server.use(
    http.get(questions, () => HttpResponse.json([first, middle, last])),
  )

  const { press } = openPractice()

  await press('Start recall')
  await press('Flag question')
  await press('Reveal answer')
  await press('Recalled')

  expect(await screen.findByRole('region', { name: 'Page 9' })).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Flag question', pressed: false }),
  ).toBeVisible()

  await press('Reveal answer')
  await press('Try again')
  await press('Reveal answer')
  await press('Flag question')

  expect(screen.getByText(last.answer ?? '')).toBeVisible()

  await press('Recalled')
  const reviews = readStudyReviews(accountId)

  expect(screen.getByText('Practised: 3')).toBeVisible()
  expect(screen.getByText('Flagged: 2')).toBeVisible()

  await press('Practise flagged')

  expect(screen.getByRole('heading', { name: 'Question 1 of 2' })).toHaveFocus()
  expect(screen.queryByText(first.answer ?? '')).not.toBeInTheDocument()

  await press('Reveal answer')

  expect(screen.getByText(first.answer ?? '')).toBeVisible()

  await press('Recalled')
  await press('Reveal answer')

  expect(screen.getByText(last.answer ?? '')).toBeVisible()

  await press('Keep flagged')

  expect(screen.getByText('Practised: 2')).toBeVisible()
  expect(screen.getByText('Flagged: 1')).toBeVisible()

  await press('Practise flagged')

  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toHaveFocus()
  expect(screen.queryByText(last.answer ?? '')).not.toBeInTheDocument()

  await press('Reveal answer')

  expect(screen.getByText(last.answer ?? '')).toBeVisible()

  await press('Recalled')

  expect(screen.getByText('Flagged: 0')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Practise flagged' }),
  ).not.toBeInTheDocument()
  expect(readStudyReviews(accountId)).toEqual(reviews)
})

it('keeps the current answer covered and unrated when a flag is added or undone', async () => {
  const answer = 'First explanation'
  const first = buildQuestion({ answer })
  const second = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([first, second])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  const flag = screen.getByRole('button', {
    name: 'Flag question',
    pressed: false,
  })

  await user.click(flag)

  expect(flag).toHaveAttribute('aria-pressed', 'true')
  expect(flag).toHaveFocus()
  expect(screen.queryByText(answer)).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Question 1 of 2' })).toBeVisible()
  expect(readStudyReviews(accountId)).toEqual([])

  await user.keyboard('{Enter}')

  expect(flag).toHaveAttribute('aria-pressed', 'false')
  expect(screen.queryByText(answer)).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Question 1 of 2' })).toBeVisible()
  expect(readStudyReviews(accountId)).toEqual([])
})
