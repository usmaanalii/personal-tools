import { screen, waitFor, within } from '@testing-library/react'
import 'virtual:study-passages'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it } from 'vitest'
import type { StudyQuestion } from '@prototype/src/features/study/study-question-client'
import { server } from '../src/test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

beforeEach(() => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
})

async function searchReader(phrase: string) {
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () => HttpResponse.json([])),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  await screen.findByRole('region', { name: 'Page 1' })

  await user.click(screen.getByRole('button', { name: 'Search' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic phrase or passage reference' }),
    `${phrase}{Enter}`,
  )

  return within(await screen.findByRole('list', { name: 'Similar passages' }))
}

it('shows the full aayah and highlights only the matching letters of قال in 17:49 and 17:61', async () => {
  const results = await searchReader('قال')

  const first = results.getByRole('button', { name: /17:49/ })
  const second = results.getByRole('button', { name: /17:61/ })

  expect(first).toHaveTextContent(
    'وَقَالُوٓاْ أَءِذَا كُنَّا عِظَٰمٗا وَرُفَٰتًا أَءِنَّا لَمَبۡعُوثُونَ خَلۡقٗا جَدِيدٗا',
  )
  expect(within(first).getByRole('mark').textContent).toBe('قَالُ')
  expect(second).toHaveTextContent(
    'وَإِذۡ قُلۡنَا لِلۡمَلَٰٓئِكَةِ ٱسۡجُدُواْ لِأٓدَمَ فَسَجَدُوٓاْ إِلَّآ إِبۡلِيسَ قَالَ ءَأَسۡجُدُ لِمَنۡ خَلَقۡتَ طِينٗا',
  )
  expect(within(second).getByRole('mark').textContent).toBe('قَالَ')
})

it('highlights both occurrences of من in 17:1 with their original vowel marks', async () => {
  const results = await searchReader('من')

  const verse = results.getByRole('button', { name: /17:1$/ })

  expect(
    within(verse)
      .getAllByRole('mark')
      .map((mark) => mark.textContent),
  ).toEqual(['مِّنَ', 'مِنۡ'])
})

function buildQuestion(overrides: Partial<StudyQuestion> = {}): StudyQuestion {
  return {
    id: crypto.randomUUID(),
    question: 'Did this use the wording in Maryam?',
    display_title: 'Ṭā Hā wording',
    answer: 'A comparison.',
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
    passages: [{ surah: 20, start: 112, end: 112 }],
    ...overrides,
  }
}

it('hides Library search while writing an unlinked question', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  const search = await screen.findByRole('searchbox', {
    name: 'Search questions',
  })

  await user.click(
    screen.getByRole('button', { name: 'New unlinked question' }),
  )

  expect(screen.getByRole('textbox', { name: 'Question' })).toBeVisible()
  expect(search).not.toBeVisible()
})

it('shows the linked opening and labels the unlinked result in Library', async () => {
  const linked = buildQuestion({
    display_title: 'First opening',
    passages: [{ surah: 1, start: 1, end: 1 }],
  })

  const unlinked = buildQuestion({
    display_title: 'Another opening',
    passages: [],
  })

  server.use(http.get(questions, () => HttpResponse.json([linked, unlinked])))

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  await user.type(await screen.findByRole('searchbox'), 'opening')

  const [first, second] = screen.getAllByRole('listitem')

  expect(first).toHaveTextContent(linked.display_title ?? linked.question)
  expect(first).toHaveTextContent('1:1')
  expect(await screen.findByText(/بِسۡمِ ٱللَّهِ/)).toBeVisible()
  expect(first).toHaveTextContent('بِسۡمِ ٱللَّهِ')
  expect(second).toHaveTextContent(unlinked.display_title ?? unlinked.question)
  expect(second).toHaveTextContent('Unlinked')
})

it('shows the searched aayah within a second linked range', async () => {
  const question = buildQuestion({
    passages: [
      { surah: 20, start: 112, end: 112 },
      { surah: 1, start: 1, end: 3 },
    ],
  })

  server.use(http.get(questions, () => HttpResponse.json([question])))
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  await user.type(await screen.findByRole('searchbox'), '١:٢')

  expect(await screen.findByText(/ٱلۡحَمۡدُ لِلَّهِ/)).toBeVisible()
})

it('shows the corrected passage for the original question or either digit system', async () => {
  const corrected = buildQuestion()
  const unrelated = buildQuestion({
    display_title: 'Other question',
    question: 'A different detail',
    passages: [],
  })
  server.use(
    http.get(questions, () => HttpResponse.json([unrelated, corrected])),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const results = await screen.findByRole('region', { name: 'Saved questions' })
  const search = await within(results).findByRole('searchbox', {
    name: 'Search questions',
  })

  for (const query of ['Maryam', '٢٠:١١٢', '20:112']) {
    await user.clear(search)
    await user.type(search, query)

    expect(
      within(results).getByRole('link', { name: 'Ṭā Hā wording' }),
    ).toBeVisible()
    expect(within(results).getByText('20:112')).toBeVisible()
    expect(
      within(results).queryByRole('link', { name: 'Other question' }),
    ).toBeNull()
  }
})

it('ranks a confirmed reference before incidental wording and excludes longer numbers', async () => {
  const exact = buildQuestion({ display_title: 'Confirmed aayah' })
  const incidental = buildQuestion({
    display_title: 'Remembered reference',
    question: 'Was 20:112 involved?',
    passages: [],
  })
  const unrelated = buildQuestion({
    display_title: 'Longer number',
    question: 'Unrelated 120:1120',
    passages: [],
  })
  server.use(
    http.get(questions, () =>
      HttpResponse.json([incidental, unrelated, exact]),
    ),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const results = await screen.findByRole('region', { name: 'Saved questions' })
  const search = await within(results).findByRole('searchbox', {
    name: 'Search questions',
  })

  await user.type(search, '20:112')

  expect(
    within(results)
      .getAllByRole('link')
      .map((link) => link.textContent),
  ).toEqual(['Confirmed aayah', 'Remembered reference'])
})

it('returns from a question to the selected Library row and its filtered search', async () => {
  const entry = buildQuestion({ favourite: true })
  server.use(http.get(questions, () => HttpResponse.json([entry])))

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library&page=3`,
  )

  const search = await screen.findByRole('searchbox')

  await user.type(search, 'Maryam')
  await user.click(screen.getByRole('button', { name: 'Filters' }))
  await user.click(screen.getByRole('checkbox', { name: 'Favourites only' }))
  const result = screen.getByRole('link', {
    name: entry.display_title ?? entry.question,
  })

  await user.click(result)

  expect(screen.getByText('A comparison.')).toBeVisible()
  expect(search).not.toBeVisible()
  expect(result).not.toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'New unlinked question' }),
  ).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(result).toHaveFocus()
  expect(search).toHaveValue('Maryam')
  expect(
    screen.getByRole('checkbox', { name: 'Favourites only' }),
  ).toBeChecked()
  expect(
    screen.getByRole('link', { name: 'Return to page 3' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=3`,
  )
})

it('restores the search and focuses the selected question on return', async () => {
  const corrected = buildQuestion({
    passages: [{ surah: 1, start: 1, end: 1 }],
  })
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () => HttpResponse.json([corrected])),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const search = await screen.findByRole('searchbox', {
    name: 'Search questions',
  })
  await user.type(search, 'Maryam')
  await user.click(screen.getByRole('link', { name: 'Ṭā Hā wording' }))
  await user.click(screen.getByRole('button', { name: 'Open passage 1:1' }))
  await screen.findByRole('region', { name: 'Page 1' })

  const back = screen.getByRole('button', { name: 'Return to library results' })

  expect(back.querySelector('svg')).toBeVisible()
  expect(back).toHaveTextContent('Return to library results')

  await user.click(back)

  expect(
    screen.getByRole('searchbox', { name: 'Search questions' }),
  ).toHaveValue('Maryam')
  await waitFor(() =>
    expect(screen.getByRole('link', { name: 'Ṭā Hā wording' })).toHaveFocus(),
  )
})

it('shows an imported question matching an image description, caption or table', async () => {
  const caption = 'Opening illustration'
  const description = 'violet compass'
  const tableLabel = 'Paired cues'
  const column = 'Sequence cue'
  const cell = 'cedar lantern'
  const entry = buildQuestion({
    capture_details: {
      summary: 'Compare the opening cues.',
      qaf_works: [],
      blocks: [
        { kind: 'table', label: tableLabel, columns: [column], rows: [[cell]] },
        { kind: 'image', label: caption, description },
      ],
    },
  })
  server.use(http.get(questions, () => HttpResponse.json([entry])))

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const search = await screen.findByRole('searchbox', {
    name: 'Search questions',
  })

  for (const query of [caption, description, tableLabel, column, cell]) {
    await user.clear(search)
    await user.type(search, query)

    expect
      .soft(
        screen.queryByRole('link', {
          name: entry.display_title ?? entry.question,
        }),
        query,
      )
      .toBeVisible()
  }
})

it('shows the empty Library and its add action after retrying a failed load', async () => {
  server.use(
    http.get(questions, () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
    http.get(questions, () => HttpResponse.json([])),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load your questions',
  )
  expect(screen.queryByText('No saved questions yet.')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Retry questions' }))

  expect(await screen.findByText('No saved questions yet.')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'New unlinked question' }),
  ).toBeVisible()
})

it('restores the question and search focus after clearing an empty search', async () => {
  const visual = buildQuestion({
    display_title: 'Study comparison',
    image_description: 'A diagram showing the sequence',
    answer: '| Aayah | Cue |\n| --- | --- |\n| 112 | Closing phrase |',
  })
  server.use(http.get(questions, () => HttpResponse.json([visual])))
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const search = await screen.findByRole('searchbox', {
    name: 'Search questions',
  })

  await user.type(search, 'diagram showing')
  expect(screen.getByRole('link', { name: 'Study comparison' })).toBeVisible()
  await user.clear(search)
  await user.type(search, 'Closing phrase')
  expect(screen.getByRole('link', { name: 'Study comparison' })).toBeVisible()
  await user.clear(search)
  await user.type(search, 'Opening phrase')

  expect(screen.getByRole('status')).toHaveTextContent('No questions match')
  await user.click(
    screen.getByRole('button', { name: 'Reset search and filters' }),
  )
  expect(search).toHaveFocus()
  expect(screen.getByRole('link', { name: 'Study comparison' })).toBeVisible()
})
