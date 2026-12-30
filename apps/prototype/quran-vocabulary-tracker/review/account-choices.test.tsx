import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, test } from 'vitest'
import { server } from '@prototype/src/test-server'
import { libraryPath } from '../library/test-utils/render-library'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import {
  reviewRpc,
  startGuidedReviewOnPageThree,
} from '../test-utils/review-rpc'
import {
  learnedWordsUrl,
  mockChoicePage,
  readerAuth,
} from '../test-utils/vocabulary-learning'
import { libraryResponse, mockLibrary } from '../test-utils/vocabulary-library'
import {
  mockNativeDialog,
  resetVocabularyReader,
} from '../test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

test.each(['recall', 'choices'])(
  'locks the %s screen after a failed skip and counts the retried skip once',
  async (stage) => {
    const word = '2:7:4'
    const round = { mode: 'guided', first: null, words: [word] }
    server.use(
      http.post(`${learnedWordsUrl}/status`, () =>
        HttpResponse.json({
          items: [word, '2:7:6'].map((occurrence) => ({
            occurrence,
            status: 'known',
          })),
        }),
      ),
      http.post(
        `${reviewRpc}rate_review`,
        () => new HttpResponse(null, { status: 503 }),
        { once: true },
      ),
      http.post(`${reviewRpc}rate_review`, async ({ request }) => {
        const answer = z
          .object({
            round_id: z.uuid(),
            word: z.literal(word),
            rating: z.literal('skipped'),
            hinted: z.literal(false),
          })
          .parse(await request.json())

        return HttpResponse.json({
          ...round,
          id: answer.round_id,
          attempts: [answer],
        })
      }),
    )

    const { press } = await startGuidedReviewOnPageThree()

    if (stage === 'choices') await press('Show choices')

    await press('Skip')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not confirm',
    )

    const actions =
      stage === 'choices'
        ? ['their hearts', 'I don’t know']
        : ['Show choices', 'Reveal meaning']

    for (const name of actions) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }

    expect(
      screen.getByRole('button', { name: 'Show the aayah' }),
    ).toBeDisabled()

    await press('Retry save')

    expect(await screen.findByText('1 skipped')).toBeVisible()
  },
)

test('resumes after recognition and saves the next choice without moving focus before showing both recognitions', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  const confirmation = Promise.withResolvers<void>()
  onTestFinished(() => confirmation.resolve())

  const first = {
    word: '2:7:4',
    rating: 'skipped',
    recognised: true,
    hinted: false,
  }

  const active = {
    id: '30600000-0000-4000-8000-000000000001',
    words: [first.word, '2:7:6'],
    mode: 'guided',
    first: null,
    attempts: [first],
  }

  const answers: unknown[] = []
  mockNativeDialog()
  mockLibrary(() => libraryResponse([]))
  mockChoicePage()
  server.use(
    http.post(`${reviewRpc}review_state`, () =>
      HttpResponse.json({
        active,
        today: '2026-12-29',
        items: [],
        suggested: [],
      }),
    ),
    http.post(`${reviewRpc}rate_review`, async ({ request }) => {
      answers.push(await request.json())
      await confirmation.promise

      return HttpResponse.json({
        ...active,
        attempts: [first, { ...first, word: '2:7:6' }],
      })
    }),
  )

  renderAtPath(libraryPath, readerAuth)
  const press = async (name: string) =>
    user.click(await screen.findByRole('button', { name }))

  await press('Choose for review')
  await press('Resume review')

  expect(await screen.findByText('Word 2 of 2')).toBeVisible()
  expect(screen.getByRole('dialog')).toHaveTextContent('سَمۡعِهِمۡۖ')

  await press('Show choices')
  await press('their hearing')

  const review = within(screen.getByRole('dialog'))
  expect(review.getByText('You recognised it')).toHaveFocus()
  expect(
    review.getByRole('button', { name: 'See results', busy: true }),
  ).toBeDisabled()

  await user.tab({ shift: true })

  const close = review.getByRole('button', { name: 'Close review' })
  expect(close).toHaveFocus()

  confirmation.resolve()

  const results = await review.findByRole('button', {
    name: 'See results',
    busy: false,
  })

  expect(close).toHaveFocus()

  await user.click(results)

  expect(await review.findByText('2 recognised')).toBeVisible()
  expect(review.getByText('0 skipped')).toBeVisible()
  expect(review.getByText('0 remembered')).toBeVisible()
  expect(answers).toEqual([
    { round_id: active.id, word: '2:7:6', rating: 'recognised', hinted: false },
  ])
})
