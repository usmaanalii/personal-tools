import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, onTestFinished, vi } from 'vitest'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import type { StudyQuestion } from './study-question-client'
import {
  questions,
  renderStudyLibraryPage,
} from './test-utils/study-library-testing'

const recallUrl = `${import.meta.env.BASE_URL}study-library/?view=recall`

function openRecall() {
  onTestFinished(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  return renderStudyLibraryPage(recallUrl)
}

function buildQuestion(overrides: Partial<StudyQuestion> = {}): StudyQuestion {
  return {
    id: crypto.randomUUID(),
    question: 'What is the explanation?',
    answer: 'Example explanation.',
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
    ...overrides,
  }
}

it('starts a five-item session from six answered questions and one unanswered question', async () => {
  const unanswered = buildQuestion({ answer: null })
  const saved = [
    unanswered,
    ...Array.from({ length: 6 }, () => buildQuestion()),
  ]
  mockPageFontAndGetRegistry()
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

it('starts a topic session with answered questions carrying the matching tag', async () => {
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

  await user.click(screen.getByRole('button', { name: 'Start recall' }))
  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
  expect(screen.getByText(tagged.answer ?? '')).toBeVisible()
})

it('restores all available questions and focus when an empty selection is cleared', async () => {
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

  await user.click(screen.getByRole('button', { name: 'Clear selection' }))

  expect(screen.getByRole('status')).toHaveTextContent(
    '1 answered question available.',
  )
  expect(screen.getByRole('button', { name: 'Start recall' })).toBeEnabled()
  expect(selection).toHaveFocus()
})

it('starts random recall with five distinct answers sampled from the eligible pool', async () => {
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

it('reviews a question rated Try again after reopening recall until it is rated Recalled', async () => {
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

it('reports blocked difficulty storage and still counts Try again in the summary', async () => {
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

it('shows the answer, memory cue, caption and image description only after keyboard reveal', async () => {
  const caption = 'The answer is in the caption'
  const description = 'The answer is in the illustration'
  const title = 'The answer is in the title'
  const cue = 'The answer is in the memory cue'
  const item = buildQuestion({
    display_title: title,
    answer_support: { quotation: '', memory_cue: cue, sources: [] },
    capture_details: {
      summary: '',
      qaf_works: [],
      blocks: [
        {
          kind: 'table',
          label: caption,
          columns: ['Example'],
          rows: [['One']],
        },
        {
          kind: 'image',
          label: 'Illustration',
          description,
          attachment: 'data:image/png;base64,AA==',
        },
      ],
    },
  })
  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))

  expect(screen.getByText('Recall the saved explanation.')).toBeVisible()
  expect(screen.queryByText(title)).not.toBeInTheDocument()
  expect(screen.queryByText(cue)).not.toBeInTheDocument()
  expect(screen.queryByText(item.answer ?? '')).not.toBeInTheDocument()
  expect(screen.queryByRole('table', { name: caption })).not.toBeInTheDocument()
  expect(screen.queryByAltText(description)).not.toBeInTheDocument()

  await user.tab()
  expect(screen.getByRole('button', { name: 'Reveal answer' })).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('heading', { name: 'Answer' })).toHaveFocus()
  expect(screen.getByText(item.answer ?? '')).toBeVisible()
  expect(screen.getByText(cue)).toBeVisible()
  expect(screen.getByRole('table', { name: caption })).toBeVisible()
  expect(screen.getByRole('img', { name: description })).toBeVisible()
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
  const refreshed = renderStudyLibraryPage(recallUrl)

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

it('keeps the original Mushaf passage visible while recalling and revealing an explanation', async () => {
  const item = buildQuestion({
    edition: 'qul-1421h',
    page: 1,
    surah: 1,
    aayah: 1,
    word: '1:1:1',
  })
  mockPageFontAndGetRegistry()
  server.use(
    http.get(questions, () => HttpResponse.json([item])),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
  )
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))

  const passage = await screen.findByRole('region', { name: 'Mushaf page 1' })
  expect(within(passage).getByText('بِسۡمِ')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(passage).toBeVisible()
  expect(screen.getByText(item.answer ?? '')).toBeVisible()
})

it('conceals the missing word from the page text after refresh until keyboard reveal', async () => {
  const word = 'بِسۡمِ'
  const item = buildQuestion({
    display_title: word,
    edition: 'qul-1421h',
    page: 1,
    surah: 1,
    aayah: 1,
    word: '1:1:1',
  })
  mockPageFontAndGetRegistry()
  server.use(
    http.get(questions, () => HttpResponse.json([item])),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
  )
  const original = openRecall()

  await original.user.click(
    await screen.findByRole('button', { name: 'Start missing-word recall' }),
  )
  original.unmount()
  const refreshed = openRecall()
  const passage = await screen.findByRole('region', { name: 'Mushaf page 1' })

  expect(screen.queryByText(word)).not.toBeInTheDocument()
  expect(within(passage).getByText('Missing word')).toBeInTheDocument()

  await refreshed.user.tab()
  expect(screen.getByRole('button', { name: 'Reveal answer' })).toHaveFocus()
  await refreshed.user.keyboard('{Enter}')

  expect(within(passage).getByText(word)).toBeInTheDocument()
  expect(within(passage).queryByText('Missing word')).not.toBeInTheDocument()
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

it('starts recall with the answer selected from its saved question', async () => {
  const other = buildQuestion({ answer: 'Another explanation.' })
  const selected = buildQuestion({ answer: 'Selected explanation.' })
  mockPageFontAndGetRegistry()
  server.use(http.get(questions, () => HttpResponse.json([other, selected])))
  const detail = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${selected.id}`,
  )
  const link = await screen.findByRole('link', { name: 'Practise this answer' })
  const target = link.getAttribute('href') ?? ''
  detail.unmount()
  onTestFinished(() => sessionStorage.clear())
  const { user } = renderStudyLibraryPage(target)

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))
  expect(screen.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText(selected.answer ?? '')).toBeVisible()
  expect(screen.queryByText(other.answer ?? '')).not.toBeInTheDocument()
})

it('warns about refresh recovery and keeps practice usable when browser storage is blocked', async () => {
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

it('conceals a word from an imported answer with a confirmed Mushaf location', async () => {
  const word = 'بِسۡمِ'
  const imported = buildQuestion({
    passages: [
      {
        surah: 1,
        start: 1,
        end: 1,
        location: { edition: 'qul-1421h', page: 1, occurrence: 1 },
      },
    ],
  })
  mockPageFontAndGetRegistry()
  server.use(
    http.get(questions, () => HttpResponse.json([imported])),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
  )
  const { user } = openRecall()

  await user.click(
    await screen.findByRole('button', { name: 'Start missing-word recall' }),
  )

  const passage = await screen.findByRole('region', { name: 'Mushaf page 1' })
  expect(within(passage).getByText('Missing word')).toBeInTheDocument()
  expect(within(passage).queryByText(word)).not.toBeInTheDocument()
})
