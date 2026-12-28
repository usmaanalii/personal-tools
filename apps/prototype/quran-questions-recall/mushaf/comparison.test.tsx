import { screen, within } from '@testing-library/react'
import { buildReadingExample, comparison } from '../test-utils/saved-comparison'
import { buildQuestion } from '../test-utils/study-recall-testing'
import araf from '../../public/qul-1405h/p171.json'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import {
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../../src/features/mushaf/mushaf.test-data'
import { server } from '../../src/test-server'
import baqarah from '../../public/qul-1405h/p9.json'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

function servePage() {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p9.json'), () =>
      HttpResponse.json({ ...baqarah, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p9.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p171.json'), () =>
      HttpResponse.json({ ...araf, fontIntegrity }),
    ),
    http.get(getQulAssetUrl('p171.woff2'), buildFontResponse),
  )
}

function serveComparison(details = comparison.entry.details) {
  servePage()
  const question = buildQuestion(buildReadingExample(details))

  server.use(http.get(questions, () => HttpResponse.json([question])))

  return question
}

it('opens the Arabic question from 7:161 and returns focus there after visiting 2:58', async () => {
  const question = serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=171',
  )

  const cue = await screen.findByRole('button', { name: 'Compare 7:161' })

  await user.click(cue)

  const panel = within(
    await screen.findByRole('dialog', { name: question.question }),
  )

  expect(await panel.findByRole('region', { name: 'Page 171' })).toBeVisible()
  expect(panel.getByText(comparison.entry.answer)).toBeVisible()

  await user.click(panel.getByRole('button', { name: '2:58' }))

  expect(await panel.findByRole('region', { name: 'Page 9' })).toBeVisible()

  await user.keyboard('{Escape}')

  expect(cue).toHaveFocus()
  expect(screen.getByRole('region', { name: 'Page 171' })).toBeVisible()
})

it('opens either reference when both linked aayahs share page 9', async () => {
  servePage()
  const example = buildReadingExample()
  const entry = {
    ...comparison.entry,
    data: {
      left: '2:58',
      right: '2:59',
      differences: [{ label: 'Words', left: 'رغدا', right: 'فبدل' }],
    },
  }

  const question = buildQuestion({
    ...example,
    passages: [
      {
        surah: 2,
        start: 58,
        end: 58,
        location: { edition: 'qul-1405h', page: 9, occurrence: 10 },
      },
      {
        surah: 2,
        start: 59,
        end: 59,
        location: { edition: 'qul-1405h', page: 9, occurrence: 1 },
      },
    ],
    capture_details: {
      ...example.capture_details,
      comparison: {
        entry,
        original: JSON.stringify(entry),
        matches: [
          {
            left: { text: 'رَغَدٗا', start: '2:58:10', end: '2:58:10', page: 9 },
            right: { text: 'فَبَدَّلَ', start: '2:59:1', end: '2:59:1', page: 9 },
          },
        ],
      },
    },
  })

  server.use(http.get(questions, () => HttpResponse.json([question])))

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  for (const reference of [entry.data.left, entry.data.right]) {
    await user.click(
      await screen.findByRole('button', { name: `Compare ${reference}` }),
    )

    expect(
      screen.getByRole('button', { name: reference, pressed: true }),
    ).toHaveFocus()

    await user.keyboard('{Escape}')
  }
})

it('marks only the changed words in the paired excerpts from 2:58', async () => {
  serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await user.click(await screen.findByRole('button', { name: 'Compare 2:58' }))

  const panel = within(await screen.findByRole('dialog'))
  const excerpts = panel
    .getAllByRole('group', { name: /^(2:58|7:161)$/ })
    .slice(0, 2)

  expect(excerpts[0]).toHaveAccessibleName('2:58')
  expect(excerpts[1]).toHaveAccessibleName('7:161')
  expect(
    excerpts.flatMap((excerpt) =>
      within(excerpt)
        .getAllByRole('mark')
        .map((word) => word.textContent),
    ),
  ).toEqual(['ٱلۡبَابَ', 'سُجَّدٗا', 'وَقُولُواْ', 'حِطَّةٞ'])

  for (const excerpt of excerpts) {
    expect(within(excerpt).getByText('وَٱدۡخُلُواْ')).toBeVisible()
  }

  await user.click(panel.getByRole('button', { name: 'Close comparison' }))

  expect(screen.getByRole('button', { name: 'Compare 2:58' })).toHaveFocus()
})

it('keeps corrections and qualifications visible while opening memory, explanation and sources independently', async () => {
  serveComparison([
    ...comparison.entry.details,
    { title: 'تصحيح', text: 'النص المصحح', sourceNumbers: [] },
    {
      title: 'Qualification',
      text: 'Only the order differs here.',
      sourceNumbers: [],
    },
  ])

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await user.click(await screen.findByRole('button', { name: 'Compare 2:58' }))

  const panel = within(await screen.findByRole('dialog'))

  expect(panel.getByText('النص المصحح')).toBeVisible()
  expect(panel.getByText('Only the order differs here.')).toBeVisible()
  expect(panel.getByText(comparison.entry.recall.reveal)).not.toBeVisible()

  await user.click(panel.getByText('Memory aid'))

  expect(panel.getByText(comparison.entry.recall.reveal)).toBeVisible()
  expect(
    panel.getByText('Both instructions occur in both passages.'),
  ).not.toBeVisible()

  await user.click(panel.getByText('Reading order'))

  expect(
    panel.getByText('Both instructions occur in both passages.'),
  ).toBeVisible()
  expect(panel.getByText('QUL 1405H · Pages 9 and 171')).not.toBeVisible()

  await user.click(panel.getByText('Sources and works'))

  expect(panel.getByText('QUL 1405H · Pages 9 and 171')).toBeVisible()
  expect(panel.getByText('النص المصحح')).toBeVisible()

  await user.click(panel.getByText('More differences'))

  expect(panel.getByText('Absent')).toBeVisible()
})

it('shows the corrected takeaway and the learner’s memory aid alone after an edit', async () => {
  servePage()
  const question = buildQuestion({
    ...buildReadingExample(),
    answer: 'Corrected order',
    answer_support: { memory_cue: 'Revised cue', quotation: '', sources: [] },
  })

  server.use(http.get(questions, () => HttpResponse.json([question])))

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await user.click(await screen.findByRole('button', { name: 'Compare 2:58' }))

  const panel = within(await screen.findByRole('dialog'))

  expect(panel.getByText('Corrected order')).toBeVisible()
  expect(panel.getByText('Revised cue')).not.toBeVisible()

  await user.click(panel.getByText('Memory aid'))

  expect(panel.getByText('Revised cue')).toBeVisible()
  expect(
    panel.queryByText(comparison.entry.recall.reveal),
  ).not.toBeInTheDocument()
})

it('keeps page 9 on lookup failure and retries the aayah where the excerpt is absent', async () => {
  servePage()
  const single = {
    ...comparison,
    entry: {
      ...comparison.entry,
      data: {
        ...comparison.entry.data,
        differences: comparison.entry.data.differences.slice(1),
      },
    },
    matches: comparison.matches.slice(1),
  }

  const question = buildQuestion({
    capture_details: { comparison: single, summary: '', qaf_works: [] },
    passages: [
      {
        surah: 2,
        start: 58,
        end: 58,
        location: { edition: 'qul-1405h', page: 9, occurrence: 10 },
      },
      { surah: 7, start: 161, end: 161 },
    ],
  })

  server.use(
    http.get(questions, () => HttpResponse.json([question])),
    http.get(getQulAssetUrl('p171.json'), () => HttpResponse.error(), {
      once: true,
    }),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  await user.click(await screen.findByRole('button', { name: 'Compare 2:58' }))

  const panel = within(await screen.findByRole('dialog'))

  await user.click(panel.getByRole('button', { name: '7:161' }))

  expect(await panel.findByRole('alert')).toHaveTextContent(
    'Could not locate 7:161',
  )
  expect(panel.getByRole('region', { name: 'Page 9' })).toBeVisible()

  await user.click(panel.getByRole('button', { name: '7:161' }))

  expect(await panel.findByRole('region', { name: 'Page 171' })).toBeVisible()
  expect(panel.getByText('Absent')).toBeVisible()
})

it('keeps the printed page when retrying a failed lookup returns no questions', async () => {
  servePage()
  server.use(
    http.get(questions, () => HttpResponse.error(), { once: true }),
    http.get(questions, () => HttpResponse.json([])),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=9',
  )

  const printed = await screen.findByRole('region', { name: 'Page 9' })
  await user.click(
    await screen.findByRole('button', { name: 'Retry questions' }),
  )

  expect(
    await screen.findByText('No questions on this page yet.'),
  ).toBeVisible()
  expect(printed).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
