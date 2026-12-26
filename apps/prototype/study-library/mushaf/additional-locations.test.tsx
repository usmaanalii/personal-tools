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
import { serveStudyEditions } from '../test-utils/study-editions'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import {
  questions,
  renderStudyLibraryPage,
} from '../test-utils/study-library-testing'

it('returns focus to Add Mushaf location after removing the last extra location', async () => {
  serveStudyEditions()
  server.use(http.get(questions, () => HttpResponse.json([])))
  const { user } = renderStudyLibraryPage('/study-library/?page=3')
  await user.click(await screen.findByRole('button', { name: 'إِنَّ' }))
  const add = screen.getByRole('button', { name: 'Add Mushaf location' })
  await user.click(add)
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  await user.click(await screen.findByRole('button', { name: 'ٱلَّذِينَ' }))

  await user.click(screen.getByRole('button', { name: /Remove location/ }))

  expect(
    screen.queryByRole('list', { name: 'Additional Mushaf locations' }),
  ).not.toBeInTheDocument()
  expect(add).toHaveFocus()
})

it('reopens each added location in its saved edition', async () => {
  serveStudyEditions()
  const rows: StudyQuestion[] = []
  const title = 'A comparison in three Mushaf locations'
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

  const route = `${import.meta.env.BASE_URL}study-library/`
  const { user, unmount } = renderStudyLibraryPage(`${route}?page=3`)
  const qul = await screen.findByRole('region', { name: 'Mushaf page 3' })
  await user.click(within(qul).getByRole('button', { name: 'إِنَّ' }))
  const question = screen.getByRole('textbox', { name: 'Question' })
  await user.type(question, title)
  const add = screen.getByRole('button', { name: 'Add Mushaf location' })

  expect(add.querySelector('svg')).toBeVisible()
  expect(add).toHaveTextContent('Add Mushaf location')

  await user.click(add)
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'quran-com',
  )
  const foundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  await user.click(within(foundation).getByRole('button', { name: 'ٱلَّذِينَ' }))
  const additions = screen.getByRole('list', {
    name: 'Additional Mushaf locations',
  })
  expect(
    within(additions).getByText(
      '2:6 · Quran Foundation 1441H · Page 4 · Word 2',
    ),
  ).toBeVisible()
  expect(question).toHaveValue(title)

  await user.click(screen.getByRole('button', { name: 'Add Mushaf location' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Mushaf source' }),
    'qul-1405h',
  )
  const pageInput = screen.getByRole('spinbutton', { name: 'Mushaf page' })
  await user.clear(pageInput)
  await user.type(pageInput, '2')
  await user.click(screen.getByRole('button', { name: 'Go to page' }))
  const secondQul = await screen.findByRole('region', { name: 'Mushaf page 2' })
  await user.click(
    screen.getByRole('checkbox', { name: 'Link the whole aayah' }),
  )
  await user.click(within(secondQul).getByRole('button', { name: 'أُو۟لَـٰٓئِكَ' }))
  expect(within(additions).getByText('2:5 · QUL 1405H · Page 2')).toBeVisible()
  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: 'Add Mushaf location' }),
    ).toHaveFocus()
  })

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
          location: { edition: 'foundation-1441h', page: 4, occurrence: 2 },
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
  const direct = renderStudyLibraryPage(detailRoute)
  await direct.user.click(
    await screen.findByRole('button', {
      name: 'Open passage 2:6 · Quran Foundation 1441H · Page 4 · Word 2',
    }),
  )
  const reopenedFoundation = await screen.findByRole('region', {
    name: 'Mushaf page 4',
  })
  expect(
    within(reopenedFoundation).getByRole('button', {
      name: 'ٱلَّذِينَ',
      pressed: true,
    }),
  ).toBeVisible()
  const foundationNotes = screen.getByRole('region', { name: 'Page notes' })
  expect(
    within(foundationNotes).getAllByRole('link', { name: title }),
  ).toHaveLength(1)
  await direct.user.click(
    within(foundationNotes).getByRole('link', { name: title }),
  )
  expect(
    within(reopenedFoundation).getByRole('button', {
      name: 'ٱلَّذِينَ',
      pressed: true,
    }),
  ).toBeVisible()
  direct.unmount()

  const additionalQul = renderStudyLibraryPage(detailRoute)
  await additionalQul.user.click(
    await screen.findByRole('button', {
      name: 'Open passage 2:5 · QUL 1405H · Page 2',
    }),
  )
  const reopenedAdditionalQul = await screen.findByRole('region', {
    name: 'Mushaf page 2',
  })
  expect(
    within(reopenedAdditionalQul).getByRole('img', {
      name: 'Search result: 2:5',
    }),
  ).toBeVisible()
  additionalQul.unmount()

  const primary = renderStudyLibraryPage(detailRoute)
  await primary.user.click(
    await screen.findByRole('button', { name: 'Open original Mushaf page' }),
  )
  const reopenedQul = await screen.findByRole('region', {
    name: 'Mushaf page 3',
  })
  expect(
    within(reopenedQul).getByRole('button', { name: 'إِنَّ', pressed: true }),
  ).toBeVisible()
})
