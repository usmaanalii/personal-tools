import { screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import {
  fontIntegrity,
  getQulAssetUrl,
  buildFontResponse,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  questionSchema,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import {
  buildPageHandlers,
  serveStudyEditions,
} from '../test-utils/study-editions'
import { buildQuestion } from '../test-utils/study-recall-testing'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import {
  questions,
  openStudyTool,
  openQuestionTools,
  renderQuranQuestionsRecallPage,
} from '../test-utils/quran-questions-recall-testing'

it('opens a new question with the selected word in its aayah', async () => {
  serveStudyEditions()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=3',
  )

  await user.click(await screen.findByRole('button', { name: 'إِنَّ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))

  const editor = within(screen.getByRole('form', { name: 'New question' }))
  const excerpt = editor.getByRole('region', { name: '2:6' })

  expect(excerpt).toHaveTextContent('إِنَّ ٱلَّذِينَ')
  expect(within(excerpt).getByRole('mark')).toHaveTextContent('إِنَّ')
  expect(editor.getByRole('textbox', { name: 'Question' })).toHaveFocus()
  expect(
    editor.getByRole('textbox', { name: 'Answer (optional)' }),
  ).toBeVisible()
  expect(editor.getByRole('button', { name: 'Save question' })).toBeVisible()
})

it('shows a short excerpt around the selected word in a long aayah', async () => {
  serveStudyEditions()
  server.use(...buildPageHandlers('qul-1405h/p48'))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=48',
  )

  await user.click(await screen.findByRole('button', { name: 'سَفِيهًا' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  const excerpt = screen.getByRole('region', { name: '2:282' })

  expect(excerpt).toHaveTextContent(/… .*ٱلۡحَقُّ سَفِيهًا أَوۡ .* …/)
  expect(within(excerpt).getByRole('mark')).toHaveTextContent('سَفِيهًا')
  expect(screen.getByRole('textbox', { name: 'Question' })).toHaveFocus()
})

it('keeps the first word and draft through cancellation and confirmation of another aayah', async () => {
  serveStudyEditions()
  server.use(
    http.get(questions, () => HttpResponse.json([])),
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({
        page: 2,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [{ glyph: '', ref: '2:5:1', text: 'أُو۟لَـٰٓئِكَ' }],
          },
        ],
      }),
    ),
  )

  const title = 'Which word follows?'
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=3',
  )

  await user.click(await screen.findByRole('button', { name: 'إِنَّ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.type(screen.getByRole('textbox', { name: 'Question' }), title)
  await user.click(screen.getByRole('button', { name: 'Add location' }))
  const search = screen.getByRole('searchbox', {
    name: 'Aayah or Arabic phrase',
  })

  expect(search).toHaveFocus()
  expect(
    screen.queryByRole('textbox', { name: 'Question' }),
  ).not.toBeInTheDocument()

  await user.type(search, '2:5{Enter}')
  await screen.findByRole('button', { name: 'Link this aayah' })
  await user.click(
    screen.getByRole('button', { name: 'Cancel location selection' }),
  )

  expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue(title)
  expect(screen.getByRole('mark')).toHaveTextContent('إِنَّ')
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Add location' })).toHaveFocus(),
  )

  await user.click(screen.getByRole('button', { name: 'Add location' }))
  await user.type(screen.getByRole('searchbox'), '2:5{Enter}')
  await user.click(
    await screen.findByRole('button', { name: 'Link this aayah' }),
  )

  const editor = within(screen.getByRole('form', { name: 'New question' }))

  expect(editor.getByRole('region', { name: '2:6' })).toHaveTextContent(
    'إِنَّ ٱلَّذِينَ',
  )
  expect(editor.getByRole('region', { name: '2:5' })).toHaveTextContent(
    'أُو۟لَـٰٓئِكَ',
  )
  expect(editor.getByRole('textbox', { name: 'Question' })).toHaveValue(title)
})

it('announces a pending passage check and allows the same reference to be retried', async () => {
  serveStudyEditions()
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([])),
    http.get(getQulAssetUrl('p320.json'), () => pending.promise, {
      once: true,
    }),
    ...buildPageHandlers('qul-1405h/p320'),
  )

  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.click(screen.getByRole('button', { name: 'Add location' }))
  const picker = within(screen.getByRole('form', { name: 'Add location' }))
  await user.type(picker.getByRole('searchbox'), '20:119{Enter}')

  expect(picker.getByRole('status')).toHaveTextContent('Finding passage')

  pending.resolve(new HttpResponse(null, { status: 503 }))

  expect(await picker.findByRole('alert')).toHaveTextContent('try again')
  expect(picker.queryByRole('status')).not.toBeInTheDocument()

  await user.click(picker.getByRole('button', { name: 'Find aayah' }))

  expect(
    await picker.findByRole('region', { name: '20:119' }),
  ).toHaveTextContent('وَأَنَّكَ')
  expect(picker.queryByRole('alert')).not.toBeInTheDocument()
})

it('identifies an invalid location and lets the learner browse more Arabic matches', async () => {
  serveStudyEditions()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?view=library',
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.click(screen.getByRole('button', { name: 'Add location' }))
  const query = screen.getByRole('searchbox', {
    name: 'Aayah or Arabic phrase',
  })
  await user.type(query, '20:')
  await user.click(screen.getByRole('button', { name: 'Find aayah' }))

  expect(query).toBeInvalid()
  expect(query).toHaveAccessibleDescription(/Enter one aayah/)
  expect(query).toHaveFocus()

  await user.clear(query)
  await user.type(query, 'الذين{Enter}')
  const more = await screen.findByRole(
    'button',
    { name: 'Show more passages' },
    { timeout: 5000 },
  )
  const choices = () => screen.getAllByRole('button', { name: /^Choose \d+:/ })

  expect(query).toBeValid()
  expect(choices()).toHaveLength(5)

  await user.click(more)

  expect(choices()).toHaveLength(10)
  expect(choices()[5]).toHaveFocus()
})

it('reopens the exact word chosen from several Arabic matches alongside the original word', async () => {
  serveStudyEditions()
  const original = buildQuestion({
    edition: 'qul-1405h',
    page: 320,
    surah: 20,
    aayah: 118,
    word: '20:118:1',
  })

  const state = { row: original }
  server.use(
    ...buildPageHandlers('qul-1405h/p320'),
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
  await user.click(screen.getByRole('button', { name: 'Add location' }))
  await user.type(
    screen.getByRole('searchbox', { name: 'Aayah or Arabic phrase' }),
    'فيها ولا{Enter}',
  )

  expect(
    await screen.findByRole(
      'button',
      { name: 'Choose 20:118' },
      { timeout: 5000 },
    ),
  ).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Link this aayah' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Choose 20:119' }))
  await user.click(await screen.findByRole('radio', { name: 'Word' }))

  expect(screen.getByRole('button', { name: 'Link this word' })).toBeDisabled()

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Word position' }),
    '1 · وَأَنَّكَ',
  )
  await user.click(screen.getByRole('button', { name: 'Link this word' }))
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  await screen.findByRole('button', { name: 'Edit question' })
  unmount()
  const reopened = renderQuranQuestionsRecallPage(path)

  await openQuestionTools(reopened.user)
  await reopened.user.click(
    await screen.findByRole('button', { name: 'Edit question' }),
  )
  const editor = within(screen.getByRole('form', { name: 'Edit question' }))
  const first = within(await editor.findByRole('region', { name: '20:118' }))
  const second = within(await editor.findByRole('region', { name: '20:119' }))

  expect(first.getByRole('mark')).toHaveTextContent('إِنَّ')
  expect(second.getByRole('mark')).toHaveTextContent('وَأَنَّكَ')
})

it('returns focus to Add location after removing the last extra location', async () => {
  serveStudyEditions()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderQuranQuestionsRecallPage(
    '/quran-questions-recall/?page=3',
  )
  await user.click(await screen.findByRole('button', { name: 'إِنَّ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  const add = screen.getByRole('button', { name: 'Add location' })
  await user.click(add)
  await user.click(screen.getByRole('button', { name: 'Choose on page' }))
  await user.click(await screen.findByRole('button', { name: 'ٱلَّذِينَ' }))

  await user.click(screen.getByRole('button', { name: /Remove location/ }))

  expect(
    screen.queryByRole('list', { name: 'Additional locations' }),
  ).not.toBeInTheDocument()
  expect(add).toHaveFocus()
})

it('returns to the original word after saving and reopens each added location in its saved edition', async () => {
  serveStudyEditions()
  const rows: StudyQuestion[] = []
  const title = 'A comparison in three locations'
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(getQulAssetUrl('p2.woff2'), buildFontResponse),
    http.get(getQulAssetUrl('p2.json'), () =>
      HttpResponse.json({
        page: 2,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [
              { glyph: '', ref: '2:5:1', text: 'أُو۟لَـٰٓئِكَ' },
              { glyph: '', ref: null, text: '٥' },
            ],
          },
        ],
      }),
    ),
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(questionSchema.parse(await request.json()))
      return new HttpResponse(null, { status: 201 })
    }),
  )

  const route = `${import.meta.env.BASE_URL}quran-questions-recall/`
  const { user, unmount } = renderQuranQuestionsRecallPage(`${route}?page=3`)
  const qul = await screen.findByRole('region', { name: 'Page 3' })
  await user.click(within(qul).getByRole('button', { name: 'إِنَّ' }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  const question = screen.getByRole('textbox', { name: 'Question' })
  await user.type(question, title)
  const add = screen.getByRole('button', { name: 'Add location' })

  expect(add.querySelector('svg')).toBeVisible()
  expect(add).toHaveTextContent('Add location')

  await user.click(add)
  await user.click(screen.getByRole('button', { name: 'Choose on page' }))
  await user.click(within(qul).getByRole('button', { name: 'ٱلَّذِينَ' }))
  const additions = screen.getByRole('list', {
    name: 'Additional locations',
  })
  expect(within(additions).getByText('2:6 · Page 3 · Word 2')).toBeVisible()
  expect(question).toHaveValue(title)

  await user.click(screen.getByRole('button', { name: 'Add location' }))
  await user.click(screen.getByRole('button', { name: 'Choose on page' }))
  const pageInput = screen.getByRole('spinbutton', { name: 'Page' })
  await user.clear(pageInput)
  await user.type(pageInput, '2')
  await user.click(screen.getByRole('button', { name: 'Go to page' }))
  const secondQul = await screen.findByRole('region', { name: 'Page 2' })
  await user.click(
    screen.getByRole('checkbox', { name: 'Link the whole aayah' }),
  )
  await user.click(within(secondQul).getByRole('button', { name: 'أُو۟لَـٰٓئِكَ' }))
  expect(within(additions).getByText('2:5 · Page 2')).toBeVisible()
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Add location' })).toHaveFocus()
  })

  await user.click(screen.getByText('Enter references or ranges'))
  const references = screen.getByRole('textbox', { name: 'Confirmed passages' })
  await user.type(references, '1:8')
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter valid aayahs or ranges',
  )
  expect(references).toBeInvalid()
  expect(references).toHaveAccessibleDescription(
    /separated by commas.*Enter valid aayahs or ranges/,
  )
  expect(references).toHaveFocus()
  expect(question).toHaveValue(title)
  expect(within(additions).getAllByRole('listitem')).toHaveLength(2)
  expect(rows).toHaveLength(0)

  await user.clear(references)
  await user.type(references, '1:6–7')
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'إِنَّ' })).toHaveFocus(),
  )

  await openStudyTool(user, 'Page notes')
  const notes = screen.getByRole('region', { name: 'Page notes' })
  expect(
    await within(notes).findAllByRole('link', { name: title }),
  ).toHaveLength(1)
  expect(rows).toEqual([
    expect.objectContaining({
      edition: 'qul-1405h',
      page: 3,
      word: '2:6:1',
      passages: [
        {
          surah: 2,
          start: 6,
          end: 6,
          location: { edition: 'qul-1405h', page: 3, occurrence: 2 },
        },
        {
          surah: 2,
          start: 5,
          end: 5,
          location: { edition: 'qul-1405h', page: 2 },
        },
        { surah: 1, start: 6, end: 7 },
      ],
    }),
  ])
  unmount()

  const detailRoute = `${route}?question=${rows[0]?.id}`
  const direct = renderQuranQuestionsRecallPage(detailRoute)
  await direct.user.click(
    await screen.findByRole('button', {
      name: 'Open passage 2:6 · Page 3 · Word 2',
    }),
  )
  const reopenedPage = await screen.findByRole('region', {
    name: 'Page 3',
  })
  expect(
    within(reopenedPage).getByRole('button', {
      name: 'ٱلَّذِينَ',
      pressed: true,
    }),
  ).toBeVisible()
  await openStudyTool(direct.user, 'Page notes')
  const pageNotes = screen.getByRole('region', { name: 'Page notes' })
  expect(within(pageNotes).getAllByRole('link', { name: title })).toHaveLength(
    1,
  )
  await direct.user.click(within(pageNotes).getByRole('link', { name: title }))
  expect(
    within(reopenedPage).getByRole('button', {
      name: 'إِنَّ',
      pressed: true,
    }),
  ).toBeVisible()
  direct.unmount()

  const additionalQul = renderQuranQuestionsRecallPage(detailRoute)
  await additionalQul.user.click(
    await screen.findByRole('button', {
      name: 'Open passage 2:5 · Page 2',
    }),
  )
  const reopenedAdditionalQul = await screen.findByRole('region', {
    name: 'Page 2',
  })
  expect(
    within(reopenedAdditionalQul).getByRole('button', {
      name: 'Aayah 2:5',
      pressed: true,
    }),
  ).toBeVisible()
  additionalQul.unmount()

  const primary = renderQuranQuestionsRecallPage(detailRoute)
  await primary.user.click(
    await screen.findByRole('button', { name: 'Open original page' }),
  )
  const reopenedQul = await screen.findByRole('region', {
    name: 'Page 3',
  })
  expect(
    within(reopenedQul).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toBeVisible()
})
