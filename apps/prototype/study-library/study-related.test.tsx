import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import {
  questions,
  renderStudyLibraryPage,
} from './test-utils/study-library-testing'

it('preserves the manual draft after opening a related question and saves it as that question’s follow-up', async () => {
  const parent = {
    id: '21900000-0000-4000-8000-000000000010',
    question: 'Which words begin the first pair?',
    display_title: 'The first pair',
    answer: 'Read each opening with what follows.',
    page: null,
    edition: null,
    surah: null,
    aayah: null,
    word: null,
  }
  const question = 'How does the first pair differ?'
  const answer = 'Compare the words after the opening.'
  const rows: unknown[] = [parent]
  server.use(
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderStudyLibraryPage('/study-library/?view=library')

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.type(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
    answer,
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  const matches = await screen.findByRole('region', {
    name: 'Related questions',
  })
  expect(within(matches).getByText(parent.display_title)).toBeVisible()
  expect(
    within(matches).getByText(/Matching phrase.*the first pair/iu),
  ).toBeVisible()

  await user.click(
    within(matches).getByRole('button', { name: 'Open existing' }),
  )
  expect(await screen.findByText(parent.answer)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Return to draft' }))

  expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue(
    question,
  )
  expect(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
  ).toHaveValue(answer)

  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await user.click(
    within(
      await screen.findByRole('region', { name: 'Related questions' }),
    ).getByRole('button', { name: 'Add as follow-up' }),
  )
  await user.click(await screen.findByRole('link', { name: question }))

  const detail = await screen.findByRole('region', { name: question })
  expect(
    within(detail).getByRole('link', { name: parent.display_title }),
  ).toHaveAttribute('href', `/study-library/?question=${parent.id}`)
})

it('keeps the question and answer available after the related lookup fails', async () => {
  mockPageFontAndGetRegistry()
  const question = 'How should I recall the sequence?'
  const answer = 'Say each opening before the next.'
  const writes: string[] = []
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
    http.get(questions, () => new HttpResponse(null, { status: 503 })),
    http.post(questions, ({ request }) => {
      writes.push(request.method)

      return new HttpResponse(null, { status: 503 })
    }),
  )
  const { user } = renderStudyLibraryPage('/study-library/?view=library')

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.type(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
    answer,
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  const comparison = await screen.findByRole('region', {
    name: 'Related questions',
  })
  expect(within(comparison).getByRole('alert')).toHaveTextContent(
    'Could not look up related questions',
  )
  expect(
    within(comparison).queryByRole('button', { name: 'Add as follow-up' }),
  ).not.toBeInTheDocument()
  expect(writes).toHaveLength(0)

  await user.click(
    within(comparison).getByRole('button', { name: 'Return to draft' }),
  )

  expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue(
    question,
  )
  expect(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
  ).toHaveValue(answer)
})
