import { screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import { questionSchema } from '@prototype/src/features/study/study-question-client'
import {
  accountId,
  questions,
  openQuestionTools,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'
import {
  buildSavedQuestion,
  mockUnavailableStudyPage,
} from '../test-utils/saved-questions'

beforeEach(mockUnavailableStudyPage)

it('sends only the new title when the answer and collapsed supporting fields are unchanged', async () => {
  const original = questionSchema.parse({
    ...buildSavedQuestion({ answer: ' Two openings ' }),
    image_data: 'data:image/png;base64,AAAA',
    image_description: ' First opening ',
    topics: ['Pauses, pair one'],
    personal_note: ' Preserve the spacing. ',
    answer_support: {
      quotation: ' Extract ',
      memory_cue: ' First line ',
      sources: [],
    },
  })

  const patches: unknown[] = []
  server.use(
    http.get(questions, () => HttpResponse.json([original])),
    http.patch(questions, async ({ request }) => {
      const changes = await request.json()
      patches.push(changes)

      return HttpResponse.json([
        { ...original, ...questionSchema.partial().parse(changes) },
      ])
    }),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${original.id}`,
  )
  const title = 'Two openings'

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.type(screen.getByRole('textbox', { name: 'Display title' }), title)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByRole('heading', { name: title })

  expect(patches).toEqual([{ display_title: title }])
})

it('reopens a replacement private image with its edited description', async () => {
  const original = questionSchema.parse({
    ...buildSavedQuestion(),
    image_data: 'data:image/png;base64,AAAA',
    image_description: 'First opening',
  })

  const description = 'Both openings'
  const state = { row: original }
  server.use(
    http.get(questions, () => HttpResponse.json([state.row])),
    http.patch(questions, async ({ request }) => {
      const changes = questionSchema.partial().parse(await request.json())
      state.row = questionSchema.parse({ ...state.row, ...changes })

      return HttpResponse.json([state.row])
    }),
  )

  const path = `/quran-questions-recall/?question=${original.id}`
  const { user, unmount } = renderQuranQuestionsRecallPage(path)

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.click(screen.getByText('Private image · 1'))
  const caption = screen.getByRole('textbox', { name: 'Image description' })

  expect(caption).toHaveValue(original.image_description)

  await user.upload(
    screen.getByLabelText('Private image (optional)'),
    new File(['abc'], 'pair.png', { type: 'image/png' }),
  )
  await user.clear(caption)
  await user.type(caption, description)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByRole('button', { name: 'Edit question' })
  unmount()
  renderQuranQuestionsRecallPage(path)

  expect(await screen.findByRole('img', { name: description })).toHaveAttribute(
    'src',
    'data:image/png;base64,YWJj',
  )
})

it('labels a saved question without a confirmed passage as Unlinked', async () => {
  const question = buildSavedQuestion()
  server.use(http.get(questions, () => HttpResponse.json([question])))

  renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${question.id}`,
  )

  const detail = await screen.findByRole('region', { name: question.question })

  expect(within(detail).getByText('Unlinked')).toBeVisible()
})

it('shows the answer with Study tools closed, then groups actions under Study and Manage', async () => {
  const answer = 'Read both openings.'
  const question = questionSchema.parse({
    ...buildSavedQuestion({ answer }),
    passages: [
      { surah: 1, start: 1, end: 1 },
      { surah: 1, start: 2, end: 2 },
    ],
  })

  server.use(http.get(questions, () => HttpResponse.json([question])))

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${question.id}`,
  )

  expect(await screen.findByText(answer)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Open passage 1:1' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Favourite' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Compare passages' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Remove question' })).toBeNull()

  await user.click(
    screen.getByRole('button', { name: 'Study tools', expanded: false }),
  )

  const study = within(screen.getByRole('group', { name: 'Study' }))
  const actions = within(screen.getByRole('group', { name: 'Manage' }))

  expect(study.getByRole('button', { name: 'Compare passages' })).toBeVisible()
  expect(study.getByText('Memorisation map')).toBeVisible()
  expect(study.getByText('Practise transitions')).toBeVisible()
  expect(
    actions.getByRole('button', { name: 'Edit question' }),
  ).toHaveTextContent('Edit question')
  expect(
    actions.getByRole('button', { name: 'Add follow-up' }),
  ).toHaveTextContent('Add follow-up')
  expect(
    actions.getByRole('button', { name: 'Remove question' }),
  ).toHaveTextContent('Remove question')
})

it('keeps focus on Favourite when a delayed title edit is saved', async () => {
  const original = buildSavedQuestion()
  const title = 'A clearer title'
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([original])),
    http.patch(questions, () => pending.promise),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${original.id}`,
  )

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.type(screen.getByRole('textbox', { name: 'Display title' }), title)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  const favourite = screen.getByRole('button', { name: 'Favourite' })
  favourite.focus()

  pending.resolve(HttpResponse.json([{ ...original, display_title: title }]))

  expect(await screen.findByRole('heading', { name: title })).toBeVisible()
  await new Promise(requestAnimationFrame)

  expect(favourite).toHaveFocus()
})

it('keeps the edited answer ready for retry when its revision is missing', async () => {
  const original = { ...buildSavedQuestion(), answer_revision: undefined }
  const patch = vi.fn(() => HttpResponse.json([original]))
  const answer = 'An unsaved answer'
  server.use(
    http.get(questions, () => HttpResponse.json([original])),
    http.patch(questions, patch),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${original.id}`,
  )

  await openQuestionTools(user)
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
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/?question=${original.id}`
  const { user, unmount } = renderQuranQuestionsRecallPage(path)

  await openQuestionTools(user)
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
  renderQuranQuestionsRecallPage(path)

  expect(await screen.findByRole('heading', { name: title })).toBeVisible()
  expect(screen.getByText(original.question)).toBeVisible()
  expect(screen.getByText(answer)).toBeVisible()
})

it('keeps the draft but blocks saving over a newer answer until the editor reopens', async () => {
  const original = {
    ...buildSavedQuestion({ answer: 'Original answer' }),
    answer_revision: '21900000-0000-4000-8000-000000000008',
  }

  const latest = {
    ...original,
    answer: 'Other device',
    answer_revision: accountId,
  }
  server.use(
    http.get(questions, () => HttpResponse.json([original]), { once: true }),
    http.get(questions, () => HttpResponse.json([latest])),
    http.patch(questions, () => HttpResponse.json([])),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${original.id}`,
  )

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  const answer = screen.getByRole('textbox', { name: 'Answer' })
  await user.clear(answer)
  await user.type(answer, 'Local draft')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(
    await screen.findByText(latest.answer, { selector: 'p' }),
  ).toBeVisible()
  expect(answer).toHaveValue('Local draft')
  expect(screen.getByRole('alert')).toHaveTextContent(/answer changed/i)
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'Cancel edit' }))
  await user.click(screen.getByRole('button', { name: 'Edit question' }))

  expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveValue(
    latest.answer,
  )
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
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
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`
  const { user, unmount } = renderQuranQuestionsRecallPage(path)

  await user.click(
    await screen.findByRole('link', { name: favourite.question }),
  )
  await user.click(
    screen.getByRole('button', { name: 'Favourite', pressed: false }),
  )
  await screen.findByRole('button', { name: 'Favourite', pressed: true })
  unmount()
  const { user: reloadedUser } = renderQuranQuestionsRecallPage(path)

  await screen.findByRole('link', { name: other.question })
  await reloadedUser.click(screen.getByRole('button', { name: 'Filters' }))
  await reloadedUser.click(
    screen.getByRole('checkbox', { name: 'Favourites only' }),
  )

  expect(screen.getByRole('link', { name: favourite.question })).toBeVisible()
  expect(
    screen.queryByRole('link', { name: other.question }),
  ).not.toBeInTheDocument()
})

it('offers a follow-up retry without taking focus from Favourite', async () => {
  const parent = buildSavedQuestion()
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([parent])),
    http.post(questions, () => pending.promise),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${parent.id}`,
  )

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Add follow-up' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Follow-up title' }),
    'Which source explains this?',
  )

  await user.click(screen.getByRole('button', { name: 'Save follow-up' }))
  const favourite = screen.getByRole('button', { name: 'Favourite' })
  favourite.focus()

  pending.resolve(new HttpResponse(null, { status: 503 }))

  expect(
    await screen.findByRole('button', { name: 'Retry save' }),
  ).toBeEnabled()
  expect(favourite).toHaveFocus()
})

it('shows the saved follow-up with a link back to the original question', async () => {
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
  const parentPath = `${import.meta.env.BASE_URL}quran-questions-recall/?question=${parent.id}`
  const { user, unmount } = renderQuranQuestionsRecallPage(parentPath)

  await openQuestionTools(user)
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
  renderQuranQuestionsRecallPage(childPath)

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

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${question.id}`,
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
