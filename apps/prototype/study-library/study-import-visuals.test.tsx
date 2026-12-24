import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  questions,
  renderStudyLibraryPage,
} from './test-utils/study-library-testing'

it('reopens the visual answer in preview order with readable image and unsupported block fallbacks', async () => {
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
  }
  const rows: unknown[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderStudyLibraryPage('/study-library/?view=library')

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify(entry))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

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
