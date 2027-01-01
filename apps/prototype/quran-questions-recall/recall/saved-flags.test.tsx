import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import { server } from '@prototype/src/test-server'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import eleven from '../../public/qul-1405h/p11.json'
import isra from '../../public/qul-1405h/p288.json'
import maryam from '../../public/qul-1405h/p310.json'
import { studyPath } from '@prototype/src/features/study/study-question-client'
import { servePage } from '../test-utils/comparison-reader'
import { buildQuestion, openRecall } from '../test-utils/study-recall-testing'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

const flagsUrl = `${studyPath}?view=flags&page=9`

async function flagQuestions() {
  servePage()

  for (const page of [eleven, isra, maryam]) {
    server.use(
      http.get(getQulAssetUrl(`p${page.page}.json`), () =>
        HttpResponse.json({ ...page, fontIntegrity }),
      ),
      http.get(getQulAssetUrl(`p${page.page}.woff2`), buildFontResponse),
    )
  }

  const items = [
    { page: 9, surah: 2, aayah: 58 },
    { page: 11, surah: 2, aayah: 70 },
    { page: 288, surah: 17, aayah: 59 },
    { page: 310, surah: 19, aayah: 65 },
  ].map(({ page, surah, aayah }) =>
    buildQuestion({
      page,
      surah,
      aayah,
      edition: 'qul-1405h',
      word: `${surah}:${aayah}:1`,
      question: `Opening of ${surah}:${aayah}?`,
      answer: `Answer for ${surah}:${aayah}`,
    }),
  )

  server.use(http.get(questions, () => HttpResponse.json(items)))
  const first = openRecall()
  const press = async (name: string) =>
    first.user.click(await screen.findByRole('button', { name }))

  await press('Start recall')

  for (const item of items) {
    await screen.findByText(`${item.surah}:${item.aayah}`)
    await press('Flag question')
    await press('Reveal answer')
    await press('Recalled')
  }

  first.unmount()
  sessionStorage.clear()

  return { press, items }
}

it('covers the first saved target and counts only pages with flags in the chosen range', async () => {
  await flagQuestions()
  const { user } = renderQuranQuestionsRecallPage(flagsUrl)

  expect(await screen.findByText('4 pages · 4 questions')).toBeVisible()
  expect(await screen.findByText('Missing word')).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'Read without rating' }),
  ).toHaveAttribute('href', `${studyPath}?page=9`)

  await user.selectOptions(screen.getByLabelText('Review scope'), 'Page range')
  await user.type(screen.getByLabelText('From page'), '9')
  await user.type(screen.getByLabelText('To page'), '11')

  expect(screen.getByText('2 pages · 2 questions')).toBeVisible()
  expect(
    await screen.findByRole('button', { name: 'Start review' }),
  ).toBeEnabled()
})

it('jumps from page 9 to 11 and reopens only the kept flag and the two outside the range', async () => {
  const { press } = await flagQuestions()
  const review = renderQuranQuestionsRecallPage(flagsUrl)
  const { user } = review

  await user.selectOptions(
    await screen.findByLabelText('Review scope'),
    'Page range',
  )
  await user.type(screen.getByLabelText('From page'), '9')
  await user.type(screen.getByLabelText('To page'), '11')
  await press('Start review')
  await press('Reveal answer')
  await press('Recalled')

  expect(await screen.findByText('Page 11 · Question 2 of 2')).toBeVisible()
  expect(screen.getByText('2 of 2 pages')).toBeVisible()

  await press('Reveal answer')
  await press('Keep flagged')

  expect(
    screen.getByText('1 still flagged in this range · 2 outside'),
  ).toBeVisible()

  review.unmount()
  sessionStorage.clear()
  const reopened = renderQuranQuestionsRecallPage(flagsUrl)

  expect(await screen.findByText('3 pages · 3 questions')).toBeVisible()

  await press('Start review')

  for (const [index, page] of [11, 288, 310].entries()) {
    expect(
      await screen.findByText(`Page ${page} · Question ${index + 1} of 3`),
    ).toBeVisible()

    await press('Reveal answer')
    await press('Recalled')
  }

  expect(screen.getByText('No flags left in this edition.')).toBeVisible()

  reopened.unmount()
  renderQuranQuestionsRecallPage(flagsUrl)

  expect(
    await screen.findByText('No saved flags in this edition.'),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Start review' }),
  ).not.toBeInTheDocument()
})

it('excludes another learner’s flags and removed questions when returning midway', async () => {
  const { items, press } = await flagQuestions()
  const review = renderQuranQuestionsRecallPage(flagsUrl)
  await press('Start review')
  await press('Reveal answer')
  await press('Recalled')
  review.unmount()

  const other = renderQuranQuestionsRecallPage(
    flagsUrl,
    undefined,
    crypto.randomUUID(),
  )

  expect(await screen.findByText('Saved flags (0)')).toBeVisible()

  other.unmount()
  server.use(
    http.get(questions, () =>
      HttpResponse.json(items.filter((item) => item.page !== 11)),
    ),
  )
  renderQuranQuestionsRecallPage(flagsUrl)

  expect(await screen.findByText('Saved flags (2)')).toBeVisible()
  expect(await screen.findByText('Page 288')).toBeVisible()
})

it('shows the existing flag in a fresh session and removes it without a rating', async () => {
  await flagQuestions()
  const { user, unmount } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  await user.click(
    screen.getByRole('button', { name: 'Flag question', pressed: true }),
  )
  unmount()
  sessionStorage.clear()
  renderQuranQuestionsRecallPage(flagsUrl)

  expect(await screen.findByText('Saved flags (3)')).toBeVisible()
  expect(await screen.findByText('Page 11')).toBeVisible()
})

it('explains an empty selection and offers no review for page 10', async () => {
  await flagQuestions()
  const { user } = renderQuranQuestionsRecallPage(flagsUrl)

  await user.selectOptions(
    await screen.findByLabelText('Review scope'),
    'Page range',
  )
  await user.type(screen.getByLabelText('From page'), '10')
  await user.type(screen.getByLabelText('To page'), '10')

  expect(
    screen.getByText(
      'No saved flags in this range. Try other pages or the entire Mushaf.',
    ),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Start review' }),
  ).not.toBeInTheDocument()
})

it('shows one saved flag in the reader menu after closing an unrated question', async () => {
  servePage()
  const item = buildQuestion({
    page: 9,
    edition: 'qul-1405h',
    surah: 2,
    aayah: 58,
    word: '2:58:1',
  })

  server.use(http.get(questions, () => HttpResponse.json([item])))
  const first = openRecall()

  await first.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await first.user.click(screen.getByRole('button', { name: 'Flag question' }))
  first.unmount()
  sessionStorage.clear()
  const reader = renderQuranQuestionsRecallPage(`${studyPath}?page=9`)
  await reader.user.click(
    await screen.findByRole('button', { name: 'Page menu' }),
  )

  expect(
    await screen.findByRole('link', { name: 'Saved flags (1)' }),
  ).toHaveAttribute('href', flagsUrl)
})

it('keeps the flag selected and warns when the browser rejects a flag write', async () => {
  const item = buildQuestion()
  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { user } = openRecall()
  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  const write = Storage.prototype.setItem
  const blocked = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(function (this: Storage, key, value) {
      if (this === localStorage)
        throw new DOMException('Storage full', 'QuotaExceededError')

      write.call(this, key, value)
    })

  onTestFinished(() => blocked.mockRestore())

  await user.click(screen.getByRole('button', { name: 'Flag question' }))

  expect(
    screen.getByText(/changes may only last for this visit/i),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Flag question', pressed: true }),
  ).toBeVisible()
})

it('warns that changes may only last for this visit when storage is full', async () => {
  servePage()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const blocked = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })

  onTestFinished(() => blocked.mockRestore())

  renderQuranQuestionsRecallPage(`${studyPath}?page=9`)

  expect(
    await screen.findByText(/changes may only last for this visit/i),
  ).toBeVisible()
  expect(await screen.findByRole('region', { name: 'Page 9' })).toBeVisible()
})

it('reopens the reader on the last page after closing the tab', async () => {
  onTestFinished(() => localStorage.clear())
  servePage()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const first = renderQuranQuestionsRecallPage(`${studyPath}?page=9`)
  await screen.findByRole('region', { name: 'Page 9' })

  first.unmount()
  sessionStorage.clear()
  renderQuranQuestionsRecallPage(studyPath)

  expect(await screen.findByRole('region', { name: 'Page 9' })).toBeVisible()
})
