import { buildQuestion, openRecall } from './test-utils/study-recall-testing'
import { buildExplanationExample } from './test-utils/saved-comparison'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import { chapters } from '../src/features/quran/quran-fixtures.test-data'
import { servePage } from './test-utils/comparison-reader'
import explanation from './test-utils/explanation.json'
import {
  questions,
  renderQuranQuestionsRecallPage,
} from './test-utils/quran-questions-recall-testing'

const library = '/quran-questions-recall/?view=library'

async function previewExplanation(entry: typeof explanation) {
  const page = renderQuranQuestionsRecallPage(library)
  const { user } = page

  await user.click(
    await screen.findByRole('button', { name: 'Paste a ChatGPT answer' }),
  )
  await user.click(screen.getByRole('textbox', { name: 'Capture JSON' }))
  await user.paste(JSON.stringify(entry))
  await user.click(screen.getByRole('button', { name: 'Preview answer' }))

  return page
}

it('reopens the verified phrase, commentary and cited detail at word six', async () => {
  const rows: unknown[] = []
  servePage()
  server.use(
    http.get(
      'https://study.example.test/functions/v1/quran-reader/v3/chapters',
      () => HttpResponse.json({ items: chapters }),
    ),
    http.get(questions, () => HttpResponse.json(rows)),
    http.post(questions, async ({ request }) => {
      rows.push(await request.json())

      return new HttpResponse(null, { status: 201 })
    }),
  )

  const page = await previewExplanation(explanation)
  await page.user.click(
    await screen.findByRole('button', { name: 'Save imported answer' }),
  )
  await screen.findByRole('link', { name: explanation.question })
  page.unmount()
  const { user } = renderQuranQuestionsRecallPage(library)

  await user.click(
    await screen.findByRole('link', { name: explanation.question }),
  )

  expect(
    await screen.findByRole('button', {
      name: 'Open passage 2:58 · Page 9 · Word 6',
    }),
  ).toBeVisible()
  expect(screen.getByText('فَكُلُواْ', { selector: '[lang=ar]' })).toBeVisible()
  expect(screen.getByText('Commentary')).toBeVisible()

  await user.click(screen.getByText('Connector'))
  await user.click(screen.getByText('Sources and works'))

  expect(screen.getByText('Notice the initial letter.')).toBeVisible()
  expect(screen.getByText('Source 1')).toBeVisible()
  expect(screen.getByText('Example commentary · Note 6')).toBeVisible()
})

it('asks for a cited detail when commentary lists an unused source', async () => {
  server.use(http.get(questions, () => HttpResponse.json([])))

  await previewExplanation({ ...explanation, details: [] })

  expect(
    await screen.findByText('details · Cite a source in a commentary detail.'),
  ).toBeVisible()
})

it('shows only the explanation prompt in a library session until reveal', async () => {
  const question = buildQuestion(buildExplanationExample())
  server.use(http.get(questions, () => HttpResponse.json([question])))
  const { user } = openRecall()

  await user.click(await screen.findByRole('button', { name: 'Start recall' }))

  expect(screen.getByText(explanation.recall.prompt)).toBeVisible()
  expect(screen.queryByText(explanation.recall.reveal)).not.toBeInTheDocument()
  expect(screen.queryByText(/Page 9/)).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Reveal answer' }))

  expect(screen.getByText(explanation.recall.reveal)).toBeVisible()
})
