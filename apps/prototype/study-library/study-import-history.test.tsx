import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import {
  questions,
  renderStudyLibraryPage,
} from './test-utils/study-library-testing'
import {
  questionLimit,
  questionSchema,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'

function buildHistory(question = 'ما البداية؟') {
  const turn = {
    id: 'opening',
    kind: 'Question',
    question,
    answer: 'بِسْمِ',
    references: ['1:1'],
  }

  return {
    version: 1,
    project: 'Qaf',
    conversations: [
      {
        id: 'a',
        title: 'Openings',
        edition: 'qul-1421h',
        turns: [
          {
            ...turn,
            answer:
              'بِسْمِ urlكتاب، ص١https://qaf.ai/ar/passages/example\n| كلمة | موضع |\n| --- | --- |\n| بسم | أول |\nimage_group{"query":["a book"]}',
          },
          {
            ...turn,
            id: 'next',
            kind: 'Follow-up',
            parentId: turn.id,
            question: 'What follows?',
          },
          {
            ...turn,
            id: 'fix',
            kind: 'Correction',
            parentId: 'next',
            question: 'Check the attribution',
          },
          { ...turn, id: 'unknown', kind: 'Review', question: 'Which answer?' },
          { ...turn, id: 'draft', references: ['1:999'], question: 'Where?' },
          { id: 'broken' },
        ],
      },
      {
        id: 'b',
        title: 'Other chat',
        turns: [{ ...turn, question: 'Unrelated question' }],
      },
    ],
  }
}

async function previewHistory(history = buildHistory()) {
  mockPageFontAndGetRegistry()
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))

  const { user } = renderStudyLibraryPage('/study-library/?view=library')
  const file = new File([JSON.stringify(history)], 'study.json', {
    type: 'application/json',
  })

  await user.click(await screen.findByText('Import Qaf chats'))
  await user.upload(screen.getByLabelText('Qaf history file'), file)
  await user.click(await screen.findByRole('checkbox', { name: 'Openings' }))

  return user
}

it('previews the selected chat with edition, sources, table, missing image and review states', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))

  const user = await previewHistory()

  expect(await screen.findAllByText('1:1 · QUL 1405H · Page 1')).toHaveLength(3)
  expect(screen.getByText('Original edition · QUL 1421H')).toBeVisible()
  expect(screen.getByText('a book')).not.toBeVisible()

  await user.click(screen.getByText('Read answer and sources for turn 1'))

  expect(
    screen.getByRole('link', { name: 'https://qaf.ai/ar/passages/example' }),
  ).toBeVisible()
  expect(screen.getByRole('cell', { name: 'أول' })).toBeVisible()
  expect(screen.getByText('Image unavailable')).toBeVisible()
  expect(screen.getByText('a book')).toBeVisible()
  expect(screen.getByText('Follow-up to 1')).toBeVisible()
  expect(screen.getByText('Correction to 2')).toBeVisible()
  expect(screen.getByText(/Manual review.*Which answer/)).toBeVisible()
  expect(screen.getByText(/Draft.*1:999/)).toBeVisible()
  expect(screen.getByText('Rejected turn 6')).toBeVisible()
  expect(screen.queryByText('Unrelated question')).not.toBeInTheDocument()
})

it('clears the selected history and returns focus to the file picker', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))

  const user = await previewHistory()
  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )

  await user.click(screen.getByRole('button', { name: 'Clear preview' }))

  expect(screen.getByLabelText('Qaf history file')).toHaveFocus()
  expect(screen.getByLabelText('Qaf history file')).toHaveValue('')
  expect(screen.queryByText('Openings')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Save selected turns' }),
  ).not.toBeInTheDocument()
})

it('saves only confirmed turns with their source and parent, then skips them on repeat', async () => {
  const saved = new Map<string, StudyQuestion>()
  server.use(
    http.get(questions, () => HttpResponse.json([...saved.values()])),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      const prefer = request.headers.get('prefer')

      if (
        !prefer?.includes('resolution=ignore-duplicates') ||
        !prefer.includes('return=representation')
      )
        return HttpResponse.error()
      if (saved.has(row.id)) return HttpResponse.json([])

      saved.set(row.id, row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const user = await previewHistory()

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 2' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 1' }))
  await user.click(screen.getByRole('button', { name: 'Save selected turns' }))

  expect(
    await screen.findByText('2 saved · 0 skipped · 0 failed'),
  ).toBeVisible()
  const [first, second] = [...saved.values()]

  expect(first).toMatchObject({
    question: 'ما البداية؟',
    capture_details: {
      summary: expect.stringContaining('Openings'),
      blocks: [{ kind: 'table' }, { kind: 'image' }],
    },
    answer_support: {
      sources: [{ kind: 'web', url: 'https://qaf.ai/ar/passages/example' }],
    },
    passages: [
      { surah: 1, start: 1, location: { page: 1, edition: 'qul-1405h' } },
    ],
  })
  expect(first?.capture_details?.summary).toContain('QUL 1421H')
  expect(second).toMatchObject({
    question: 'What follows?',
    parent_id: first?.id,
  })
  expect(
    await screen.findByRole('link', { name: 'What follows?' }),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Save selected turns' }))

  expect(
    await screen.findByText('0 saved · 2 skipped · 0 failed'),
  ).toBeVisible()
  expect(saved.size).toBe(2)
})

it('keeps the full Arabic prompt in the saved note when the question exceeds the title limit', async () => {
  const longPrompt = `${'س'.repeat(questionLimit)}؟`
  const history = buildHistory(longPrompt)
  const saved: StudyQuestion[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      saved.push(row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const user = await previewHistory(history)

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('button', { name: 'Save selected turns' }))

  expect(await screen.findByRole('link', { name: 'Openings' })).toBeVisible()
  expect(saved[0]?.personal_note).toBe(longPrompt)
})

it('keeps the citation label beside its source number and saves the correction as a linked answer', async () => {
  const saved: StudyQuestion[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      saved.push(row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const user = await previewHistory()

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 2' }))
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 3' }))
  await user.click(screen.getByRole('button', { name: 'Save selected turns' }))

  expect(
    await screen.findByText('3 saved · 0 skipped · 0 failed'),
  ).toBeVisible()
  expect(saved[0]?.answer).toContain('كتاب، ص١ [1]')
  expect(saved[0]?.capture_details?.qaf_works).toEqual(['كتاب، ص١'])
  expect(saved[2]?.parent_id).toBe(saved[1]?.id)
  expect(saved[2]?.capture_details?.summary).toContain('Correction to 2')
})

it('reports a failed follow-up and retries only that turn', async () => {
  const attempts: string[] = []
  const saved: StudyQuestion[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = questionSchema.parse(await request.json())
      attempts.push(row.id)

      if (row.parent_id && attempts.length === 2)
        return new HttpResponse(null, { status: 503 })

      saved.push(row)

      return HttpResponse.json([row], { status: 201 })
    }),
  )

  const user = await previewHistory()

  await user.click(
    await screen.findByRole('checkbox', { name: 'Include turn 1' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Include turn 2' }))
  await user.click(screen.getByRole('button', { name: 'Save selected turns' }))

  expect(
    await screen.findByText('1 saved · 0 skipped · 1 failed'),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry failed turns' }))

  expect(
    await screen.findByText('1 saved · 0 skipped · 0 failed'),
  ).toBeVisible()
  expect(saved.map((row) => row.question)).toEqual([
    'ما البداية؟',
    'What follows?',
  ])
  expect(attempts).toEqual([saved[0]?.id, saved[1]?.id, saved[1]?.id])
})
