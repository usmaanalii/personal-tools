import userEvent from '@testing-library/user-event'
import {
  reviewRpc,
  startGuidedReviewOnPageThree,
} from '../test-utils/review-rpc'
import { z } from 'zod'
import {
  VocabularyStatusRequestSchema,
  type VocabularyStatusResponse,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import { server } from '@prototype/src/test-server'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, test } from 'vitest'
import {
  buildSwitchableReaderAuth,
  learnedWordsUrl,
  mockVocabularyPage,
  readerAuth,
} from '../test-utils/vocabulary-learning'
import {
  mockNativeDialog,
  resetVocabularyReader,
} from '../test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

const occurrence = '1:1:1'
const miss = { word: occurrence }
const path = '/quran-vocabulary-tracker/?page=1'

function mockReadingStatus(
  practice: VocabularyStatusResponse['items'][number]['practice'],
  target = occurrence,
) {
  server.use(
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      const { includePractice, occurrences } =
        VocabularyStatusRequestSchema.parse(await request.json())

      return HttpResponse.json({
        items: occurrences.map((ref) => ({
          occurrence: ref,
          status: 'known',
          practice: includePractice && ref === target ? practice : undefined,
        })),
      })
    }),
  )
}

function mockGuidedRound(rating: 'remembered' | 'missed') {
  mockNativeDialog()
  const round = { words: [occurrence], mode: 'guided', first: null }
  server.use(
    http.post(`${reviewRpc}start_review`, async ({ request }) => {
      const { round_id } = z
        .object({
          round_id: z.uuid(),
          selection: z.tuple([z.literal(occurrence)]),
          practice_mode: z.literal('guided'),
        })
        .parse(await request.json())

      return HttpResponse.json({ ...round, id: round_id, attempts: [] })
    }),
    http.post(`${reviewRpc}rate_review`, async ({ request }) => {
      const answer = z
        .object({
          round_id: z.uuid(),
          word: z.literal(occurrence),
          hinted: z.boolean(),
          rating: z.literal(rating),
        })
        .parse(await request.json())

      mockReadingStatus(rating === 'missed' ? miss : undefined)

      return HttpResponse.json({
        ...round,
        id: answer.round_id,
        attempts: [answer],
      })
    }),
  )
}

test('describes the missed word as both Known and Needs practice under its Arabic name', async () => {
  mockVocabularyPage({ meanings: { [occurrence]: 'In the name' } })
  mockReadingStatus(miss)

  renderAtPath(path, readerAuth)

  const word = await screen.findByRole(
    'button',
    { name: 'بِسۡمِ', description: 'Known Needs practice' },
    { timeout: 4000 },
  )

  expect(word).toHaveAttribute('data-needs-practice', 'true')
})

test('shows Needs practice without a date or numbered reference and keeps Known after successful practice', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: 'In the name' } })
  mockReadingStatus(miss)
  mockGuidedRound('remembered')

  renderAtPath(path, readerAuth)
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))

  const panel = within(
    await screen.findByRole('dialog', { name: 'Word meaning' }),
  )

  expect(await panel.findByText('Needs practice')).toBeVisible()
  expect(panel.queryByText(/Due/i)).toBeNull()
  expect(panel.queryByText(/Surah 1|Word 1/)).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Practise now' }))
  await user.click(
    await screen.findByRole('button', { name: 'Reveal meaning' }),
  )
  await user.click(screen.getByRole('button', { name: 'I remembered' }))
  const back = await screen.findByRole('button', { name: 'Back to word' })
  fireEvent.focus(window)

  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'بِسۡمِ' }),
    ).toHaveAccessibleDescription('Known'),
  )
  expect(back).toBeVisible()

  await user.click(back)

  expect(
    await screen.findByRole('button', { name: 'Add to review' }),
  ).toHaveFocus()
  expect(
    screen.getByRole('button', { name: 'بِسۡمِ' }),
  ).toHaveAccessibleDescription('Known')
  expect(panel.queryByText('Needs practice')).toBeNull()
})

test('clears the first reader’s aayah practice mark while a second account is loading', async ({
  onTestFinished,
}) => {
  const { auth, switchAccount } = buildSwitchableReaderAuth()
  const pending = Promise.withResolvers<void>()
  onTestFinished(() => pending.resolve())
  mockVocabularyPage({ meanings: { [occurrence]: 'In the name' } })
  server.use(
    http.post(`${learnedWordsUrl}/status`, async ({ request }) => {
      if (request.headers.get('authorization') === 'Bearer first-session')
        return HttpResponse.json({
          items: [{ occurrence, status: 'unknown', practice: miss }],
        })

      await pending.promise

      return HttpResponse.json({ items: [{ occurrence, status: 'known' }] })
    }),
  )

  renderAtPath(`${path}&layout=aayah`, auth)
  const first = await screen.findByRole('button', {
    name: 'بِسۡمِ',
    description: 'Needs practice',
  })

  expect(first).toHaveAttribute('data-needs-practice', 'true')

  act(switchAccount)

  expect(screen.queryByText('Needs practice')).toBeNull()
  pending.resolve()
  const second = await screen.findByRole('button', {
    name: 'بِسۡمِ',
    description: 'Known',
  })
  expect(second).not.toHaveAttribute('data-needs-practice')
})

test('Escape in practice leaves the word panel open with the original miss', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: 'In the name' } })
  mockReadingStatus(miss)
  mockGuidedRound('remembered')

  renderAtPath(path, readerAuth)
  await user.click(await screen.findByRole('button', { name: 'بِسۡمِ' }))
  await user.click(await screen.findByRole('button', { name: 'Practise now' }))
  const dialog = await screen.findByRole('dialog', { name: 'Review' })

  const allowCancel = fireEvent.keyDown(dialog, { key: 'Escape' })
  fireEvent(dialog, new Event('cancel'))

  expect(allowCancel).toBe(true)
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Review' })).toBeNull(),
  )
  expect(screen.getByRole('dialog', { name: 'Word meaning' })).toBeVisible()
  expect(
    screen.getByRole('dialog', { name: 'Word meaning' }),
  ).toHaveTextContent('Needs practice')
})

test('marks a new miss on returning from a page round without reloading the reader', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: 'In the name' } })
  mockReadingStatus(undefined)
  mockGuidedRound('missed')

  renderAtPath(path, readerAuth)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Review' }))
  await user.click(await screen.findByRole('checkbox', { name: /1:1:1/ }))
  await user.click(screen.getByRole('button', { name: 'Start review' }))
  await user.click(
    await screen.findByRole('button', { name: 'Reveal meaning' }),
  )
  await user.click(screen.getByRole('button', { name: 'Review again' }))
  await user.click(
    await screen.findByRole('button', { name: 'Back to reading' }),
  )

  expect(
    await screen.findByRole('button', {
      name: 'بِسۡمِ',
      description: 'Known Needs practice',
    }),
  ).toBeVisible()
})

test('retries the same failed choice and keeps Needs practice after recognising the word from its details', async () => {
  const target = '2:7:4'
  const round = { words: [target], mode: 'guided', first: null }
  const answers: unknown[] = []
  mockReadingStatus(undefined, target)
  server.use(
    http.post(`${reviewRpc}rate_review`, async ({ request }) => {
      const answer = z
        .object({
          round_id: z.uuid(),
          word: z.literal(target),
          rating: z.enum(['missed', 'recognised']),
          hinted: z.boolean(),
        })
        .parse(await request.json())
      answers.push(answer)

      if (answers.length === 1) return new HttpResponse(null, { status: 503 })

      if (answer.rating === 'missed')
        mockReadingStatus({ word: target }, target)

      const saved =
        answer.rating === 'recognised'
          ? { ...answer, rating: 'skipped', recognised: true }
          : answer

      return HttpResponse.json({
        ...round,
        id: answer.round_id,
        attempts: [saved],
      })
    }),
  )

  const { user, press } = await startGuidedReviewOnPageThree()

  await press('Show the aayah')
  await press('Show choices')
  await press('their vision')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not confirm',
  )
  expect(screen.getByRole('button', { name: 'See results' })).toBeDisabled()
  expect(screen.getByText('their hearts')).toBeVisible()

  await press('Retry save')
  await user.click(
    await screen.findByRole('button', { name: 'See results', busy: false }),
  )
  await press('Back to reading')

  const missed = await screen.findByRole('button', {
    name: 'قُلُوبِهِمۡ',
    description: 'Known Needs practice',
  })
  expect(answers).toEqual([
    {
      round_id: expect.any(String),
      word: target,
      rating: 'missed',
      hinted: true,
    },
    answers[0],
  ])

  await user.click(missed)
  await press('Practise now')
  await press('Show choices')
  await press('their hearts')
  await user.click(
    await screen.findByRole('button', { name: 'See results', busy: false }),
  )

  expect(await screen.findByText('1 recognised')).toBeVisible()

  await press('Back to word')

  const panel = within(screen.getByRole('dialog', { name: 'Word meaning' }))
  expect(await panel.findByText('Needs practice')).toBeVisible()
  expect(missed).toHaveAccessibleDescription('Known Needs practice')
})

test('keeps Known visible and retries an unavailable practice lookup from word details', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: 'In the name' } })
  mockReadingStatus('unavailable')

  renderAtPath(path, readerAuth)
  await user.click(
    await screen.findByRole('button', { name: 'بِسۡمِ', description: 'Known' }),
  )
  const retry = await screen.findByRole('button', {
    name: 'Retry practice status',
  })

  expect(
    screen.getByRole('button', { name: 'Remove from known words' }),
  ).toBeEnabled()

  mockReadingStatus(miss)
  await user.click(retry)

  expect(
    await screen.findByRole('button', { name: 'Practise now' }),
  ).toBeVisible()
  expect(retry).not.toBeInTheDocument()
})

test('leaves an equivalent word unmarked and links to the missed passage only inside details', async () => {
  const user = userEvent.setup()
  mockVocabularyPage({ meanings: { [occurrence]: 'In the name' } })
  mockReadingStatus({ word: '27:30:5' })

  renderAtPath(path, readerAuth)
  const equivalent = await screen.findByRole('button', {
    name: 'بِسۡمِ',
    description: 'Known',
  })

  expect(equivalent).not.toHaveAttribute('data-needs-practice')
  expect(screen.queryByRole('link', { name: 'Go to missed word' })).toBeNull()

  await user.click(equivalent)

  const panel = within(
    await screen.findByRole('dialog', { name: 'Word meaning' }),
  )
  const related = await panel.findByRole('link', {
    name: 'Go to missed word',
  })

  expect(panel.queryByText(/Surah \d|Word \d/)).toBeNull()
  expect(related).toHaveAttribute(
    'href',
    '/quran-vocabulary-tracker/?page=379&view=word&word=27%3A30%3A5',
  )
  expect(screen.getByRole('button', { name: 'Add to review' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Practise now' })).toBeNull()
})
