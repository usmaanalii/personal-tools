import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  questionSchema,
  type StudyQuestion,
} from '../src/features/study/study-question-client'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import baqarah from '../public/qul-1405h/p9.json'
import araf from '../public/qul-1405h/p171.json'
import {
  deferChapterRequest,
  questions,
  openQuestionTools,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'
import comparison from './test-utils/comparison.json'
import { buildQuestion, openRecall } from './test-utils/study-recall-testing'

const library = '/quran-questions-recall/?view=library'

async function previewComparison(entry: unknown) {
  const page = renderQuranQuestionsRecallPage(library)
  const { user } = page

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify(entry))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  return page
}

function servePassages() {
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(getQulAssetUrl('p9.json'), () => HttpResponse.json(baqarah)),
    http.get(getQulAssetUrl('p171.json'), () => HttpResponse.json(araf)),
  )
}

function serveComparisonLibrary() {
  const rows: StudyQuestion[] = []
  servePassages()
  server.use(
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())

      rows.push({ ...row, answer_revision: crypto.randomUUID() })

      return new HttpResponse(null, { status: 201 })
    }),
    http.patch(questions, async ({ request }) => {
      const row = rows[0]
      const params = new URL(request.url).searchParams
      const changes: unknown = await request.json()

      if (
        !row ||
        params.get('id') !== `eq.${row.id}` ||
        params.get('answer_revision') !== `eq.${row.answer_revision}` ||
        !changes ||
        typeof changes !== 'object'
      )
        return HttpResponse.json([])

      rows[0] = questionSchema.parse({
        ...row,
        ...changes,
        answer_revision: crypto.randomUUID(),
      })

      return HttpResponse.json(rows)
    }),
  )
}

it('opens the matched comparison directly and returns to the same JSON for editing', async () => {
  serveComparisonLibrary()

  const { user } = await previewComparison(comparison)
  const preview = await screen.findByRole('form', { name: 'Answer preview' })

  expect(within(preview).getByText('Page 9 · Word 11')).toBeVisible()
  expect(screen.queryByRole('textbox', { name: 'Capture JSON' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Saved questions' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Import Qaf chats' })).toBeNull()
  expect(screen.getByText(comparison.answer)).not.toBeVisible()

  await user.click(screen.getByText('Full answer'))

  expect(screen.getByText(comparison.answer)).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Edit capture JSON' }))

  const input = screen.getByRole('textbox', { name: 'Capture JSON' })
  expect(input).toHaveFocus()
  expect(input).toHaveValue(JSON.stringify(comparison))
  expect(screen.queryByRole('form', { name: 'Answer preview' })).toBeNull()
})

it('reopens a pasted comparison with both passage links and its supporting evidence', async () => {
  serveComparisonLibrary()

  const page = await previewComparison(comparison)
  const preview = within(
    await screen.findByRole('form', { name: 'Answer preview' }),
  )

  expect(preview.getByText('وَٱدۡخُلُواْ ٱلۡبَابَ سُجَّدٗا')).toBeVisible()
  expect(preview.getByText('وَقُولُواْ حِطَّةٞ وَٱدۡخُلُواْ')).toBeVisible()
  expect(
    preview.getByRole('heading', { name: comparison.question }),
  ).toHaveFocus()
  expect(preview.getByText('Page 9 · Word 11')).toBeVisible()
  expect(preview.getByText('Page 171 · Word 11')).toBeVisible()
  expect(preview.getByText('Absent')).not.toBeVisible()

  await page.user.click(preview.getByText('More differences'))

  expect(preview.getByText('Absent')).toBeVisible()

  await page.user.click(
    preview.getByRole('button', { name: 'Save imported answer' }),
  )
  await screen.findByRole('link', { name: comparison.question })
  page.unmount()
  const { user } = renderQuranQuestionsRecallPage(library)

  await user.click(
    await screen.findByRole('link', { name: comparison.question }),
  )

  expect(
    await screen.findByRole('button', {
      name: 'Open passage 2:58 · Page 9 · Word 11',
    }),
  ).toBeVisible()
  expect(
    screen.getByRole('button', {
      name: 'Open passage 7:161 · Page 171 · Word 11',
    }),
  ).toBeVisible()
  expect(screen.getByText(comparison.answer)).toBeVisible()
  expect(screen.getByText('Order')).toBeVisible()

  await user.click(screen.getByText('Recall prompt and answer'))

  expect(screen.getByText(comparison.recall.prompt)).toBeVisible()
  expect(screen.getByText(comparison.recall.reveal)).toBeVisible()

  await user.click(screen.getByText('Reading order'))

  expect(
    screen.getByText('Both instructions occur in both passages.'),
  ).toBeVisible()
  expect(screen.getByText('Source 1')).toBeVisible()
  expect(screen.getByText('Practice')).toBeVisible()

  await user.click(screen.getByText('Sources and works'))

  expect(screen.getByText(/QUL 1405H · Pages 9 and 171/)).toBeVisible()
  expect(screen.getByText('Supplied citation · Unchecked')).toBeVisible()
  expect(screen.getByText('Example study notes')).toBeVisible()

  await user.click(screen.getByText('Original response'))

  expect(screen.getByText(JSON.stringify(comparison))).toBeVisible()
})

it('resets the learner’s source check and reveals the edited answer after a correction', async () => {
  serveComparisonLibrary()
  const { user, unmount } = await previewComparison(comparison)

  await user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await user.click(
    await screen.findByRole('link', { name: comparison.question }),
  )
  await user.click(await screen.findByText('Sources and works'))
  await user.click(
    screen.getByRole('button', { name: 'I checked this source' }),
  )

  expect(await screen.findByText('Checked by you')).toBeVisible()

  await user.click(screen.getByText('Original response'))
  await openQuestionTools(user)
  await user.click(screen.getByRole('button', { name: 'Edit question' }))
  const answer = screen.getByRole('textbox', { name: 'Answer' })
  await user.clear(answer)
  await user.type(answer, 'Revised order')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByText('Revised order')).toBeVisible()
  expect(screen.getByText('Supplied citation · Unchecked')).toBeVisible()
  expect(screen.getByText(JSON.stringify(comparison))).toBeVisible()
  unmount()
  const recall = openRecall()

  await recall.user.click(
    await screen.findByRole('button', { name: 'Start recall' }),
  )
  await recall.user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText('Revised order')).toBeVisible()
  expect(screen.queryByText(comparison.recall.reveal)).not.toBeInTheDocument()
})

it('announces passage checks while preserving focus on Cancel import', async () => {
  servePassages()
  const pending = deferChapterRequest()
  server.use(http.get(questions, () => HttpResponse.json([])))

  await previewComparison(comparison)

  expect(screen.getByText('Checking passages…')).toBeVisible()
  expect(
    screen.getByRole('textbox', { name: 'Capture JSON' }),
  ).toHaveAccessibleDescription(
    'Paste one version 1 answer or a version 2 comparison, explanation, occurrences or sequence answer. For conversation files, use Import Qaf chats.',
  )

  const cancel = screen.getByRole('button', { name: 'Cancel import' })
  cancel.focus()
  pending.resolve(HttpResponse.json({ items: chapters }))
  await screen.findByRole('form', { name: 'Answer preview' })

  expect(cancel).toHaveFocus()
  expect(screen.queryByText('Checking passages…')).not.toBeInTheDocument()
})

it('lists invalid comparison fields beside the editable draft', async () => {
  const entry = {
    ...comparison,
    question: '𐐀'.repeat(281),
    answer: 'ا'.repeat(141),
    recall: { prompt: 'ا'.repeat(101), reveal: '𐐀'.repeat(141) },
    data: {
      left: '2:58',
      right: '2:58',
      differences: [{ label: 'Order', left: null, right: null }],
    },
    details: [{ title: 'Evidence', text: 'ا'.repeat(601), sourceNumbers: [2] }],
    qafWorks: ['Example', 'Example'],
  }
  servePassages()
  server.use(http.get(questions, () => HttpResponse.json([])))

  await previewComparison(entry)

  const errors = await screen.findByRole('alert')
  expect(
    within(errors)
      .getAllByRole('listitem')
      .map((item) => item.textContent?.split(' · ')[0]),
  ).toEqual(
    expect.arrayContaining([
      'question',
      'answer',
      'recall.prompt',
      'recall.reveal',
      'data.right',
      'data.differences.0',
      'details.0.text',
      'details.0.sourceNumbers.0',
      'qafWorks',
    ]),
  )
  expect(screen.getByRole('textbox', { name: 'Capture JSON' })).toHaveValue(
    JSON.stringify(entry),
  )
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).not.toBeInTheDocument()
})

it('identifies multiline prompts and invalid aayah references', async () => {
  const entry = {
    ...comparison,
    question: 'one\ntwo',
    answer: 'one\rtwo',
    recall: { prompt: 'one\ntwo', reveal: 'one\u2028two' },
    data: { ...comparison.data, left: '2:58–59', right: '07:161' },
  }
  servePassages()
  server.use(http.get(questions, () => HttpResponse.json([])))

  await previewComparison(entry)

  const errors = await screen.findByRole('alert')
  expect(errors).toHaveTextContent('question · Use one line')
  expect(errors).toHaveTextContent('answer · Use one line')
  expect(errors).toHaveTextContent('recall.prompt · Use one line')
  expect(errors).toHaveTextContent('recall.reveal · Use one line')
  expect(errors).toHaveTextContent('data.left · Use a single aayah')
  expect(errors).toHaveTextContent('data.right · Use a single aayah')
})

it.each([
  ['2:59', 'الذين ظلموا', 'وقولوا', 'left', 'Use a wider excerpt'],
  ['2:58', 'الباب', null, 'right', 'The excerpt occurs here'],
  ['2:58', 'رغدا الباب', 'حطة', 'left', 'Use consecutive whole words'],
  ['2:58', 'قلنا', 'قولوا', 'right', 'Use consecutive whole words'],
])(
  'blocks an unverified difference in %s (%s / %s) with a %s field error asking for “%s”',
  async (left, first, second, side, message) => {
    const entry = {
      ...comparison,
      data: {
        left,
        right: '7:161',
        differences: [{ label: 'Wording', left: first, right: second }],
      },
    }
    servePassages()
    server.use(http.get(questions, () => HttpResponse.json([])))

    await previewComparison(entry)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `data.differences.0.${side} · ${message}`,
    )
    expect(screen.getByRole('textbox', { name: 'Capture JSON' })).toHaveValue(
      JSON.stringify(entry),
    )
    expect(
      screen.queryByRole('button', { name: 'Save imported answer' }),
    ).not.toBeInTheDocument()
  },
)

it('shows a separate save reference and saves the retained draft on retry', async () => {
  serveComparisonLibrary()
  server.use(
    http.get(
      getQulAssetUrl('p171.json'),
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
    http.post(questions, () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
  )

  const { user } = await previewComparison(comparison)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Select Preview answer to retry.',
  )
  const previewReference = screen.getByText(/^Reference/).textContent
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Preview answer' }))
  await user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not save the imported answer.',
  )
  expect(screen.getByText(/^Reference/).textContent).not.toBe(previewReference)
  expect(
    screen.getByRole('button', { name: 'Save imported answer' }),
  ).toHaveFocus()

  await user.click(screen.getByRole('button', { name: 'Copy diagnostics' }))
  const report = await navigator.clipboard.readText()

  expect(report).toContain('Operation save-import')
  expect(report).not.toMatch(/preview-import|7:161|[\u0600-\u06ff]/)
  expect(report).not.toContain(comparison.question)

  await user.click(screen.getByText('Original response'))
  expect(screen.getByText(JSON.stringify(comparison))).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Save imported answer' }))

  expect(
    await screen.findByRole('link', { name: comparison.question }),
  ).toBeVisible()
})

it('offers one save report under Related questions and clears it on return to the draft', async () => {
  servePassages()
  const related = buildQuestion({ question: comparison.question })
  server.use(
    http.get(questions, () => HttpResponse.json([related])),
    http.post(questions, () => new HttpResponse(null, { status: 503 })),
  )

  const { user } = await previewComparison(comparison)
  await user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  const review = within(
    await screen.findByRole('region', { name: 'Related questions' }),
  )

  await user.click(review.getByRole('button', { name: 'Keep both' }))
  await user.click(
    await review.findByRole('button', { name: 'Copy diagnostics' }),
  )

  expect(await navigator.clipboard.readText()).toContain(
    'Operation save-import',
  )

  await user.click(review.getByRole('button', { name: 'Return to draft' }))

  expect(
    screen.getByRole('button', { name: 'Save imported answer' }),
  ).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Copy diagnostics' })).toBeNull()
})

it('reports a missing aayah when checking an absence', async () => {
  const entry = {
    ...comparison,
    data: {
      ...comparison.data,
      differences: [{ label: 'Extra word', left: 'رغدا', right: null }],
    },
  }
  servePassages()
  server.use(
    http.get(questions, () => HttpResponse.json([])),
    http.get(getQulAssetUrl('p171.json'), () =>
      HttpResponse.json({ ...baqarah, page: 171 }),
    ),
  )

  const { user } = await previewComparison(entry)

  await user.click(
    await screen.findByRole('button', { name: 'Copy diagnostics' }),
  )

  expect(await navigator.clipboard.readText()).toContain('Reason missing-group')
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).not.toBeInTheDocument()
})

it.each([
  [{ version: 3 }, 'version · Use version 1 or 2.'],
  [
    { type: 'unknown' },
    'type · Use comparison, explanation, occurrences or sequence for a version 2 answer.',
  ],
  [{ version: 1 }, 'type · Use version 2 for a comparison.'],
  [{ conversations: [] }, 'conversations · Use Import Qaf chats.'],
])(
  'identifies the capture format error for %j and retains the draft',
  async (changes, message) => {
    const entry = { ...comparison, ...changes }
    server.use(http.get(questions, () => HttpResponse.json([])))

    await previewComparison(entry)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('textbox', { name: 'Capture JSON' })).toHaveValue(
      JSON.stringify(entry),
    )
  },
)

it('shows only the comparison prompt in library recall until reveal', async () => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p9.woff2'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
  serveComparisonLibrary()

  const page = await previewComparison(comparison)
  await page.user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await screen.findByRole('link', { name: comparison.question })
  page.unmount()
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))

  expect(screen.getByText(comparison.recall.prompt)).toBeVisible()
  expect(screen.queryByText(comparison.question)).not.toBeInTheDocument()
  expect(screen.queryByText(comparison.answer)).not.toBeInTheDocument()
  expect(screen.queryByText(comparison.recall.reveal)).not.toBeInTheDocument()
  expect(screen.queryByText('Page 9', { exact: false })).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText(comparison.recall.reveal)).toBeVisible()
})

it('opens a comparison at the Unicode character limits', async () => {
  const entry = {
    ...comparison,
    question: '𐐀'.repeat(280),
    qafWorks: ['س'.repeat(281)],
    answer: '𐐀'.repeat(140),
    recall: { prompt: '𐐀'.repeat(100), reveal: '𐐁'.repeat(140) },
    details: [
      { title: 'Long detail', text: '𐐀'.repeat(600), sourceNumbers: [1] },
    ],
  }
  serveComparisonLibrary()

  const { user } = await previewComparison(entry)
  await user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await user.click(await screen.findByRole('link', { name: entry.question }))
  await user.click(await screen.findByText('Long detail'))

  expect(screen.getByText(entry.answer)).toBeVisible()
  expect(screen.getByText('𐐀'.repeat(600))).toBeVisible()

  await user.click(screen.getByText('Sources and works'))

  expect(screen.getByText('س'.repeat(281))).toBeVisible()
})

it('matches across the quarter marker while preserving the printed Arabic', async () => {
  const entry = {
    ...comparison,
    data: {
      left: '2:60',
      right: '7:161',
      differences: [{ label: 'Opening', left: 'وإذ استسقى', right: 'وإذ قيل' }],
    },
  }
  servePassages()
  server.use(http.get(questions, () => HttpResponse.json([])))

  await previewComparison(entry)

  expect(await screen.findByText('۞ وَإِذِ ٱسۡتَسۡقَىٰ')).toBeVisible()
})
