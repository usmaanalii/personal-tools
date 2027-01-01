import { screen, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import {
  questionSchema,
  topicLength,
} from '@prototype/src/features/study/study-question-client'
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

it('counts a draft source and reopens the saved details in separate sections', async () => {
  const title = 'Which openings have this wording?'
  const url = 'https://example.test/openings'
  const note = 'Compare the two passages.'
  const topic = 'Openings'
  const saved: ReturnType<typeof buildSavedQuestion>[] = []
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      saved.push(questionSchema.parse(await request.json()))

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(screen.getByRole('textbox', { name: 'Question' }), title)
  const addSource = screen.getByText('Add source')
  await user.click(addSource)
  await user.type(screen.getByRole('textbox', { name: 'Source URL' }), url)
  await user.click(addSource)

  expect(screen.getByText('Sources · 1')).toBeVisible()

  await user.click(screen.getByText('Topics', { selector: 'summary' }))
  await user.type(screen.getByRole('textbox', { name: 'Topics' }), topic)
  await user.click(screen.getByText('Note'))
  await user.type(screen.getByRole('textbox', { name: 'Personal note' }), note)
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await user.click(await screen.findByRole('link', { name: title }))
  await openQuestionTools(user)
  await user.click(screen.getByRole('button', { name: 'Edit question' }))

  const editor = within(screen.getByRole('form', { name: 'Edit question' }))

  expect(editor.getByText('Sources · 1')).toBeVisible()
  expect(editor.getByLabelText('Source URL')).not.toBeVisible()
  expect(editor.getByLabelText('Topics')).not.toBeVisible()
  expect(editor.getByLabelText('Personal note')).not.toBeVisible()

  await user.click(editor.getByText('Sources · 1'))

  expect(editor.getByRole('link', { name: url })).toBeVisible()
  expect(editor.getByLabelText('Topics')).not.toBeVisible()
  expect(editor.getByLabelText('Topics')).toHaveValue(topic)
  expect(editor.getByLabelText('Personal note')).toHaveValue(note)
})

it('reopens a collapsed source to focus the invalid URL in a new question', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    'Which opening?',
  )
  const source = screen.getByText('Add source')

  await user.click(source)
  const url = screen.getByRole('textbox', { name: 'Source URL' })
  await user.type(url, 'not a link')
  await user.click(source)

  expect(url).not.toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(url).toBeVisible()
  expect(url).toHaveFocus()
  expect(url).toBeInvalid()
  expect(url).toHaveAccessibleDescription(/HTTP or HTTPS/)
})

it('focuses Topics and clears the error at the length limit while keeping the guidance', async () => {
  const saved = buildSavedQuestion()
  server.use(http.get(questions, () => HttpResponse.json([saved])))
  const { user } = renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${saved.id}`,
  )

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.click(screen.getByText('Topics', { selector: 'summary' }))
  const topics = screen.getByRole('textbox', { name: 'Topics' })
  await user.click(topics)
  await user.paste('a'.repeat(topicLength + 1))
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(topics).toBeInvalid()
  expect(topics).toHaveFocus()
  expect(topics).toHaveAccessibleDescription(
    /80 characters each. Use fewer or shorter topics/,
  )

  await user.keyboard('{End}{Backspace}')

  expect(topics).toHaveValue('a'.repeat(topicLength))
  expect(topics).toBeValid()
  expect(topics).toHaveAccessibleDescription(/80 characters each\.$/)
  expect(
    screen.queryByText('Use fewer or shorter topics.'),
  ).not.toBeInTheDocument()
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
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/?question=${original.id}`
  const { user, unmount } = renderQuranQuestionsRecallPage(path)

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.click(screen.getByText('Topics', { selector: 'summary' }))
  await user.type(
    screen.getByRole('textbox', { name: 'Topics' }),
    'Review, معاني',
  )
  await user.click(screen.getByText('Note'))
  await user.type(
    screen.getByRole('textbox', { name: 'Personal note' }),
    personalNote,
  )
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByText(personalNote)
  unmount()
  const { user: reloadedUser } = renderQuranQuestionsRecallPage(path)

  expect(await screen.findByText(personalNote)).toBeVisible()
  expect(screen.getByText('Review', { exact: true })).toBeVisible()
  expect(screen.getByText('معاني', { exact: true })).toBeVisible()
  expect(screen.getByText(original.answer ?? '')).toBeVisible()

  await openQuestionTools(reloadedUser)
  await reloadedUser.click(
    screen.getByRole('button', { name: 'Edit question' }),
  )
  await reloadedUser.click(screen.getByText('Topics', { selector: 'summary' }))
  await reloadedUser.click(screen.getByText('Note'))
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
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  await screen.findByRole('link', { name: answered.question })
  await user.click(screen.getByRole('button', { name: 'Filters' }))
  const topic = screen.getByRole('textbox', { name: 'Filter by topic' })
  await user.type(topic, 'معاني')

  expect(screen.getAllByRole('link', { name: tagged.question })).toHaveLength(1)
  expect(
    screen.queryByRole('link', { name: answered.question }),
  ).not.toBeInTheDocument()

  await user.clear(topic)
  await user.type(topic, 'Unused topic')
  expect(screen.getByText('No questions match these filters.')).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Reset search and filters' }),
  )
  await user.click(screen.getByRole('checkbox', { name: 'Unanswered only' }))

  expect(screen.getAllByRole('link', { name: tagged.question })).toHaveLength(1)
  expect(
    screen.queryByRole('link', { name: answered.question }),
  ).not.toBeInTheDocument()

  await user.click(
    screen.getByRole('button', { name: 'Reset search and filters' }),
  )

  expect(screen.getByRole('link', { name: tagged.question })).toBeVisible()
  expect(screen.getByRole('link', { name: answered.question })).toBeVisible()
})

it('focuses the first missing citation field and identifies both missing fields', async () => {
  const saved = buildSavedQuestion()
  server.use(http.get(questions, () => HttpResponse.json([saved])))
  const { user } = renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${saved.id}`,
  )

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.click(screen.getByText('Add source'))
  const book = screen.getByRole('textbox', { name: 'Book' })
  await user.type(book, 'A study guide')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(book).toBeValid()
  const author = screen.getByRole('textbox', { name: 'Author' })
  expect(author).toHaveFocus()
  expect(author).toBeInvalid()
  expect(author).toHaveAccessibleDescription(
    'Enter a book, author and locator.',
  )
  expect(screen.getByRole('textbox', { name: 'Locator' })).toBeInvalid()

  await user.type(author, 'Author')

  expect(author).toBeValid()

  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(screen.getByRole('textbox', { name: 'Locator' })).toHaveFocus()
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

      if (!changes || typeof changes !== 'object')
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json([questionSchema.parse({ ...saved, ...changes })])
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${saved.id}`,
  )

  expect(await screen.findByText('No sources attached')).toBeVisible()

  await openQuestionTools(user)
  await user.click(screen.getByRole('button', { name: 'Edit question' }))
  await user.click(screen.getByText('Add source'))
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

it('focuses an unsupported source URL and clears its error after correction', async () => {
  const saved = buildSavedQuestion()
  server.use(http.get(questions, () => HttpResponse.json([saved])))
  const { user } = renderQuranQuestionsRecallPage(
    `/quran-questions-recall/?question=${saved.id}`,
  )

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.click(screen.getByText('Add source'))
  const source = screen.getByRole('textbox', { name: 'Source URL' })
  await user.type(source, 'ftp://example.test/book')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))

  expect(source).toHaveFocus()
  expect(source).toBeInvalid()
  expect(source).toHaveAccessibleDescription(
    'Enter an HTTP or HTTPS link without sign-in credentials.',
  )

  await user.keyboard('{Control>}a{/Control}')
  await user.paste('https://example.test/book')

  expect(source).toBeValid()
  expect(source).not.toHaveAccessibleDescription()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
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
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/?question=${original.id}`
  const { user, unmount } = renderQuranQuestionsRecallPage(path)

  await openQuestionTools(user)
  await user.click(await screen.findByRole('button', { name: 'Edit question' }))
  await user.click(screen.getByText('Add source'))
  await user.type(screen.getByRole('textbox', { name: 'Source URL' }), url)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByRole('button', { name: 'Edit question' })
  unmount()
  renderQuranQuestionsRecallPage(path)

  expect(await screen.findByRole('link', { name: url })).toHaveAttribute(
    'href',
    url,
  )
  expect(screen.getByText('Supplied citation · Unchecked')).toBeVisible()
})

it('keeps the citation marked as checked when the question reopens', async () => {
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
  const path = `${import.meta.env.BASE_URL}quran-questions-recall/?question=${original.id}`
  const { user, unmount } = renderQuranQuestionsRecallPage(path)

  expect(await screen.findByText('Supplied citation · Unchecked')).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'I checked this source' }),
  )
  await screen.findByText('Checked by you')
  unmount()
  renderQuranQuestionsRecallPage(path)

  expect(await screen.findByText('Checked by you')).toBeVisible()
})
