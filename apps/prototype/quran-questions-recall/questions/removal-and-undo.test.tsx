import { screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { buildQuestion } from '../test-utils/study-recall-testing'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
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

it.each(['success', 'already deleted', 'failure'] as const)(
  'keeps focus in the second draft after a delayed removal (%s)',
  async (result) => {
    const first = buildSavedQuestion()
    const responses = {
      success: HttpResponse.json([first]),
      'already deleted': HttpResponse.json([]),
      failure: new HttpResponse(null, { status: 503 }),
    }

    const second = buildQuestion({ question: 'Another question' })
    const pending = Promise.withResolvers<Response>()
    server.use(
      http.get(questions, () => HttpResponse.json([first, second])),
      http.delete(questions, () => pending.promise),
    )

    const { user } = renderQuranQuestionsRecallPage(
      '/quran-questions-recall/?view=library',
    )
    await user.click(await screen.findByRole('link', { name: first.question }))
    await openQuestionTools(user)
    await user.click(screen.getByRole('button', { name: 'Remove question' }))
    await user.click(screen.getByRole('button', { name: 'Close question' }))
    await user.click(screen.getByRole('link', { name: second.question }))
    await openQuestionTools(user)
    await user.click(screen.getByRole('button', { name: 'Edit question' }))
    const title = screen.getByRole('textbox', { name: 'Display title' })
    await user.type(title, 'Unsaved draft')

    pending.resolve(responses[result])

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Remove question' }),
      ).toBeEnabled(),
    )
    await new Promise(requestAnimationFrame)

    expect(title).toHaveFocus()
    expect(title).toHaveValue('Unsaved draft')
    expect(
      screen.queryByRole('button', { name: 'Retry removal' }),
    ).not.toBeInTheDocument()
  },
)

it('disables removal during undo and keeps focus in the second draft after restoration', async () => {
  const first = buildSavedQuestion()
  const second = { ...first, id: accountId, question: 'Another question' }
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([first, second])),
    http.delete(questions, () => HttpResponse.json([first])),
    http.post(questions, () => pending.promise),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(await screen.findByRole('link', { name: first.question }))
  await openQuestionTools(user)
  await user.click(screen.getByRole('button', { name: 'Remove question' }))
  await user.click(await screen.findByRole('button', { name: 'Undo removal' }))
  await user.click(screen.getByRole('link', { name: second.question }))

  await openQuestionTools(user)
  const remove = screen.getByRole('button', { name: 'Remove question' })
  expect(remove).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'Edit question' }))
  const title = screen.getByRole('textbox', { name: 'Display title' })
  await user.type(title, 'Unsaved draft')

  pending.resolve(new HttpResponse(null, { status: 201 }))

  await waitFor(() => expect(remove).toBeEnabled())
  await new Promise(requestAnimationFrame)

  expect(title).toHaveFocus()
  expect(title).toHaveValue('Unsaved draft')

  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(screen.getByRole('link', { name: first.question })).toBeVisible()
})

it('disables undo during a second removal and offers it again if removal fails', async () => {
  const first = buildSavedQuestion()
  const second = { ...first, id: accountId, question: 'Another question' }
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([first, second])),
    http.delete(questions, () => HttpResponse.json([first]), { once: true }),
    http.delete(questions, () => pending.promise),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(await screen.findByRole('link', { name: first.question }))
  await openQuestionTools(user)
  await user.click(screen.getByRole('button', { name: 'Remove question' }))
  const undo = await screen.findByRole('button', { name: 'Undo removal' })
  await user.click(screen.getByRole('link', { name: second.question }))
  await openQuestionTools(user)
  await user.click(screen.getByRole('button', { name: 'Remove question' }))

  expect(undo).toBeDisabled()

  pending.resolve(new HttpResponse(null, { status: 503 }))

  expect(
    await screen.findByRole('button', { name: 'Retry removal' }),
  ).toBeEnabled()
  expect(undo).toBeEnabled()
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
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  const note = await screen.findByRole('link', { name: original.question })
  const href = note.getAttribute('href')
  await user.click(note)
  await openQuestionTools(user)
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

it('focuses Saved questions after removing a question that was already deleted', async () => {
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

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  await user.click(await screen.findByRole('link', { name: question.question }))
  await openQuestionTools(user)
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
