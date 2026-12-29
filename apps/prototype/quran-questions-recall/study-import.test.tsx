import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { server } from '../src/test-server'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'
import { captureSample } from './study-import'

it('shows one edited answer after repeating a pasted import', async () => {
  const entry = {
    version: 1,
    question: 'How do these openings differ?',
    summary: 'Remember the paired openings.',
    explanation: 'Read both openings together.',
    references: [],
    sources: [
      { kind: 'web', url: 'https://example.test/sources', checked: true },
    ],
    qafWorks: [],
  }
  const edited = 'Read the paired openings aloud.'
  const saved = new Map<string, unknown>()
  server.use(
    http.get(questions, () => HttpResponse.json([...saved.values()])),
    http.post(questions, async ({ request }) => {
      const row: unknown = await request.json()
      if (
        !row ||
        typeof row !== 'object' ||
        !('id' in row) ||
        typeof row.id !== 'string' ||
        request.headers.get('prefer') !== 'resolution=ignore-duplicates'
      )
        return new HttpResponse(null, { status: 400 })

      if (!saved.has(row.id)) saved.set(row.id, row)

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

  expect(await screen.findByRole('textbox', { name: 'Summary' })).toHaveValue(
    entry.summary,
  )
  await user.click(screen.getByText('Answer, sources and visuals'))

  expect(screen.getByText('No Qaf works reported')).toBeVisible()
  expect(screen.getByText('Supplied citation · Unchecked')).toBeVisible()

  const explanation = screen.getByRole('textbox', { name: 'Explanation' })
  await user.clear(explanation)
  await user.type(explanation, edited)
  await user.click(screen.getByRole('button', { name: 'Save imported answer' }))
  await screen.findByRole('link', { name: entry.question })

  await user.click(
    screen.getByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify(entry))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))
  await user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await user.click(await screen.findByRole('link', { name: entry.question }))

  expect(
    await screen.findByRole('heading', { name: entry.question }),
  ).toBeVisible()
  expect(screen.getByText(edited)).toBeVisible()
  expect(screen.getByText(entry.summary)).toBeVisible()
  expect(screen.getByText('Supplied citation · Unchecked')).toBeVisible()
})

it('links only verified references after the learner accepts the unlinked ones', async () => {
  mockPageFontAndGetRegistry()
  const catalogue = vi.fn(() => HttpResponse.json({ items: chapters }))
  const question = 'Where does this expression appear?'
  const rows: unknown[] = []
  const entry = {
    version: 1,
    question,
    summary: 'Compare the first two aayahs.',
    explanation: 'Locate the expression before memorising it.',
    references: [
      { range: '1:1', word: 'بسم' },
      { range: '1:2', word: 'بسم' },
      { range: '1:3', word: 'الرحمن' },
      { range: '1:4' },
    ],
    sources: [],
    qafWorks: ['Example lexicon'],
  }
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      catalogue,
    ),
    http.get(getQulAssetUrl('p1.json', 'qul'), () =>
      HttpResponse.json({
        page: 1,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: true,
            tokens: [
              { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
              { glyph: '', ref: '1:2:1', text: 'ٱلۡحَمۡدُ' },
              { glyph: '', ref: '1:3:1', text: 'الرَّحْمَنِ' },
              { glyph: '', ref: '1:3:2', text: 'الرَّحْمَنِ' },
              { glyph: '', ref: '1:4:1', text: 'مَٰلِكِ' },
            ],
          },
        ],
      }),
    ),
  )
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
    'qul-1421h',
  )

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify(entry))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  const positions = await screen.findByRole('list', {
    name: 'Positions',
  })
  expect(catalogue).toHaveBeenCalledTimes(1)
  expect(within(positions).getByText(/Page 1 · Word 1/u)).toBeVisible()
  expect(
    within(positions).getByText(/Word unavailable · Unlinked/u),
  ).toBeVisible()
  expect(
    within(positions).getByText(/More than one match · Unlinked/u),
  ).toBeVisible()
  expect(within(positions).getByText(/Word missing · Unlinked/u)).toBeVisible()
  const save = screen.getByRole('button', { name: 'Save imported answer' })
  expect(save).toBeDisabled()

  await user.click(
    screen.getByRole('checkbox', {
      name: 'Keep unverified references unlinked',
    }),
  )

  expect(save).toBeEnabled()
  await user.click(screen.getByText('Answer, sources and visuals'))

  expect(
    within(screen.getByRole('list', { name: 'Reported Qaf works' })).getByText(
      'Example lexicon',
    ),
  ).toBeVisible()

  await user.click(save)
  await user.click(await screen.findByRole('link', { name: question }))

  expect(
    screen.getByRole('button', { name: /Open passage 1:1/u }),
  ).toBeVisible()
  expect(screen.getAllByRole('button', { name: /Open passage/u })).toHaveLength(
    1,
  )
  expect(
    screen.getByRole('list', { name: 'Unlinked references' }),
  ).toHaveTextContent('1:2')
  expect(
    within(screen.getByRole('list', { name: 'Reported Qaf works' })).getByText(
      'Example lexicon',
    ),
  ).toBeVisible()
})

it('focuses invalid Capture JSON, clears the error on edit and focuses Question on retry', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )

  const input = screen.getByRole('textbox', { name: 'Capture JSON' })
  await user.type(input, 'invalid')
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Paste one valid JSON object.',
  )
  expect(input).toBeInvalid()
  expect(input).toHaveFocus()

  await user.clear(input)

  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(input).not.toBeInvalid()

  await user.paste(captureSample)
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  expect(await screen.findByRole('textbox', { name: 'Question' })).toHaveFocus()
})

it('flags invalid fields and discards the import on Cancel', async () => {
  const entry = {
    version: 1,
    question: 'Where does this expression appear?',
    summary: '',
    explanation: '',
    references: [{ range: '20:119–118', word: 'بسم' }],
    sources: [{ kind: 'web', url: 'javascript:alert(1)' }],
    qafWorks: [],
  }
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify(entry))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  const feedback = await screen.findByRole('alert')
  expect(feedback).toHaveTextContent('sources.0.url')
  expect(feedback).toHaveTextContent('references.0.range')
  expect(
    screen.queryByRole('button', { name: 'Save imported answer' }),
  ).not.toBeInTheDocument()

  const cancel = screen.getByRole('button', { name: 'Cancel import' })

  expect(cancel.querySelector('svg')).toBeVisible()
  expect(cancel).toHaveTextContent('Cancel import')

  await user.click(cancel)

  expect(
    screen.queryByRole('textbox', { name: 'Capture JSON' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: entry.question }),
  ).not.toBeInTheDocument()
})
