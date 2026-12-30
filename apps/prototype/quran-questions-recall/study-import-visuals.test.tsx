import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import type { z } from 'zod'
import type { importEntrySchema } from './study-import'
import {
  questionSchema,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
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

type Capture = z.input<typeof importEntrySchema>

async function previewAnswer(entry: Capture) {
  const rows: StudyQuestion[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(questionSchema.parse(await request.json()))

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify(entry))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  return user
}

it('discloses the legacy explanation, visuals and sources under Answer preview', async () => {
  const user = await previewAnswer({
    version: 1,
    question: 'Which opening?',
    summary: '',
    explanation: 'Compare the openings.',
    blocks: [{ kind: 'shape', label: 'Opening shape', shape: 'triangle' }],
    references: [],
    sources: [],
    qafWorks: [],
  })

  const preview = await screen.findByRole('form', { name: 'Answer preview' })

  expect(screen.getByRole('textbox', { name: 'Explanation' })).not.toBeVisible()
  expect(screen.getByText('Triangle')).not.toBeVisible()
  expect(screen.getByText('Sources')).not.toBeVisible()

  await user.click(screen.getByText('Answer, sources and visuals'))

  expect(screen.getByRole('textbox', { name: 'Explanation' })).toHaveValue(
    'Compare the openings.',
  )
  expect(screen.getByText('Triangle')).toBeVisible()
  expect(screen.getByText('Sources')).toBeVisible()
  expect(within(preview).getAllByRole('heading').slice(0, 2)).toEqual([
    within(preview).getByRole('heading', { level: 2, name: 'Answer preview' }),
    within(preview).getByRole('heading', { level: 3, name: 'Sources' }),
  ])
})

it('keeps focus on Page menu when the answer preview arrives', async () => {
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => pending.promise,
    ),
  )

  const user = await previewAnswer({
    version: 1,
    question: 'Which opening?',
    summary: '',
    explanation: 'Compare the openings.',
    references: [{ range: '1:1' }],
    sources: [],
    qafWorks: [],
  })

  const menu = screen.getByRole('button', { name: 'Page menu' })
  await user.tab()
  expect(menu).toHaveFocus()

  pending.resolve(HttpResponse.json({ items: chapters }))

  expect(
    await screen.findByRole('form', { name: 'Answer preview' }),
  ).toBeVisible()
  expect(menu).toHaveFocus()
})

it('shows a failed save only on the submitted answer and clears it for a new preview', async () => {
  const entry = {
    version: 1,
    question: 'Which opening?',
    summary: '',
    explanation: 'Compare the openings.',
    references: [],
    sources: [],
    qafWorks: [],
  } satisfies Capture

  const user = await previewAnswer(entry)
  server.use(
    http.post(questions, () => new HttpResponse(null, { status: 503 })),
  )

  await user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not save the imported answer',
  )

  const next = { ...entry, question: 'Which ending?' }
  await user.click(screen.getByRole('button', { name: 'Edit capture JSON' }))
  const input = screen.getByRole('textbox', { name: 'Capture JSON' })

  await user.clear(input)
  await user.paste(JSON.stringify(next))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  expect(await screen.findByRole('textbox', { name: 'Question' })).toHaveValue(
    next.question,
  )
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it.each(['Question', 'Text fallback'])(
  'marks a whitespace-only %s invalid until corrected',
  async (name) => {
    const user = await previewAnswer({
      version: 1,
      question: 'Which opening?',
      summary: '',
      explanation: 'Compare the openings.',
      references: [],
      sources: [],
      qafWorks: [],
      blocks: [{ kind: 'animation', fallback: 'Read aloud' }],
    })

    await user.click(await screen.findByText('Answer, sources and visuals'))
    const field = await screen.findByRole('textbox', { name })

    await user.clear(field)
    await user.type(field, '   ')
    await user.click(
      screen.getByRole('button', { name: 'Save imported answer' }),
    )

    expect(field).toBeInvalid()

    await user.type(field, 'Read aloud')

    expect(field).toBeValid()
  },
)

it('saves only the description when a replacement private image is invalid', async () => {
  const description = 'A diagram of the two openings'
  const entry = {
    version: 1,
    question: 'Which opening?',
    summary: '',
    explanation: 'Compare the openings.',
    references: [],
    sources: [],
    qafWorks: [],
    blocks: [{ kind: 'image', label: 'Diagram', description }],
  } satisfies Capture

  const user = await previewAnswer(entry)
  await user.click(await screen.findByText('Answer, sources and visuals'))
  const attachment = await screen.findByLabelText('Attach image privately')

  await user.upload(
    attachment,
    new File(['image'], 'private.png', { type: 'image/png' }),
  )

  expect(await screen.findByRole('img', { name: description })).toBeVisible()

  await user.upload(
    attachment,
    new File([], 'empty.png', { type: 'image/png' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent('Choose a PNG')
  expect(
    screen.queryByRole('img', { name: description }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Save imported answer' }))
  await user.click(await screen.findByRole('link', { name: entry.question }))

  expect(await screen.findByText(description)).toBeVisible()
  expect(
    screen.queryByRole('img', { name: description }),
  ).not.toBeInTheDocument()
})

it('reopens the answer in preview order with text for unsupported content', async () => {
  const title = 'How do I compare the opening words?'
  const labels = [
    'Paired words',
    'Recall sequence',
    'Opening shape',
    'Study sessions',
    'Reading image',
    'Plain text cue',
  ] as const
  const entry = {
    version: 1,
    question: title,
    summary: '',
    explanation: 'Recall the main contrast.',
    references: [],
    sources: [],
    qafWorks: [],
    blocks: [
      {
        kind: 'table',
        label: labels[0],
        columns: ['First', 'Second'],
        rows: [['الأول', 'الثاني']],
      },
      {
        kind: 'diagram',
        label: labels[1],
        steps: ['Read the opening', 'Recall what follows'],
      },
      { kind: 'shape', label: labels[2], shape: 'triangle' },
      {
        kind: 'chart',
        label: labels[3],
        points: [
          { label: 'Monday', value: 4 },
          { label: 'Tuesday', value: 2 },
        ],
      },
      {
        kind: 'image',
        label: labels[4],
        reference: 'https://example.test/reading.png',
        description: 'A diagram of the two openings',
      },
      { kind: 'animation', fallback: labels[5] },
    ],
  } satisfies Capture

  const user = await previewAnswer(entry)

  await user.click(await screen.findByText('Answer, sources and visuals'))

  const preview = await screen.findByRole('list', { name: 'Visual answer' })
  expect(within(preview).getByText(/Missing private image/u)).toBeVisible()
  expect(within(preview).getByLabelText('Attach image privately')).toBeVisible()
  expect(within(preview).getByText(/Unsupported block/u)).toBeVisible()
  const previewBlocks = Array.from(preview.children)
  labels.slice(0, 5).forEach((label, index) => {
    expect(previewBlocks[index]).toHaveTextContent(label)
  })
  expect(
    within(preview).getByRole('textbox', { name: 'Text fallback' }),
  ).toHaveValue(labels[5])

  await user.click(screen.getByRole('button', { name: 'Save imported answer' }))
  await user.click(await screen.findByRole('link', { name: title }))

  const reopened = await screen.findByRole('list', { name: 'Visual answer' })
  const savedBlocks = Array.from(reopened.children)
  labels.forEach((label, index) => {
    expect(savedBlocks[index]).toHaveTextContent(label)
  })
  expect(
    within(reopened).getByRole('table', { name: labels[0] }),
  ).toHaveTextContent('الأول')
  expect(
    within(reopened).getByRole('list', { name: labels[1] }),
  ).toHaveTextContent('Recall what follows')
  expect(within(reopened).getByText('Triangle')).toBeVisible()
  const chart = within(reopened).getByRole('list', { name: labels[3] })
  expect(within(chart).getAllByRole('listitem')[0]).toHaveTextContent(
    'Monday · 4',
  )
  expect(
    within(reopened).getByRole('link', { name: 'Image reference' }),
  ).toHaveAttribute('href', 'https://example.test/reading.png')
  expect(
    within(reopened).getByText('A diagram of the two openings'),
  ).toBeVisible()
})
