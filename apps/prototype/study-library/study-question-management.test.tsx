import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it, vi } from 'vitest'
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
    answer_revision: '21900000-0000-4000-8000-000000000008',
    edition: null,
    page: null,
    surah: null,
    aayah: null,
    word: null,
    ...overrides,
  }
}

it('groups favourite and edit icons with a labelled follow-up action and keeps removal explicit', async () => {
  const question = buildSavedQuestion()
  server.use(http.get(questions, () => HttpResponse.json([question])))

  renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${question.id}`,
  )

  const actions = within(
    await screen.findByRole('group', { name: 'Question actions' }),
  )

  expect(
    actions.getByRole('button', { name: 'Favourite' }),
  ).not.toHaveTextContent(/\S/)
  expect(
    actions.getByRole('button', { name: 'Edit question' }),
  ).not.toHaveTextContent(/\S/)
  expect(
    actions.getByRole('button', { name: 'Add follow-up' }),
  ).toHaveTextContent('Add follow-up')
  expect(
    screen.getByRole('button', { name: 'Remove question' }),
  ).toHaveTextContent('Remove question')
})

it('keeps an edited answer for retry without sending a patch when its revision is missing', async () => {
  const original = { ...buildSavedQuestion(), answer_revision: undefined }
  const patch = vi.fn(() => HttpResponse.json([original]))
  const answer = 'An unsaved answer'
  server.use(
    http.get(questions, () => HttpResponse.json([original])),
    http.patch(questions, patch),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${original.id}`,
  )

  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.type(screen.getByRole('textbox', { name: 'Answer' }), answer)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(
    await screen.findByRole('button', { name: 'Retry changes' }),
  ).toBeVisible()
  expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveValue(answer)
  expect(patch).not.toHaveBeenCalled()
})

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

it('returns focus to the empty library and offers no undo for an already deleted question', async () => {
  const question = buildSavedQuestion()
  server.use(
    http.get(questions, () => HttpResponse.json([question]), { once: true }),
    http.get(questions, () => HttpResponse.json([])),
    http.delete(questions, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        params.get('id') !== `eq.${question.id}` ||
        params.get('user_id') !== `eq.${accountId}`
      )
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json([])
    }),
  )

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?view=library`,
  )

  await user.click(await screen.findByRole('link', { name: question.question }))
  await user.click(screen.getByRole('button', { name: 'Remove question' }))

  expect(await screen.findByText('No saved questions yet.')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Undo removal' }),
  ).not.toBeInTheDocument()
  await waitFor(() => {
    expect(
      screen.getByRole('heading', { name: 'Saved questions' }),
    ).toHaveFocus()
  })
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

it('saves a titled follow-up with links to open the child and parent independently', async () => {
  const parent = buildSavedQuestion()
  const title = 'What comes next?'
  const answer = 'Repeat the second opening.'
  const state: { followUp?: Record<string, unknown> } = {}
  server.use(
    http.get(questions, () =>
      HttpResponse.json(state.followUp ? [parent, state.followUp] : [parent]),
    ),
    http.post(questions, async ({ request }) => {
      const payload: unknown = await request.json()
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('parent_id' in payload) ||
        payload.parent_id !== parent.id
      )
        return new HttpResponse(null, { status: 400 })

      state.followUp = { ...payload }

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const parentPath = `${import.meta.env.BASE_URL}study-library/?question=${parent.id}`
  const { user, unmount } = renderStudyLibraryPage(parentPath)

  await user.click(await screen.findByRole('button', { name: 'Add follow-up' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Follow-up title' }),
    title,
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Answer (optional)' }),
    answer,
  )
  await user.click(screen.getByRole('button', { name: 'Save follow-up' }))
  const followUp = await screen.findByRole<HTMLAnchorElement>('link', {
    name: title,
  })
  const childPath =
    new URL(followUp.href).pathname + new URL(followUp.href).search
  unmount()
  renderStudyLibraryPage(childPath)

  expect(await screen.findByRole('heading', { name: title })).toBeVisible()
  expect(screen.getByText(answer)).toBeVisible()
  expect(screen.getByRole('link', { name: parent.question })).toHaveAttribute(
    'href',
    parentPath,
  )
})

it('shows the current answer before the dated, superseded answers on reopen', async () => {
  const current = 'Read the paired openings together.'
  const original = 'Read only the first opening.'
  const question = {
    ...buildSavedQuestion({ answer: current }),
    archived_answers: [
      { answer: original, superseded_at: '2026-12-24T18:30:00+00:00' },
    ],
  }
  server.use(http.get(questions, () => HttpResponse.json([question])))

  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${question.id}`,
  )
  const currentAnswer = await screen.findByText(current)
  await user.click(screen.getByText('Superseded answers'))

  const history = screen.getByRole('list', { name: 'Superseded answers' })
  expect(within(history).getByText(original)).toBeVisible()
  expect(within(history).getByText(/24 Dec 2026/u)).toBeVisible()
  expect(currentAnswer.compareDocumentPosition(history)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
})

it('shows a supplied book citation, quotation and memory cue after editing an uncited answer', async () => {
  const analysis = 'The second opening introduces a new pair.'
  const quote = 'The second opening'
  const cue = 'Recall the second pair.'
  const book = 'A synthetic study guide'
  const author = 'Example Author'
  const locator = 'Page 14'
  const saved = buildSavedQuestion({ answer: analysis })
  server.use(
    http.get(questions, () => HttpResponse.json([saved])),
    http.patch(questions, async ({ request }) => {
      const changes: unknown = await request.json()

      return HttpResponse.json([{ ...saved, ...Object(changes) }])
    }),
  )
  const { user } = renderStudyLibraryPage(
    `${import.meta.env.BASE_URL}study-library/?question=${saved.id}`,
  )

  expect(await screen.findByText('No sources attached')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Edit question' }))
  await user.type(screen.getByRole('textbox', { name: 'Quotation' }), quote)
  await user.type(screen.getByRole('textbox', { name: 'Memory cue' }), cue)
  await user.type(screen.getByRole('textbox', { name: 'Book' }), book)
  await user.type(screen.getByRole('textbox', { name: 'Author' }), author)
  await user.type(screen.getByRole('textbox', { name: 'Locator' }), locator)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  const sources = await screen.findByRole('region', { name: 'Sources' })
  expect(
    within(sources).getByText(`${book} · ${author} · ${locator}`),
  ).toBeVisible()
  expect(
    within(sources).getByText('Supplied citation · Unchecked'),
  ).toBeVisible()
  expect(
    within(screen.getByRole('region', { name: 'Quotation' })).getByText(quote),
  ).toBeVisible()
  expect(
    within(screen.getByRole('region', { name: 'Analysis' })).getByText(
      analysis,
    ),
  ).toBeVisible()
  expect(
    within(screen.getByRole('region', { name: 'Memory cue' })).getByText(cue),
  ).toBeVisible()
})

it('reopens a supplied URL citation as an unchecked link', async () => {
  const url = 'https://example.test/sample-reference'
  const original = buildSavedQuestion({ answer: 'Compare both openings.' })
  const state: { question: typeof original } = { question: original }
  server.use(
    http.get(questions, () => HttpResponse.json([state.question])),
    http.patch(questions, async ({ request }) => {
      const changes: unknown = await request.json()
      if (!changes || typeof changes !== 'object')
        return new HttpResponse(null, { status: 400 })

      state.question = { ...state.question, ...changes }

      return HttpResponse.json([state.question])
    }),
  )
  const path = `${import.meta.env.BASE_URL}study-library/?question=${original.id}`
  const { user, unmount } = renderStudyLibraryPage(path)

  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.type(screen.getByRole('textbox', { name: 'Source URL' }), url)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByRole('button', { name: 'Edit question' })
  unmount()
  renderStudyLibraryPage(path)

  expect(await screen.findByRole('link', { name: url })).toHaveAttribute(
    'href',
    url,
  )
  expect(screen.getByText('Supplied citation · Unchecked')).toBeVisible()
})

it('keeps the user’s explicit source check when the question reopens', async () => {
  const url = 'https://example.test/qaf-labelled-citation'
  const original = {
    ...buildSavedQuestion({ answer: 'Compare both openings.' }),
    answer_support: {
      quotation: '',
      memory_cue: '',
      sources: [{ kind: 'web', url, id: accountId }],
    },
  }
  const state = { question: original }
  server.use(
    http.get(questions, () => HttpResponse.json([state.question])),
    http.patch(questions, async ({ request }) => {
      if (
        new URL(request.url).searchParams.get('answer_revision') !==
        `eq.${original.answer_revision}`
      )
        return HttpResponse.json([])

      const changes: unknown = await request.json()
      if (!changes || typeof changes !== 'object')
        return new HttpResponse(null, { status: 400 })

      state.question = { ...state.question, ...changes }

      return HttpResponse.json([state.question])
    }),
  )
  const path = `${import.meta.env.BASE_URL}study-library/?question=${original.id}`
  const { user, unmount } = renderStudyLibraryPage(path)

  expect(await screen.findByText('Supplied citation · Unchecked')).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'I checked this source' }),
  )
  await screen.findByText('Checked by you')
  unmount()
  renderStudyLibraryPage(path)

  expect(await screen.findByText('Checked by you')).toBeVisible()
})
