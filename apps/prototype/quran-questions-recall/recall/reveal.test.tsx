import { screen, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import {
  buildQulPageResponse,
  buildFontResponse,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import { buildQuestion, openRecall } from '../test-utils/study-recall-testing'
import { questions } from '../test-utils/quran-questions-recall-testing'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'

beforeEach(() => {
  mockPageFontAndGetRegistry()
})

it('shows the answer, memory cue, caption and image description only after keyboard reveal', async () => {
  const caption = 'The answer is in the caption'
  const description = 'The answer is in the illustration'
  const title = 'The answer is in the title'
  const cue = 'The answer is in the memory cue'
  const item = buildQuestion({
    display_title: title,
    answer_support: { quotation: '', memory_cue: cue, sources: [] },
    capture_details: {
      summary: '',
      qaf_works: [],
      blocks: [
        {
          kind: 'table',
          label: caption,
          columns: ['Example'],
          rows: [['One']],
        },
        {
          kind: 'image',
          label: 'Illustration',
          description,
          attachment: 'data:image/png;base64,AA==',
        },
      ],
    },
  })
  server.use(http.get(questions, () => HttpResponse.json([item])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))

  expect(screen.getByText('Recall the saved explanation.')).toBeVisible()
  expect(screen.queryByText(title)).not.toBeInTheDocument()
  expect(screen.queryByText(cue)).not.toBeInTheDocument()
  expect(screen.queryByText(item.answer ?? '')).not.toBeInTheDocument()
  expect(screen.queryByRole('table', { name: caption })).not.toBeInTheDocument()
  expect(screen.queryByAltText(description)).not.toBeInTheDocument()

  await user.tab()
  expect(screen.getByRole('button', { name: 'Reveal answer' })).toHaveFocus()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('heading', { name: 'Answer' })).toHaveFocus()
  expect(screen.getByText(item.answer ?? '')).toBeVisible()
  expect(screen.getByText(cue)).toBeVisible()
  expect(screen.getByRole('table', { name: caption })).toBeVisible()
  expect(screen.getByRole('img', { name: description })).toBeVisible()
})

it.each(['qul-1421h', 'qul-1405h'] as const)(
  'keeps the original %s passage visible while recalling and revealing an explanation',
  async (edition) => {
    const directory = edition === 'qul-1405h' ? 'qul-1405h' : 'qul'
    const base = `${import.meta.env.BASE_URL}${directory}/`
    const item = buildQuestion({
      edition,
      page: 1,
      surah: 1,
      aayah: 1,
      word: '1:1:1',
    })

    server.use(
      http.get(questions, () => HttpResponse.json([item])),
      http.get(`${base}p1.json`, buildQulPageResponse),
      http.get(`${base}p1.woff2`, buildFontResponse),
    )

    const { user } = openRecall()

    await user.click(
      await screen.findByRole('button', { name: 'Start recall' }),
    )

    const passage = await screen.findByRole('region', { name: 'Page 1' })
    expect(screen.getByText(/Page 1/)).toBeVisible()
    expect(within(passage).getByText('بِسۡمِ')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

    expect(passage).toBeVisible()
    expect(screen.getByText(item.answer ?? '')).toBeVisible()
  },
)

it('keeps the word hidden after refresh until the reader presses Enter', async () => {
  const word = 'بِسۡمِ'
  const item = buildQuestion({
    display_title: word,
    edition: 'qul-1405h',
    page: 1,
    surah: 1,
    aayah: 1,
    word: '1:1:1',
  })

  server.use(
    http.get(questions, () => HttpResponse.json([item])),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
  )
  const original = openRecall()

  await original.user.click(
    await screen.findByRole('radio', { name: 'Missing word' }),
  )
  await original.user.click(
    screen.getByRole('button', { name: 'Start recall' }),
  )
  original.unmount()
  const refreshed = openRecall()
  const passage = await screen.findByRole('region', { name: 'Page 1' })

  expect(screen.queryByText(word)).not.toBeInTheDocument()
  expect(within(passage).getByText('Missing word')).toBeInTheDocument()

  await refreshed.user.tab()
  expect(
    within(passage).getByRole('button', { name: 'Aayah 1:1' }),
  ).toHaveFocus()
  await refreshed.user.tab()
  expect(screen.getByRole('button', { name: 'Reveal answer' })).toHaveFocus()
  await refreshed.user.keyboard('{Enter}')

  expect(within(passage).getByText(word)).toBeInTheDocument()
  expect(within(passage).queryByText('Missing word')).not.toBeInTheDocument()
})

it('starts missing-word practice for a linked import from the single start button', async () => {
  const word = 'بِسۡمِ'
  const imported = buildQuestion({
    passages: [
      {
        surah: 1,
        start: 1,
        end: 1,
        location: { edition: 'qul-1405h', page: 1, occurrence: 1 },
      },
    ],
  })

  server.use(
    http.get(questions, () => HttpResponse.json([imported])),
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
  )
  const { user } = openRecall()

  expect(
    await screen.findByRole('radio', { name: 'Explanation' }),
  ).toBeChecked()
  expect(screen.getAllByRole('button', { name: /^Start/ })).toHaveLength(1)

  await user.click(screen.getByRole('radio', { name: 'Missing word' }))
  await user.click(screen.getByRole('button', { name: 'Start recall' }))

  const passage = await screen.findByRole('region', { name: 'Page 1' })
  expect(within(passage).getByText('Missing word')).toBeInTheDocument()
  expect(within(passage).queryByText(word)).not.toBeInTheDocument()
})
