import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it } from 'vitest'
import { chapters } from '@prototype/src/features/quran/quran-fixtures.test-data'
import {
  buildQulPageResponse,
  buildFontResponse,
  fontIntegrity,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'
import { mockUnavailableStudyPage } from './test-utils/saved-questions'
import { server } from '../src/test-server'
import {
  questions,
  openStudyTool,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

beforeEach(mockUnavailableStudyPage)

it('keeps focus in search when passage validation reports an invalid range', async () => {
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get(questions, () => HttpResponse.json([])),
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => pending.promise,
    ),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )

  const search = await screen.findByRole('searchbox', {
    name: 'Search questions',
  })

  await user.click(
    screen.getByRole('button', { name: 'New unlinked question' }),
  )

  await user.type(screen.getByRole('textbox', { name: 'Question' }), 'Why?')
  await user.click(screen.getByText('Enter references or ranges'))
  await user.type(
    screen.getByRole('textbox', { name: 'Confirmed passages' }),
    '1:7-8',
  )

  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await user.type(search, 'mercy')
  pending.resolve(HttpResponse.json({ items: chapters }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter valid aayahs or ranges',
  )
  expect(search).toHaveFocus()
})

it('saves confirmed references from two Surahs with the original wording', async () => {
  const saved: unknown[] = []
  const question = 'How do these two passages relate?'
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      saved.push(await request.json())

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
  await user.click(screen.getByText('Enter references or ranges'))
  await user.type(
    screen.getByRole('textbox', { name: 'Confirmed passages' }),
    '١:٦–٧, 2:5',
  )

  await user.click(screen.getByRole('button', { name: 'Save question' }))
  await user.click(await screen.findByRole('link', { name: question }))

  const detail = screen.getByRole('region', { name: question })
  expect(within(detail).getByText('1:6–7')).toBeVisible()
  expect(within(detail).getByText('2:5')).toBeVisible()
})

it('lists an overlapping range once when two of its aayahs are visible', async () => {
  const question = 'A question about the opening sequence'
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
              { glyph: '', ref: '1:2:1', text: 'ٱلۡحَمۡدُ' },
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
          edition: null,
          page: null,
          surah: null,
          aayah: null,
          word: null,
          passages: [{ surah: 1, start: 1, end: 3 }],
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
    await within(notes).findAllByRole('link', { name: question }),
  ).toHaveLength(1)
})

it('shows the same question once under either linked Surah', async () => {
  const question = 'A question crossing two Surahs'
  server.use(
    http.get(questions, () =>
      HttpResponse.json([
        {
          id: '4ba125c7-28c4-4154-86e0-9a5294006557',
          question,
          answer: null,
          edition: null,
          page: null,
          surah: null,
          aayah: null,
          word: null,
          passages: [
            { surah: 1, start: 1, end: 3 },
            { surah: 1, start: 7, end: 7 },
            { surah: 2, start: 1, end: 1 },
          ],
        },
      ]),
    ),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  const surah = await screen.findByRole('combobox', { name: 'Filter by Surah' })

  await user.selectOptions(surah, '1')

  expect(screen.getAllByRole('link', { name: question })).toHaveLength(1)

  await user.selectOptions(surah, '2')

  expect(screen.getAllByRole('link', { name: question })).toHaveLength(1)
})

it('focuses the opening word in the account edition for a passage without a saved location', async () => {
  const question = 'Was this aayah from Al-Baqarah?'
  server.use(
    http.get(getQulAssetUrl('p1.json', 'qul'), buildQulPageResponse),
    http.get(getQulAssetUrl('p1.woff2', 'qul'), buildFontResponse),
    http.get(questions, () =>
      HttpResponse.json([
        {
          id: '4ba125c7-28c4-4154-86e0-9a5294006557',
          question,
          answer: null,
          edition: null,
          page: null,
          surah: null,
          aayah: null,
          word: null,
          passages: [{ surah: 1, start: 1, end: 1 }],
        },
      ]),
    ),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
    'qul-1421h',
  )
  await user.click(await screen.findByRole('link', { name: question }))

  await user.click(screen.getByRole('button', { name: 'Open passage 1:1' }))

  const page = await screen.findByRole('region', { name: 'Page 1' })
  expect(within(page).getByRole('button', { name: /بِسۡمِ/ })).toHaveFocus()
})

it('groups questions by the exact word occurrence and lists repeated words separately', async () => {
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
              { glyph: '', ref: '1:1:2', text: 'بِسۡمِ' },
            ],
          },
        ],
      }),
    ),
    http.get(questions, () =>
      HttpResponse.json(
        [
          ['Why here?', '1:1:1'],
          ['How is it pronounced here?', '1:1:1'],
          ['Why is it repeated?', '1:1:2'],
        ].map(([question, word], index) => ({
          id: `4ba125c7-28c4-4154-86e0-9a529400655${index}`,
          question,
          answer: null,
          edition: 'qul-1405h',
          page: 1,
          surah: 1,
          aayah: 1,
          word,
          passages: [],
        })),
      ),
    ),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  await openStudyTool(user, 'Page notes')
  const first = await screen.findByRole('region', { name: '1:1 · Word 1' })
  const second = screen.getByRole('region', { name: '1:1 · Word 2' })
  expect(
    within(first)
      .getAllByRole('link')
      .map((link) => link.textContent),
  ).toEqual(['Why here?', 'How is it pronounced here?'])
  expect(
    within(second).getByRole('link', { name: 'Why is it repeated?' }),
  ).toBeVisible()
})

it('opens the collapsed range field on error and saves the corrected range with the draft', async () => {
  const saved: unknown[] = []
  const question = 'A remembered question about Maryam'
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(questions, () => HttpResponse.json(saved)),
    http.post(questions, async ({ request }) => {
      saved.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )
  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?view=library`,
  )
  await user.click(
    await screen.findByRole('button', { name: 'New unlinked question' }),
  )
  const draft = screen.getByRole('textbox', { name: 'Question' })
  expect(screen.getByLabelText('Confirmed passages')).not.toBeVisible()

  await user.click(screen.getByText('Enter references or ranges'))
  const passages = screen.getByRole('textbox', { name: 'Confirmed passages' })
  await user.type(draft, question)
  await user.type(passages, '1:7-8')
  await user.click(screen.getByText('Enter references or ranges'))

  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter valid aayahs or ranges',
  )
  expect(draft).toHaveValue(question)
  expect(passages).toBeVisible()
  expect(passages).toHaveValue('1:7-8')
  expect(passages).toHaveFocus()
  expect(saved).toHaveLength(0)

  await user.clear(passages)
  await user.type(passages, '1:6-7')
  await user.click(screen.getByRole('button', { name: 'Save question' }))

  expect(await screen.findByRole('link', { name: question })).toBeVisible()
  expect(screen.getByText('1:6–7')).toBeVisible()
})

it('shows the next page note even if a previous question disappears between reads', async () => {
  const question = 'A saved note beyond the first batch'
  const created = '2026-12-05T08:10:23.000015+00:00'
  const batch = Array.from({ length: 100 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    created_at: created,
    question: `Unlinked note ${index + 1}`,
    answer: null,
    edition: null,
    page: null,
    surah: null,
    aayah: null,
    word: null,
  }))
  const linked = {
    id: '00000000-0000-4000-8000-000000000100',
    created_at: created,
    question,
    answer: null,
    edition: null,
    page: null,
    surah: 1,
    aayah: 1,
    word: null,
  }
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get(questions, ({ request }) => {
      const query = new URL(request.url).searchParams
      const last = batch.at(-1)

      if (query.get('offset') === String(batch.length))
        return HttpResponse.json([])
      if (!query.has('or')) return HttpResponse.json(batch)

      const continuation = `(created_at.lt.${created},and(created_at.eq.${created},id.gt.${last?.id}))`

      return HttpResponse.json(query.get('or') === continuation ? [linked] : [])
    }),
  )

  const { user } = renderQuranQuestionsRecallPage(
    `${import.meta.env.BASE_URL}quran-questions-recall/?page=1`,
  )

  await openStudyTool(user, 'Page notes')
  const notes = await screen.findByRole('region', { name: 'Page notes' })
  expect(
    await within(notes).findByRole('link', { name: question }),
  ).toBeVisible()
})
