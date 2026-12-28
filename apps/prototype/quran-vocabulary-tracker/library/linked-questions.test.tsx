import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { server } from '../../src/test-server'
import { buildQuestion } from '../../quran-questions-recall/test-utils/study-recall-testing'
import {
  readerAuth,
  vocabularyLearningUrl,
} from '../test-utils/vocabulary-learning'
import {
  buildEntry,
  libraryResponse,
  mockLibrary,
} from '../test-utils/vocabulary-library'
import { renderLibrary } from './test-utils/render-library'

const questions = new URL(
  '/rest/v1/prototype_quran_questions_recall__questions',
  vocabularyLearningUrl,
).href

test.each(['qul-1421h', 'qul-1405h'] as const)(
  'opens only the exact %s word when other questions share its spelling or lack a word',
  async (edition) => {
    const entry = buildEntry()
    const exact = buildQuestion({
      passages: [
        {
          surah: 2,
          start: 2,
          end: 2,
          location: { edition, page: 2, occurrence: 2 },
        },
      ],
      capture_details: {
        summary: 'Example',
        qaf_works: [],
        blocks: [{ kind: 'image', label: 'Sketch', description: 'Two arrows' }],
      },
    })

    const other = buildQuestion({
      question: entry.identityKey,
      surah: 2,
      aayah: 2,
      edition: 'qul-1421h',
      page: 2,
      word: '2:2:3',
    })

    const missing = buildQuestion({
      question: 'Aayah only',
      passages: [{ surah: 2, start: 2, end: 2 }],
    })

    const user = userEvent.setup()
    mockLibrary(() => libraryResponse([entry]))
    server.use(
      http.get(questions, () =>
        HttpResponse.json(
          [exact, other, missing].map((row) => ({
            ...row,
            prototype_quran_questions_recall__word_links: [],
          })),
        ),
      ),
    )

    renderLibrary({ auth: readerAuth })
    await user.click(
      await screen.findByRole('button', { name: 'Study questions for 2:2:2' }),
    )
    await user.click(await screen.findByText(exact.question))

    expect(screen.getByText('Exact occurrence')).toBeVisible()
    expect(screen.getByText('Two arrows')).toBeVisible()
    expect(screen.queryByText(missing.question)).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('dialog')).queryByText(other.question),
    ).not.toBeInTheDocument()
  },
)

test('reopens a manually related question at the original learned occurrence', async () => {
  const word = buildEntry()
  const row = buildQuestion({ question: 'How are these passages related?' })
  const links = new URL(
    '/rest/v1/prototype_quran_questions_recall__word_links',
    vocabularyLearningUrl,
  ).href
  const saved = new Set<string>()
  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([word]))
  server.use(
    http.get(questions, ({ request }) => {
      const select = new URL(request.url).searchParams.get('select')
      if (!select?.includes('prototype_quran_questions_recall__word_links'))
        return HttpResponse.json([row])

      return HttpResponse.json([
        {
          ...row,
          prototype_quran_questions_recall__word_links: Array.from(
            saved,
            (id) => ({
              id,
              occurrence: word.occurrence,
            }),
          ),
        },
      ])
    }),
    http.post(links, async ({ request }) => {
      expect(await request.json()).toEqual({
        user_id: 'reader',
        question_id: row.id,
        occurrence: word.occurrence,
      })
      saved.add(crypto.randomUUID())

      return new HttpResponse(null, { status: 201 })
    }),
  )

  renderLibrary({ auth: readerAuth })
  const trigger = await screen.findByRole('button', {
    name: 'Study questions for 2:2:2',
  })
  const original = screen
    .getByRole('link', { name: /Original word/ })
    .getAttribute('href')

  await user.click(trigger)
  await user.click(
    await screen.findByRole('button', { name: 'Link a question' }),
  )
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Question' }),
    row.question,
  )
  await user.click(screen.getByRole('button', { name: 'Link to 2:2:2' }))
  const related = await screen.findByText('Related word')

  expect(related.closest('summary')).toHaveFocus()

  await user.keyboard('{Escape}')
  await user.click(trigger)
  await user.click(await screen.findByText(row.question))

  expect(screen.getByText('Example explanation.')).toBeVisible()
  expect(screen.getByText('Related word')).toBeVisible()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('link', { name: /Original word/ })).toHaveAttribute(
    'href',
    original,
  )
})

test('unlinking leaves the question available to link again', async () => {
  const word = buildEntry()
  const row = buildQuestion()
  const link = { id: crypto.randomUUID(), occurrence: word.occurrence }
  const saved = new Set([link])
  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([word]))
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        { ...row, prototype_quran_questions_recall__word_links: [...saved] },
      ]),
    ),
    http.delete(
      new URL(
        '/rest/v1/prototype_quran_questions_recall__word_links',
        vocabularyLearningUrl,
      ).href,
      ({ request }) => {
        const params = new URL(request.url).searchParams
        if (
          params.get('id') !== `eq.${link.id}` ||
          params.get('user_id') !== 'eq.reader'
        )
          return HttpResponse.error()

        saved.delete(link)

        return new HttpResponse(null, { status: 204 })
      },
    ),
  )

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Study questions for 2:2:2' }),
  )
  await user.click(await screen.findByText(row.question))
  await user.click(screen.getByRole('button', { name: 'Unlink question' }))

  expect(
    await screen.findByText('No linked questions for this word.'),
  ).toBeVisible()
  const add = screen.getByRole('button', { name: 'Link a question' })
  expect(add).toHaveFocus()
  await user.click(add)
  expect(screen.getByRole('option', { name: row.question })).toBeInTheDocument()
})

test('keeps the chosen question available to retry after a failed link', async () => {
  const word = buildEntry()
  const row = buildQuestion()
  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([word]))
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        { ...row, prototype_quran_questions_recall__word_links: [] },
      ]),
    ),
    http.post(
      new URL(
        '/rest/v1/prototype_quran_questions_recall__word_links',
        vocabularyLearningUrl,
      ).href,
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Study questions for 2:2:2' }),
  )
  await user.click(
    await screen.findByRole('button', { name: 'Link a question' }),
  )
  const picker = screen.getByRole('combobox', { name: 'Question' })
  expect(picker).toHaveFocus()
  await user.selectOptions(picker, row.question)
  await user.click(screen.getByRole('button', { name: 'Link to 2:2:2' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not save the link',
  )
  expect(picker).toHaveValue(row.id)
  expect(screen.getByRole('button', { name: 'Link to 2:2:2' })).toBeEnabled()
})

test('keeps the answer open when unlinking fails', async () => {
  const word = buildEntry()
  const row = buildQuestion()
  const link = { id: crypto.randomUUID(), occurrence: word.occurrence }
  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([word]))
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        { ...row, prototype_quran_questions_recall__word_links: [link] },
      ]),
    ),
    http.delete(
      new URL(
        '/rest/v1/prototype_quran_questions_recall__word_links',
        vocabularyLearningUrl,
      ).href,
      () => new HttpResponse(null, { status: 503 }),
    ),
  )

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Study questions for 2:2:2' }),
  )
  await user.click(await screen.findByText(row.question))
  await user.click(screen.getByRole('button', { name: 'Unlink question' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not remove the link',
  )
  expect(screen.getByText('Example explanation.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Unlink question' })).toBeEnabled()
})

test('reports an incomplete vocabulary lookup instead of showing an empty word', async () => {
  const word = buildEntry()
  const row = buildQuestion()
  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([word]))
  server.use(http.get(questions, () => HttpResponse.json([row])))

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Study questions for 2:2:2' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load questions',
  )
  expect(
    screen.queryByText('No linked questions for this word.'),
  ).not.toBeInTheDocument()
})
