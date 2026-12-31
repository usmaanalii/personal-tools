import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import {
  questionSchema,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import { buildQuestion } from './test-utils/study-recall-testing'
import {
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

function question(overrides: Partial<StudyQuestion> = {}): StudyQuestion {
  return buildQuestion({
    question: 'Study verification fixture',
    answer: null,
    ...overrides,
  })
}

function servePages() {
  mockPageFontAndGetRegistry()
  const pages = [
    { number: 2, refs: ['2:4:1', '2:5:1'] },
    { number: 3, refs: ['2:6:1', '2:7:1'] },
    { number: 4, refs: ['2:17:1'] },
  ]
  for (const { number, refs } of pages) {
    server.use(
      http.get(getQulAssetUrl(`p${number}.woff2`), buildFontResponse),
      http.get(getQulAssetUrl(`p${number}.json`), () =>
        HttpResponse.json({
          page: number,
          fontIntegrity,
          lines: [
            {
              type: 'ayah',
              centered: false,
              tokens: [
                ...refs.map((ref, index) => ({
                  glyph: '',
                  ref,
                  text: index === 0 ? 'إِنَّ' : 'ٱلَّذِينَ',
                })),
                { glyph: '', ref: null, text: '١' },
              ],
            },
          ],
        }),
      ),
    )
  }
}

it('shows questions matching Arabic text in saved fields or personal notes', async () => {
  servePages()
  const rows = [
    question({ display_title: 'Title fixture أَلْفَاظ', question: 'Title only' }),
    question({
      display_title: 'Original fixture',
      question: 'سُؤَالٌ عَنِ القِرَاءَة',
    }),
    question({ display_title: 'Answer fixture', answer: 'هَذَا مِثَالٌ مُخْتَصَر' }),
    question({
      display_title: 'Note fixture',
      personal_note: 'Private mnemonic sequence',
    }),
  ]
  server.use(http.get(questions, () => HttpResponse.json(rows)))
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const search = await screen.findByRole('searchbox', {
    name: 'Search questions',
  })
  for (const [query, title] of [
    ['الفاظ', 'Title fixture أَلْفَاظ'],
    ['القراءة', 'Original fixture'],
    ['مثال مخت', 'Answer fixture'],
    ['mnemonic seq', 'Note fixture'],
  ] as const) {
    await user.clear(search)
    await user.type(search, query)
    expect(
      screen
        .getAllByRole('link', { name: /fixture/i })
        .map((link) => link.textContent),
    ).toEqual([title])
  }
})

it('ranks an exact phrase above a partial match', async () => {
  servePages()
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        question({
          display_title: 'Incidental wording',
          answer: 'Compare the closing phrase this time.',
        }),
        question({ display_title: 'Closing phrase' }),
        question({
          display_title: 'Unrelated wording',
          answer: 'Closing a different phrase.',
        }),
      ]),
    ),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const results = await screen.findByRole('region', { name: 'Saved questions' })
  await user.type(
    await within(results).findByRole('searchbox'),
    'closing phrase',
  )
  expect(
    within(results)
      .getAllByRole('link')
      .map((link) => link.textContent),
  ).toEqual(['Closing phrase', 'Incidental wording'])
})

it('lists a passage once on each page it spans', async () => {
  servePages()
  const range = question({
    question: 'Spanning learning',
    passages: [{ surah: 2, start: 4, end: 7 }],
  })
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        range,
        question({ question: 'Unlinked learning' }),
        question({
          question: 'Outside learning',
          passages: [{ surah: 2, start: 50, end: 51 }],
        }),
      ]),
    ),
  )
  for (const number of [2, 3, 4]) {
    const { user, unmount } = renderQuranQuestionsRecallPage(
      `${import.meta.env.BASE_URL}quran-questions-recall/?page=${number}`,
    )
    await screen.findByRole('region', { name: `Page ${number}` })
    await openStudyTool(user, 'Page notes')
    const notes = await screen.findByRole('region', { name: 'Page notes' })
    if (number === 4) {
      expect(
        within(notes).queryByRole('link', { name: range.question }),
      ).toBeNull()
    } else {
      expect(
        await within(notes).findAllByRole('link', { name: range.question }),
      ).toHaveLength(1)
    }
    expect(
      within(notes).queryByRole('link', { name: 'Unlinked learning' }),
    ).toBeNull()
    expect(
      within(notes).queryByRole('link', { name: 'Outside learning' }),
    ).toBeNull()
    unmount()
  }
})

it('keeps the primary Mushaf anchor and the manually entered passages after reopening', async () => {
  servePages()
  const rows: StudyQuestion[] = []
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(questionSchema.parse(await request.json()))
      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user, unmount } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=3`,
  )
  const print = await screen.findByRole('region', { name: 'Page 3' })
  await user.click(within(print).getByRole('button', { name: 'إِنَّ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    'A question with other confirmed references',
  )
  await user.click(screen.getByText('Enter references or ranges'))
  await user.type(
    screen.getByRole('textbox', { name: 'Confirmed passages' }),
    '2:4–5, 1:7',
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await openStudyTool(user, 'Page notes')
  await screen.findByRole('link', {
    name: 'A question with other confirmed references',
  })
  expect(rows).toEqual([
    expect.objectContaining({
      page: 3,
      edition: 'qul-1405h',
      surah: 2,
      aayah: 6,
      word: '2:6:1',
      passages: [
        { surah: 2, start: 4, end: 5 },
        { surah: 1, start: 7, end: 7 },
      ],
    }),
  ])
  unmount()
  renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${rows[0]?.id}`,
  )
  expect(
    await screen.findByRole('button', { name: 'Open passage 2:4–5' }),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: 'Open passage 1:7' })).toBeVisible()
})

it('reopens the original word of a question spanning multiple pages', async () => {
  servePages()
  const row = question({
    question: 'A study anchor with a page-spanning range',
    edition: 'qul-1405h',
    page: 3,
    surah: 2,
    aayah: 6,
    word: '2:6:1',
    passages: [{ surah: 2, start: 4, end: 6 }],
  })
  const original = structuredClone(row)
  const methods: string[] = []
  server.use(
    http.all(questions, ({ request }) => {
      methods.push(request.method)
      return HttpResponse.json([row])
    }),
  )
  const route = `${import.meta.env.BASE_URL}quran-questions-recall/`
  const { user, unmount } = renderQuranQuestionsRecallPage(`${route}?page=2`)
  const page2 = await screen.findByRole('region', { name: 'Page 2' })
  expect(within(page2).getAllByRole('button')).toHaveLength(2)
  const marker = within(page2).getByText('')
  expect(marker).toHaveAttribute('aria-hidden', 'true')
  await user.click(marker)
  expect(screen.queryByRole('button', { name: 'Save question' })).toBeNull()
  await openStudyTool(user, 'Page notes')
  await user.click(await screen.findByRole('link', { name: row.question }))
  unmount()

  const reopened = renderQuranQuestionsRecallPage(`${route}?question=${row.id}`)
  await reopened.user.click(
    await screen.findByRole('button', { name: 'Open original page' }),
  )
  const originalPage = await screen.findByRole('region', {
    name: 'Page 3',
  })
  expect(screen.getByRole('heading', { name: 'Page 3' })).toBeVisible()
  expect(
    within(originalPage).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toBeVisible()
  expect(row).toEqual(original)
  expect(methods).toEqual(['GET', 'GET'])
})

it.each([
  { label: 'Question', message: 'Enter a question.' },
  { label: 'Image description', message: 'Describe the image.' },
  {
    label: 'Add image',
    message: 'Choose a PNG, JPEG or WebP image up to 256 KiB.',
  },
])(
  'focuses the invalid $label and describes its error',
  async ({ label, message }) => {
    servePages()
    server.use(http.get(questions, () => HttpResponse.json([])))
    const { user } = renderQuranQuestionsRecallPage(
      '/quran-questions-recall/?view=library',
    )
    await user.click(
      await screen.findByRole('button', { name: 'New unlinked question' }),
    )
    await user.type(
      screen.getByLabelText('Question'),
      label === 'Question' ? '  ' : 'What is this?',
    )
    await user.click(screen.getByText('Private image'))
    await user.upload(
      screen.getByLabelText('Private image (optional)'),
      new File([], 'empty.png', { type: 'image/png' }),
    )
    await user.type(
      screen.getByLabelText('Image description'),
      label === 'Image description' ? '  ' : 'A diagram',
    )
    const field =
      label === 'Add image'
        ? screen.getByRole('button', { name: label })
        : screen.getByLabelText(label)

    await user.click(screen.getByRole('button', { name: 'Save question' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(field).toHaveFocus()
    expect(field).toBeInvalid()
    expect(field).toHaveAccessibleDescription(expect.stringContaining(message))
  },
)

it('shows the saved entry when the reader searches its caption or table after reopening', async () => {
  servePages()
  const rows: StudyQuestion[] = []
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(questionSchema.parse(await request.json()))
      return new HttpResponse(null, { status: 201 })
    }),
  )
  const library = `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`
  const initial = renderQuranQuestionsRecallPage(library)
  const cue = 'How does the comparison end?'
  await initial.user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await initial.user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    cue,
  )
  await initial.user.click(screen.getByText('Enter references or ranges'))
  await initial.user.type(
    screen.getByRole('textbox', { name: 'Confirmed passages' }),
    '2:6',
  )
  await initial.user.type(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
    '| Aayah | Cue |\n| --- | --- |\n| 6 | Contrast at the close |',
  )
  const png = Uint8Array.from(
    atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG8sAAAAASUVORK5CYII=',
    ),
    (character) => character.charCodeAt(0),
  )
  await initial.user.click(screen.getByText('Private image'))
  await initial.user.upload(
    screen.getByLabelText('Private image (optional)'),
    new File([png], 'comparison.png', { type: 'image/png' }),
  )
  await initial.user.type(
    screen.getByRole('textbox', { name: 'Image description' }),
    'A diagram of the paired openings',
  )
  await initial.user.click(
    screen.getByRole('button', { name: 'Save question' }),
  )
  await screen.findByRole('link', { name: cue })
  expect(rows).toHaveLength(1)
  initial.unmount()

  const reopened = renderQuranQuestionsRecallPage(library)
  const results = await screen.findByRole('region', { name: 'Saved questions' })
  const search = await within(results).findByRole('searchbox', {
    name: 'Search questions',
  })
  for (const text of ['paired openings', 'contrast at the close']) {
    await reopened.user.clear(search)
    await reopened.user.type(search, text)
    expect(within(results).getByRole('link', { name: cue })).toBeVisible()
    expect(within(results).getByText('2:6')).toBeVisible()
    expect(within(results).queryByRole('img')).toBeNull()
  }
})
