import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it } from 'vitest'
import { server } from '../src/test-server'
import {
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import {
  accountId,
  questions,
  renderStudyLibraryPage,
} from './test-utils/study-library-testing'

beforeEach(() => {
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
  )
})

function buildSavedQuestion(
  overrides: { readonly question?: string; readonly answer?: string } = {},
) {
  return {
    id: '4ba125c7-28c4-4154-86e0-9a5294006557',
    question: 'The original question',
    answer: null,
    edition: null,
    page: null,
    surah: null,
    aayah: null,
    word: null,
    ...overrides,
  }
}

it('reopens the updated title and answer alongside the original question after an edit retry', async () => {
  const original = buildSavedQuestion()
  const state = { row: original, interrupted: false }
  const title = 'A clearer title'
  const answer = 'A new answer'
  server.use(
    http.get(questions, () => HttpResponse.json([state.row])),
    http.patch(questions, async ({ request }) => {
      if (new URL(request.url).searchParams.get('id') !== `eq.${original.id}`)
        return new HttpResponse(null, { status: 400 })

      if (!state.interrupted) {
        state.interrupted = true

        return new HttpResponse(null, { status: 503 })
      }

      const edits: unknown = await request.json()
      if (!edits || typeof edits !== 'object')
        return new HttpResponse(null, { status: 400 })

      state.row = { ...state.row, ...edits }

      return HttpResponse.json([state.row])
    }),
  )
  const path = `${import.meta.env.BASE_URL}study-library/?question=${original.id}`
  const { user, unmount } = renderStudyLibraryPage(path)

  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.type(screen.getByRole('textbox', { name: 'Display title' }), title)
  await user.type(screen.getByRole('textbox', { name: 'Answer' }), answer)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not save changes',
  )
  expect(screen.getByRole('heading', { name: original.question })).toBeVisible()
  expect(screen.getByText('Unanswered')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry changes' }))
  await screen.findByRole('heading', { name: title })
  unmount()
  renderStudyLibraryPage(path)

  expect(await screen.findByRole('heading', { name: title })).toBeVisible()
  expect(screen.getByText(original.question)).toBeVisible()
  expect(screen.getByText(answer)).toBeVisible()
})

it('shows only the favourited question after reloading the library', async () => {
  const favourite = buildSavedQuestion({ question: 'Keep this question' })
  const other = {
    ...buildSavedQuestion({ question: 'Another question' }),
    id: accountId,
  }
  const state = { row: favourite }
  server.use(
    http.get(questions, () => HttpResponse.json([state.row, other])),
    http.patch(questions, async ({ request }) => {
      if (new URL(request.url).searchParams.get('id') !== `eq.${favourite.id}`)
        return new HttpResponse(null, { status: 400 })

      const changes: unknown = await request.json()
      if (!changes || typeof changes !== 'object')
        return new HttpResponse(null, { status: 400 })

      state.row = { ...state.row, ...changes }

      return HttpResponse.json([state.row])
    }),
  )
  const path = `${import.meta.env.BASE_URL}study-library/?view=library`
  const { user, unmount } = renderStudyLibraryPage(path)

  await user.click(
    await screen.findByRole('link', { name: favourite.question }),
  )
  await user.click(
    screen.getByRole('button', { name: 'Favourite', pressed: false }),
  )
  await screen.findByRole('button', { name: 'Favourite', pressed: true })
  unmount()
  const { user: reloadedUser } = renderStudyLibraryPage(path)

  await screen.findByRole('link', { name: other.question })
  await reloadedUser.click(
    screen.getByRole('checkbox', { name: 'Favourites only' }),
  )

  expect(screen.getByRole('link', { name: favourite.question })).toBeVisible()
  expect(
    screen.queryByRole('link', { name: other.question }),
  ).not.toBeInTheDocument()
})

it('restores the same question link and image after retrying removal and undoing it', async () => {
  const original = {
    ...buildSavedQuestion(),
    image_data: 'data:image/png;base64,AAAA',
    image_description: 'A synthetic diagram',
  }
  const state: { row: unknown; interrupted: boolean } = {
    row: original,
    interrupted: false,
  }
  server.use(
    http.get(questions, () => HttpResponse.json(state.row ? [state.row] : [])),
    http.delete(questions, ({ request }) => {
      if (new URL(request.url).searchParams.get('id') !== `eq.${original.id}`)
        return new HttpResponse(null, { status: 400 })

      if (!state.interrupted) {
        state.interrupted = true

        return new HttpResponse(null, { status: 503 })
      }

      const row = state.row
      state.row = undefined

      return HttpResponse.json([row])
    }),
    http.post(questions, async ({ request }) => {
      state.row = await request.json()

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  const note = await screen.findByRole('link', { name: original.question })
  const href = note.getAttribute('href')
  await user.click(note)
  await user.click(screen.getByRole('button', { name: 'Remove question' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not remove question',
  )
  expect(
    screen.getByRole('img', { name: original.image_description }),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry removal' }))
  const undo = await screen.findByRole('button', { name: 'Undo removal' })
  expect(
    screen.queryByRole('link', { name: original.question }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('img', { name: original.image_description }),
  ).not.toBeInTheDocument()

  await user.click(undo)
  const restored = await screen.findByRole('link', { name: original.question })
  expect(restored).toHaveAttribute('href', href)
  await user.click(restored)
  expect(
    screen.getByRole('img', { name: original.image_description }),
  ).toBeVisible()
})

it('reopens mixed-language topics and a personal note alongside the original answer', async () => {
  const original = buildSavedQuestion({ answer: 'The original answer.' })
  const state = { row: original }
  const personalNote = 'Review this tomorrow.'
  server.use(
    http.get(questions, () => HttpResponse.json([state.row])),
    http.patch(questions, async ({ request }) => {
      const changes: unknown = await request.json()
      if (!changes || typeof changes !== 'object')
        return new HttpResponse(null, { status: 400 })

      state.row = { ...state.row, ...changes }

      return HttpResponse.json([state.row])
    }),
  )
  const path = `${import.meta.env.BASE_URL}study-library/?question=${original.id}`
  const { user, unmount } = renderStudyLibraryPage(path)

  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Topics' }),
    'Review, معاني',
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Personal note' }),
    personalNote,
  )
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByText(personalNote)
  unmount()
  const { user: reloadedUser } = renderStudyLibraryPage(path)

  expect(await screen.findByText(personalNote)).toBeVisible()
  expect(screen.getByText('Review', { exact: true })).toBeVisible()
  expect(screen.getByText('معاني', { exact: true })).toBeVisible()
  expect(screen.getByText(original.answer ?? '')).toBeVisible()

  await reloadedUser.click(
    screen.getByRole('button', { name: 'Edit question' }),
  )
  expect(screen.getByRole('textbox', { name: 'Topics' })).toHaveValue(
    'Review, معاني',
  )
  expect(screen.getByRole('textbox', { name: 'Personal note' })).toHaveValue(
    personalNote,
  )
})

it('shows one matching question across topic and unanswered filters and restores the list after clearing', async () => {
  const tagged = {
    ...buildSavedQuestion({ question: 'Question with two topics' }),
    topics: ['Review', 'معاني'],
  }
  const answered = {
    ...buildSavedQuestion({
      question: 'Answered question',
      answer: 'An answer',
    }),
    id: accountId,
    topics: ['Review'],
  }
  server.use(http.get(questions, () => HttpResponse.json([tagged, answered])))
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  await screen.findByRole('link', { name: answered.question })
  const topic = screen.getByRole('textbox', { name: 'Filter by topic' })
  await user.type(topic, 'معاني')

  expect(screen.getAllByRole('link', { name: tagged.question })).toHaveLength(1)
  expect(
    screen.queryByRole('link', { name: answered.question }),
  ).not.toBeInTheDocument()

  await user.clear(topic)
  await user.type(topic, 'Unused topic')
  expect(screen.getByText('No questions match these filters.')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  await user.click(screen.getByRole('checkbox', { name: 'Unanswered only' }))

  expect(screen.getAllByRole('link', { name: tagged.question })).toHaveLength(1)
  expect(
    screen.queryByRole('link', { name: answered.question }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Clear filters' }))

  expect(screen.getByRole('link', { name: tagged.question })).toBeVisible()
  expect(screen.getByRole('link', { name: answered.question })).toBeVisible()
})
