import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import {
  buildQulPageResponse,
  getQulAssetUrl,
  fontIntegrity,
  mockPageFontAndGetRegistry,
} from '../src/features/mushaf/mushaf.test-data'
import { server } from '../src/test-server'
import { buildQuestion } from './test-utils/study-recall-testing'
import { studyPath } from '../src/features/study/study-question-client'

import {
  accountId,
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

it('hides Page notes while reading an unanswered question and restores the focused link on close', async () => {
  const saved: unknown[] = []
  const question = 'What does this opening refer to?'
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row = await request.json()
      saved.push(row)

      return HttpResponse.json(null, { status: 201 })
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  const page = await screen.findByRole('region', { name: 'Page 1' })
  const word = within(page).getByRole('button', { name: /بِسۡمِ/ })
  await user.click(word)
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await openStudyTool(user, 'Page notes')
  const note = await screen.findByRole('link', { name: question })
  await user.click(note)

  expect(note).not.toBeVisible()
  expect(screen.getByRole('heading', { name: question })).toBeVisible()
  expect(screen.getByText('Unanswered')).toBeVisible()
  expect(word).toHaveAttribute('aria-pressed', 'true')

  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(note).toHaveFocus()
  expect(note).toBeVisible()
  expect(word).toHaveAttribute('aria-pressed', 'true')
})

it('keeps the link to the reading in Planner after marking a word on a different printed page as favourite', async () => {
  const question = buildQuestion({
    page: 1,
    edition: 'qul-1405h',
    surah: 1,
    aayah: 1,
    word: '1:1:1',
  })
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, ({ request }) => {
      const params = new URL(request.url).searchParams
      const linked =
        params.get('user_id') === `eq.${accountId}` &&
        params.get('select')?.includes('reading:prototype_hifz__drafts(page)')

      return HttpResponse.json([
        linked ? { ...question, reading: [{ page: 2 }] } : question,
      ])
    }),
    http.patch(questions, async ({ request }) => {
      const update = await request.json()

      if (!update || typeof update !== 'object' || !('favourite' in update))
        return HttpResponse.error()

      return HttpResponse.json([
        { ...question, favourite: update['favourite'] },
      ])
    }),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${studyPath}?question=${question.id}`,
  )
  await user.click(await screen.findByRole('button', { name: 'Favourite' }))

  expect(
    await screen.findByRole('button', { name: 'Favourite', pressed: true }),
  ).toBeVisible()

  expect(
    await screen.findByRole('link', { name: 'Back to page 2 in Planner' }),
  ).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}hifz-revision-planner/?question=${question.id}`,
  )
})

it('opens the saved question without a Planner link before the draft relationship is deployed', async () => {
  const question = buildQuestion()
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, ({ request }) => {
      if (new URL(request.url).searchParams.has('select'))
        return HttpResponse.json({ code: 'PGRST200' }, { status: 400 })

      return HttpResponse.json([question])
    }),
  )

  renderQuranQuestionsRecallPage(`${studyPath}?question=${question.id}`)

  expect(
    await screen.findByRole('heading', { name: question.question }),
  ).toBeVisible()
  expect(screen.queryByRole('link', { name: /in Planner/ })).toBeNull()
})

it('opens a saved answer directly and focuses its selected word on the original page', async () => {
  const id = '4ba125c7-28c4-4154-86e0-9a5294006557'
  const question = 'What comes first?'
  const answer = 'This is the example answer.'
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () =>
      HttpResponse.json([
        {
          id,
          question,
          answer,
          edition: 'qul-1405h',
          page: 1,
          surah: 1,
          aayah: 1,
          word: '1:1:1',
        },
      ]),
    ),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?question=${id}`,
  )

  expect(await screen.findByRole('heading', { name: question })).toBeVisible()
  expect(screen.getByText(answer)).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Open original page' }))

  const page = await screen.findByRole('region', { name: 'Page 1' })
  const word = within(page).getByRole('button', { name: /بِسۡمِ/ })
  expect(word).toHaveAttribute('aria-pressed', 'true')
  expect(word).toHaveFocus()
})

it('shows the selected filename and reopens the described image on an unlinked question', async () => {
  const saved: unknown[] = []
  const question = 'A draft for later'
  const answer = 'A short answer.'
  const description = 'A sketch of the example'
  const image = new File(['synthetic'], 'example.png', { type: 'image/png' })
  server.use(
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      const row: unknown = await request.json()
      if (
        request.headers.get('authorization') !== 'Bearer account-token' ||
        !row ||
        typeof row !== 'object' ||
        !('user_id' in row) ||
        row.user_id !== accountId
      )
        return new HttpResponse(null, { status: 403 })

      saved.push(row)

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.type(screen.getByRole('textbox', { name: /Answer/ }), answer)
  await user.click(screen.getByText('Private image'))
  const add = screen.getByRole('button', { name: 'Add image' })

  expect(add).toHaveAccessibleDescription('PNG, JPEG or WebP, up to 256 KiB.')

  await user.upload(screen.getByLabelText('Private image (optional)'), image)

  expect(screen.getByText(image.name)).toBeVisible()
  await user.type(
    screen.getByRole('textbox', { name: 'Image description' }),
    description,
  )
  await user.click(screen.getByText('Private image · 1'))

  expect(screen.getByText(image.name)).not.toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await user.click(await screen.findByRole('link', { name: question }))

  expect(screen.getByRole('heading', { name: question })).toBeVisible()
  expect(screen.getByText(answer)).toBeVisible()
  expect(screen.getByRole('img', { name: description })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Open original page' }),
  ).not.toBeInTheDocument()
})

it('clears saved questions and offers sign-in when a save finds an expired session', async () => {
  const existing = 'A private question'
  mockPageFontAndGetRegistry()
  server.use(
    http.get(
      getQulAssetUrl('p320.json'),
      () => new HttpResponse(null, { status: 404 }),
    ),
    http.get(questions, () =>
      HttpResponse.json([
        {
          id: '4ba125c7-28c4-4154-86e0-9a5294006557',
          question: existing,
          answer: null,
          edition: null,
          page: null,
          surah: null,
          aayah: null,
          word: null,
        },
      ]),
    ),
    http.post(questions, () => new HttpResponse(null, { status: 401 })),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  await screen.findByRole('link', { name: existing })
  await user.click(
    screen.getByRole('button', { name: 'New unlinked question' }),
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Question' }),
    'A different question',
  )
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  const signIn = await screen.findByRole('link', { name: 'Sign in again' })
  const signInUrl = new URL(
    signIn.getAttribute('href') ?? '',
    window.location.origin,
  )
  expect(signInUrl.searchParams.get('returnTo')).toBe(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  expect(screen.queryByRole('link', { name: existing })).not.toBeInTheDocument()
  expect(
    screen.queryByRole('textbox', { name: 'Question' }),
  ).not.toBeInTheDocument()
})

it('shows one saved question after retrying a save whose response was lost', async () => {
  const saved = new Map<unknown, unknown>()
  const question = 'Was the first save received?'
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () => HttpResponse.json([...saved.values()])),
    http.post(questions, async ({ request }) => {
      const row = await request.json()
      if (!row || typeof row !== 'object' || !('id' in row))
        return new HttpResponse(null, { status: 400 })

      if (saved.size === 0) {
        saved.set(row['id'], row)

        return HttpResponse.error()
      }

      if (request.headers.get('prefer') !== 'resolution=ignore-duplicates')
        return new HttpResponse(null, { status: 409 })

      saved.set(row['id'], row)

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  const page = await screen.findByRole('region', { name: 'Page 1' })
  await user.click(within(page).getByRole('button', { name: /بِسۡمِ/ }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.click(screen.getByRole('button', { name: 'Save question' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not save your question',
  )

  await user.click(screen.getByRole('button', { name: 'Retry save' }))

  await openStudyTool(user, 'Page notes')
  expect(await screen.findByRole('link', { name: question })).toBeVisible()
  expect(screen.getAllByRole('link', { name: question })).toHaveLength(1)
})

it('saves an aayah question without a word occurrence', async () => {
  const saved: unknown[] = []
  const question = 'What is the meaning of the complete aayah?'
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      saved.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  const page = await screen.findByRole('region', { name: 'Page 1' })
  await user.click(within(page).getByRole('button', { name: /بِسۡمِ/ }))
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.click(screen.getByRole('radio', { name: 'Aayah' }))
  await user.type(screen.getByRole('textbox', { name: 'Question' }), question)
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  await openStudyTool(user, 'Page notes')
  expect(await screen.findByRole('link', { name: question })).toBeVisible()
  expect(saved).toEqual([
    expect.objectContaining({
      question,
      edition: 'qul-1405h',
      page: 1,
      surah: 1,
      aayah: 1,
      word: null,
    }),
  ])
})

it('restores the previous word selection after closing a note about a different word', async () => {
  const question = 'A note about the first word'
  const previousWord = 'ٱللَّهِ'
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), () =>
      HttpResponse.json({
        page: 1,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: true,
            tokens: [
              { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
              { glyph: '', ref: '1:1:2', text: previousWord },
            ],
          },
        ],
      }),
    ),
    http.get(questions, () =>
      HttpResponse.json([
        {
          id: '4ba125c7-28c4-4154-86e0-9a5294006557',
          question,
          answer: null,
          edition: 'qul-1405h',
          page: 1,
          surah: 1,
          aayah: 1,
          word: '1:1:1',
        },
      ]),
    ),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  const page = await screen.findByRole('region', { name: 'Page 1' })
  const word = within(page).getByRole('button', { name: previousWord })
  await user.click(word)
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await openStudyTool(user, 'Page notes')
  const link = await screen.findByRole('link', { name: question })
  await user.click(link)
  await user.click(screen.getByRole('button', { name: 'Close question' }))

  expect(link).toHaveFocus()
  expect(word).toHaveAttribute('aria-pressed', 'true')
})

it('shows only confirmed aayahs on the visible page in Page notes', async () => {
  const question = 'An imported question linked to the opening aayah'
  const otherQuestion = 'A question linked to the next aayah'
  mockPageFontAndGetRegistry()
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, () =>
      HttpResponse.json([
        {
          id: '4ba125c7-28c4-4154-86e0-9a5294006557',
          question,
          answer: null,
          edition: null,
          page: null,
          surah: 1,
          aayah: 1,
          word: null,
        },
        {
          id: '0451d908-0808-46fc-b65b-8fc57a18e976',
          question: otherQuestion,
          answer: null,
          edition: 'qul-1405h',
          page: 1,
          surah: 1,
          aayah: 2,
          word: null,
        },
      ]),
    ),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  await openStudyTool(user, 'Page notes')
  const notes = await screen.findByRole('region', { name: 'Page notes' })
  expect(
    await within(notes).findByRole('link', { name: question }),
  ).toBeVisible()
  expect(within(notes).queryByRole('link', { name: otherQuestion })).toBeNull()
})
