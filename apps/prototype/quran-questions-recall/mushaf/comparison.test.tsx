import { screen, within } from '@testing-library/react'
import { buildReadingExample, comparison } from '../test-utils/saved-comparison'
import { buildQuestion } from '../test-utils/study-recall-testing'
import { servePage, serveComparison } from '../test-utils/comparison-reader'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { getQulAssetUrl } from '../../src/features/mushaf/mushaf.test-data'
import { server } from '../../src/test-server'
import {
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

it('shows the aayah once beside Compare and Recall on demand and returns focus to the menu', async () => {
  serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=171',
  )
  const menu = await screen.findByRole('button', { name: 'Page menu' })
  await screen.findByRole('region', { name: 'Page 171' })

  expect(screen.queryByRole('button', { name: 'Compare 7:161' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Recall 7:161' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Mistake history' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Page notes' })).toBeNull()

  await user.click(menu)
  await user.click(screen.getByRole('button', { name: 'Compare and recall' }))

  const compare = await screen.findByRole('button', { name: 'Compare 7:161' })
  const recall = screen.getByRole('button', { name: 'Recall 7:161' })

  expect(compare).toHaveTextContent(/^Compare$/)
  expect(recall).toHaveTextContent(/^Recall$/)
  expect(screen.getByText('7:161')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Close tools' }))

  expect(menu).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Compare 7:161' })).toBeNull()
})

it('opens the Arabic question from 7:161 and returns focus there after visiting 2:58', async () => {
  const question = serveComparison()
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=171',
  )

  await openStudyTool(user, 'Compare and recall')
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

it('groups both page 9 references under each action and opens the chosen aayah', async () => {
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

  await openStudyTool(user, 'Compare and recall')

  expect(await screen.findByText('Compare')).toBeVisible()
  expect(screen.getByText('Recall')).toBeVisible()

  for (const reference of [entry.data.left, entry.data.right]) {
    expect(
      screen.getByRole('button', { name: `Recall ${reference}` }),
    ).toHaveTextContent(reference)
    expect(
      screen.getByRole('button', { name: `Compare ${reference}` }),
    ).toHaveTextContent(reference)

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

  await openStudyTool(user, 'Compare and recall')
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

  await openStudyTool(user, 'Compare and recall')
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

  await openStudyTool(user, 'Compare and recall')
  await user.click(await screen.findByRole('button', { name: 'Compare 2:58' }))

  const panel = within(await screen.findByRole('dialog'))

  expect(panel.getByText('Corrected order')).toBeVisible()
  expect(panel.getByText('Revised cue')).not.toBeVisible()

  await user.click(panel.getByText('Memory aid'))

  expect(panel.getByText('Revised cue')).toBeVisible()
  expect(
    panel.queryByText(comparison.entry.recall.reveal),
  ).not.toBeInTheDocument()

  await user.keyboard('{Escape}')

  expect(
    screen.queryByRole('button', { name: 'Recall 2:58' }),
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

  await openStudyTool(user, 'Compare and recall')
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

  await openStudyTool(user, 'Page notes')
  expect(
    await screen.findByText('No questions on this page yet.'),
  ).toBeVisible()
  expect(printed).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
