import { fireEvent, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '@prototype/src/test-server'
import { servePage } from '../test-utils/comparison-reader'
import { getQulPassagePage } from '@prototype/src/features/mushaf/qul-passage-page'
import { buildReadingExample, comparison } from '../test-utils/saved-comparison'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import ten from '../../public/qul-1405h/p10.json'
import eleven from '../../public/qul-1405h/p11.json'
import {
  accountId,
  questions,
} from '../test-utils/quran-questions-recall-testing'
import { readStudyReviews } from '../study-review-schedule'
import { buildQuestion, openRecall } from '../test-utils/study-recall-testing'

async function expectProgress(page: number, question: number, total: number) {
  expect(
    await screen.findByText(`Question ${question} of ${total}`),
  ).toBeVisible()
  expect(screen.getByText(`Page ${page}`)).toBeVisible()
}

function buildRangeQuestions() {
  return [58, 59, 60, 62, 63, 64, 70, 71].map((aayah) =>
    buildQuestion({
      question: `Opening of 2:${aayah}?`,
      answer: `Answer for 2:${aayah}`,
      edition: 'qul-1405h',
      page: getQulPassagePage(`2:${aayah}:1`),
      surah: 2,
      aayah,
      word: `2:${aayah}:1`,
    }),
  )
}

async function chooseRange(entries = buildRangeQuestions()) {
  servePage()
  for (const page of [ten, eleven]) {
    server.use(
      http.get(getQulAssetUrl(`p${page.page}.json`), () =>
        HttpResponse.json({ ...page, fontIntegrity }),
      ),
      http.get(getQulAssetUrl(`p${page.page}.woff2`), buildFontResponse),
    )
  }

  server.use(http.get(questions, () => HttpResponse.json(entries)))
  const practice = openRecall()
  const { user } = practice

  await user.selectOptions(
    await screen.findByLabelText('Choose questions'),
    'Page range',
  )

  async function change(name: string, value: string) {
    const field = screen.getByLabelText(name)

    await user.clear(field)
    await user.type(field, value)
  }

  await change('From page', '9')
  await change('To page', '11')

  async function press(name: string) {
    await user.click(await screen.findByRole('button', { name }))
  }

  return { ...practice, change, press }
}

it('counts distinct answered questions in the selected edition for inclusive bounds and a single page', async () => {
  const entries = buildRangeQuestions()
  const linked = buildQuestion({
    passages: [
      {
        surah: 2,
        start: 58,
        end: 58,
        location: { page: 9, edition: 'qul-1405h', occurrence: 2 },
      },
      {
        surah: 2,
        start: 62,
        end: 62,
        location: { page: 10, edition: 'qul-1405h', occurrence: 2 },
      },
    ],
  })

  const { change } = await chooseRange([
    ...entries,
    linked,
    buildQuestion({
      page: 9,
      edition: 'qul-1421h',
      word: '2:58:3',
      surah: 2,
      aayah: 58,
    }),
  ])

  expect(screen.getByText('3 pages · 9 questions')).toBeVisible()

  await change('From page', '10')

  expect(screen.getByText('2 pages · 6 questions')).toBeVisible()

  await change('To page', '10')

  expect(screen.getByText('1 page · 4 questions')).toBeVisible()
})

it('distinguishes reversed or out-of-book bounds from a page without questions', async () => {
  const { change } = await chooseRange()

  await change('From page', '12')

  expect(screen.getByText('Enter pages 1–604 in reading order.')).toBeVisible()

  await change('To page', '605')

  expect(screen.getByText('Enter pages 1–604 in reading order.')).toBeVisible()

  await change('To page', '12')

  expect(screen.getByText('No answered questions in this range.')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Start range' }),
  ).not.toBeInTheDocument()
})

it('previews all three opening words covered and moves the covered preview when the start changes', async () => {
  const { change } = await chooseRange()

  expect(await screen.findAllByText('Missing word')).toHaveLength(3)
  expect(screen.getByText('Page 9')).toBeVisible()

  await change('From page', '10')

  expect(await screen.findAllByText('Missing word')).toHaveLength(3)
  expect(screen.getByText('Page 10')).toBeVisible()
})

it('keeps the start page after previewing a gap and the last covered page', async () => {
  const entries = buildRangeQuestions().filter(({ page }) => page !== 10)
  const { user, press } = await chooseRange(entries)

  await press('Next page')

  expect(await screen.findByRole('region', { name: 'Page 10' })).toBeVisible()
  expect(screen.getByLabelText('From page')).toHaveValue(9)

  await user.keyboard('{ArrowLeft}')

  expect(await screen.findByRole('region', { name: 'Page 11' })).toBeVisible()
  expect(screen.getAllByText('Missing word')).toHaveLength(2)

  await press('Start range')

  expect(await screen.findByText('Opening of 2:58?')).toBeVisible()
})

it('swipes to a covered page and refocuses the original page without revealing or rating the question', async () => {
  const { press, change } = await chooseRange()
  await change('From page', '10')
  await press('Start range')
  await press('Reveal answer')
  const page = await screen.findByRole('region', { name: 'Page 10' })

  fireEvent.touchStart(page, { touches: [{ clientX: 80, clientY: 120 }] })
  fireEvent.touchEnd(page, {
    touches: [],
    changedTouches: [{ clientX: 220, clientY: 120 }],
  })

  expect(await screen.findByRole('region', { name: 'Page 11' })).toBeVisible()
  expect(screen.getAllByText('Missing word')).toHaveLength(2)
  expect(screen.queryByText('Answer for 2:62')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Recalled' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Flag question' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()

  await press('Return to question 1')

  expect(screen.getByRole('heading', { name: 'Page 10' })).toHaveFocus()
  expect(await screen.findByText('Opening of 2:62?')).toBeVisible()
  expect(await screen.findAllByText('Missing word')).toHaveLength(3)
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
  expect(readStudyReviews(accountId)).toHaveLength(0)
})

it('keeps pending words covered on both page turns and summarises eight recalls with one review date', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  vi.setSystemTime(new Date(2027, 0, 1, 12))
  const entries = buildRangeQuestions()
  const { press } = await chooseRange([...entries].reverse())

  await press('Start range')

  for (const [index, question] of entries.entries()) {
    expect(await screen.findByText(question.question)).toBeVisible()
    expect(screen.getByText(`Page ${question.page}`)).toBeVisible()
    expect(screen.getByText(`Question ${index + 1} of 8`)).toBeVisible()
    expect(await screen.findAllByText('Missing word')).toHaveLength(
      entries.slice(index).filter((entry) => entry.page === question.page)
        .length,
    )

    await press('Reveal answer')

    expect(screen.getByText(String(question.answer))).toBeVisible()

    await press('Recalled')
  }

  expect(screen.getByRole('heading', { name: '8 of 8 recalled' })).toBeVisible()
  expect(screen.getByText('Pages 9–11')).toBeVisible()
  expect(screen.getByText('Next review 2 January')).toBeVisible()
  expect(screen.queryByText(/is due/)).not.toBeInTheDocument()
  expect(
    screen.queryByText(/Flagged|Skipped|Try again/i),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Return to reading' })).toBeVisible()
  expect(readStudyReviews(accountId)).toHaveLength(8)
}, 15000)

it('skips a gap, resumes covered after pause and refresh, and retries, repeats or changes range without another rating', async () => {
  const entries = buildRangeQuestions().filter(
    ({ aayah }) => aayah === 58 || aayah === 70,
  )
  const { press, unmount } = await chooseRange(entries)

  await press('Start range')
  await press('Reveal answer')
  await press('Recalled')
  await press('Reveal answer')
  await press('Pause')

  expect(screen.queryByText('Answer for 2:70')).not.toBeInTheDocument()
  expect(screen.getByText('Pages 9–11 · Question 2 of 2')).toBeVisible()

  await press('Resume')

  expect(await screen.findByText('Missing word')).toBeVisible()

  unmount()
  openRecall()

  await expectProgress(11, 2, 2)
  expect(await screen.findByText('Missing word')).toBeVisible()

  await press('Reveal answer')
  await press('Try again')

  expect(screen.getByText('Missing word')).toBeVisible()
  expect(readStudyReviews(accountId)).toHaveLength(1)

  await press('Reveal answer')
  await press('Recalled')
  await press('Repeat range')

  await expectProgress(9, 1, 2)

  await press('Pause')
  await press('Change range')

  expect(screen.getByLabelText('From page')).toHaveValue(9)
  expect(screen.getByLabelText('To page')).toHaveValue(11)
  expect(readStudyReviews(accountId)).toHaveLength(2)
})

it('waits for a failed page to be retried before offering a reveal at the same position', async () => {
  const { press } = await chooseRange(
    buildRangeQuestions().filter(({ aayah }) => aayah === 70),
  )
  server.use(
    http.get(getQulAssetUrl('p11.json'), () => HttpResponse.error(), {
      once: true,
    }),
  )

  await press('Start range')

  expect(await screen.findByText('Page 11 could not be loaded.')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Reveal answer' }),
  ).not.toBeInTheDocument()

  await press('Retry')

  expect(await screen.findByText('Missing word')).toBeVisible()
  await expectProgress(11, 1, 1)
  expect(readStudyReviews(accountId)).toEqual([])
})

it('covers both comparison excerpts and returns from the linked page to the same question before advancing', async () => {
  const { press } = await chooseRange([
    buildQuestion(buildReadingExample()),
    ...buildRangeQuestions().filter(({ aayah }) => aayah === 59),
  ])

  expect(await screen.findAllByText('Missing word')).toHaveLength(7)
  expect(screen.queryByText('حِطَّةٞ')).not.toBeInTheDocument()

  await press('Start range')
  await press('7:161')

  expect(await screen.findByRole('region', { name: 'Page 171' })).toBeVisible()
  expect(screen.getAllByText('Missing word')).toHaveLength(3)
  expect(screen.getByText('Page 9 · Question 1 of 2')).toBeVisible()

  await press('2:58')

  expect(await screen.findAllByText('Missing word')).toHaveLength(7)

  await press('Reveal answer')

  expect(screen.getByText(comparison.entry.recall.reveal)).toBeVisible()
  expect(screen.getAllByText('Missing word')).toHaveLength(1)

  await press('Recalled')

  await expectProgress(9, 2, 2)
  expect(readStudyReviews(accountId)).toHaveLength(1)
})

it('hides a prompt quoting its target and blocks an answer that gives away the next question', async () => {
  const first = buildQuestion({
    page: 9,
    edition: 'qul-1405h',
    word: '2:58:1',
    surah: 2,
    aayah: 58,
    question: 'What follows وَإِذۡ?',
    answer: 'The next answer is فَبَدَّلَ',
  })

  const { press } = await chooseRange([
    first,
    ...buildRangeQuestions().filter(({ aayah }) => aayah === 59),
  ])

  await press('Start range')

  expect(await screen.findByText('Recall the covered wording.')).toBeVisible()
  expect(screen.queryByText(first.question)).not.toBeInTheDocument()

  await press('Reveal answer')

  expect(screen.queryByText(String(first.answer))).not.toBeInTheDocument()
  expect(screen.getByText(/would reveal another question/)).toBeVisible()
  expect(screen.getAllByText('Missing word')).toHaveLength(2)

  await press('Skip question')

  await expectProgress(9, 2, 2)
  expect(readStudyReviews(accountId)).toHaveLength(0)
})

it('excludes disputed and superseded comparison answers from the range count', async () => {
  const disputed = buildQuestion(
    buildReadingExample([
      {
        title: 'Disputed',
        text: 'Check the second passage.',
        sourceNumbers: [],
      },
    ]),
  )
  const superseded = buildQuestion({
    ...buildReadingExample(),
    answer: 'Revised answer.',
  })

  await chooseRange([
    disputed,
    superseded,
    buildQuestion(buildReadingExample()),
  ])

  expect(screen.getByText('3 pages · 1 question')).toBeVisible()
})

it('offers an unrated skip if the saved question moved outside the range during recovery', async () => {
  const first = buildQuestion(buildReadingExample())
  const { press, unmount } = await chooseRange([first])

  await press('Start range')
  unmount()

  const moved = buildQuestion({ id: first.id, edition: 'qul-1405h', page: 12 })
  server.use(http.get(questions, () => HttpResponse.json([moved])))
  openRecall()

  expect(
    await screen.findByText('This question is no longer available.'),
  ).toBeVisible()

  await press('Skip question')

  expect(screen.getByText('Skipped: 1')).toBeVisible()
  expect(readStudyReviews(accountId)).toHaveLength(0)
})

it('keeps the full range available after a flagged retry without rescheduling the answer', async () => {
  const { press } = await chooseRange(
    buildRangeQuestions().filter(({ page }) => page === 11),
  )

  await press('Start range')
  await press('Flag question')
  await press('Reveal answer')
  await press('Recalled')
  await press('Reveal answer')
  await press('Recalled')
  await press('Practise flagged (1)')
  await press('Reveal answer')
  await press('Keep flagged')

  expect(
    screen.getByRole('button', { name: 'Practise flagged (1)' }),
  ).toBeVisible()
  expect(screen.queryByText(/^Next review/)).not.toBeInTheDocument()

  await press('Repeat range')

  await expectProgress(11, 1, 2)
  expect(readStudyReviews(accountId)).toHaveLength(2)
})

it('covers a saved aayah answer without a word link until its turn in reading order', async () => {
  const later = buildQuestion({
    page: 9,
    edition: 'qul-1405h',
    surah: 2,
    aayah: 59,
    question: 'What opens the next aayah?',
    answer: 'فَبَدَّلَ ٱلَّذِينَ',
  })

  const { press } = await chooseRange([
    later,
    ...buildRangeQuestions().filter(({ aayah }) => aayah === 58),
  ])

  expect(await screen.findAllByText('Missing word')).toHaveLength(3)

  await press('Start range')
  await press('Reveal answer')

  expect(screen.getByText('Answer for 2:58')).toBeVisible()
  expect(screen.getAllByText('Missing word')).toHaveLength(2)
})

it('shows page progress for the shortened range and exits a revealed question without saving it', async () => {
  const { change, press, user, unmount } = await chooseRange()

  await change('From page', '10')
  await press('Start range')

  await expectProgress(10, 1, 5)
  expect(screen.getByText('Pages 10–11')).toBeVisible()
  expect(
    screen.queryByRole('link', { name: 'Finish and return to reading' }),
  ).not.toBeInTheDocument()

  await press('Reveal answer')
  await press('Pause')
  await user.click(
    screen.getByRole('link', { name: 'Finish and return to reading' }),
  )
  unmount()
  openRecall()

  expect(await screen.findByLabelText('Choose questions')).toBeVisible()
  expect(readStudyReviews(accountId)).toHaveLength(0)
})

it('covers a revealed comparison again when switching to the other passage', async () => {
  const { press } = await chooseRange([buildQuestion(buildReadingExample())])

  await press('Start range')
  await press('Reveal answer')
  await press('7:161')

  expect(await screen.findByRole('region', { name: 'Page 171' })).toBeVisible()
  expect(
    screen.queryByText(comparison.entry.recall.reveal),
  ).not.toBeInTheDocument()
  expect(screen.getAllByText('Missing word')).toHaveLength(3)
  expect(readStudyReviews(accountId)).toHaveLength(0)
})
