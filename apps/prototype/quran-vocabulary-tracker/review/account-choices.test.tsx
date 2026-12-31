import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, test } from 'vitest'
import { server } from '@prototype/src/test-server'
import { libraryPath } from '../library/test-utils/render-library'
import type { RoundResponse } from './client'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import {
  buildReviewState,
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

test('shows a busy start button during a choice lookup and keeps the selection after retry', async ({
  onTestFinished,
}) => {
  const lookup = Promise.withResolvers<void>()
  onTestFinished(() => lookup.resolve())

  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([]))
  mockChoicePage()
  server.use(
    http.post(`${reviewRpc}review_state`, () =>
      HttpResponse.json(buildReviewState({ suggested: ['2:7:4'] })),
    ),
    http.get(
      '*/qul/english-wbw-translation.json',
      async () => {
        await lookup.promise

        return new HttpResponse(null, { status: 503 })
      },
      { once: true },
    ),
  )

  renderAtPath(libraryPath, readerAuth)
  const press = async (name: string) =>
    user.click(await screen.findByRole('button', { name }))

  await press('Choose for review')
  await press('Multiple choice')
  await press('Suggested (1)')

  expect(
    screen.getByRole('button', { name: 'Start review', busy: true }),
  ).toBeDisabled()
  expect(screen.queryByText(/No selected words have choices/)).toBeNull()

  lookup.resolve()

  expect(await screen.findByText('Could not check choices.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Start review' })).toBeDisabled()

  await press('Retry')

  expect(
    await screen.findByRole('button', { name: /Remove their hearts/ }),
  ).toBeVisible()
  expect(screen.getByRole('button', { name: 'Start review' })).toBeEnabled()
  expect(screen.getByRole('region', { name: 'Review selection' })).toHaveFocus()
})

test('starts only the advertised choice word from a mixed library selection and opens its choices', async () => {
  const user = userEvent.setup()
  const starts: unknown[] = []
  mockNativeDialog()
  mockLibrary(() => libraryResponse([]))
  mockChoicePage()
  server.use(
    http.post(`${reviewRpc}review_state`, () =>
      HttpResponse.json(buildReviewState({ suggested: ['1:1:1', '2:7:4'] })),
    ),
    http.post(`${reviewRpc}start_review`, async ({ request }) => {
      const body = await request.json()
      starts.push(body)
      const { round_id } = z.object({ round_id: z.uuid() }).parse(body)

      return HttpResponse.json<RoundResponse>({
        id: round_id,
        words: ['2:7:4'],
        mode: 'guided',
        multipleChoice: true,
        attempts: [],
        first: null,
      })
    }),
  )

  renderAtPath(libraryPath, readerAuth)
  const press = async (name: string) =>
    user.click(await screen.findByRole('button', { name }))

  await press('Choose for review')
  await press('Suggested (2)')
  await press('Multiple choice')

  expect(
    await screen.findByRole('button', { name: /Remove In the name/ }),
  ).toBeVisible()

  await press('Start with 1 word')

  expect(
    await screen.findByRole('button', { name: 'their hearts' }),
  ).toBeVisible()
  expect(starts).toEqual([
    expect.objectContaining({ practice_mode: 'choice', selection: ['2:7:4'] }),
  ])
})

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

test('keeps the saved date when an earlier page fails and focuses the result on retry', async () => {
  const user = userEvent.setup()
  const missed: RoundResponse['attempts'][number] = {
    word: '1:1:1',
    rating: 'missed',
    hinted: false,
    due: '2026-12-31',
  }

  const active: RoundResponse = {
    id: '30600000-0000-4000-8000-000000000012',
    words: [missed.word, '2:7:6'],
    mode: 'guided',
    first: null,
    attempts: [missed],
  }

  mockNativeDialog()
  mockLibrary(() => libraryResponse([]))
  mockChoicePage()
  server.use(
    http.get('*/p1.json', () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
    http.post(`${reviewRpc}review_state`, () =>
      HttpResponse.json(buildReviewState({ active })),
    ),
    http.post(`${reviewRpc}rate_review`, () =>
      HttpResponse.json<RoundResponse>({
        ...active,
        attempts: [
          missed,
          { word: '2:7:6', rating: 'remembered', hinted: false },
        ],
      }),
    ),
  )

  renderAtPath(libraryPath, readerAuth)
  const press = async (name: string) =>
    user.click(await screen.findByRole('button', { name }))

  await press('Choose for review')
  await press('Resume review')
  await press('Reveal meaning')
  await press('I remembered')

  const result = within(
    await screen.findByRole('region', { name: 'Try this word again' }),
  )

  expect(await result.findByRole('alert')).toHaveTextContent('Word unavailable')
  expect(result.getByText('Due 31 Dec 2026')).toBeVisible()

  await press('Retry loading word')

  expect(await result.findByText('بِسۡمِ')).toBeVisible()
  expect(result.getByText('In the name')).toBeVisible()
  expect(result.getByRole('group', { name: 'Review result' })).toHaveFocus()
})

test.for([
  { label: 'Guided recall', multipleChoice: undefined },
  { label: 'Multiple choice', multipleChoice: true },
])(
  'names $label before resuming, keeps focus while saving and shows both recognitions',
  async ({ label, multipleChoice }, { onTestFinished }) => {
    const user = userEvent.setup()
    const confirmation = Promise.withResolvers<void>()
    onTestFinished(() => confirmation.resolve())

    const first: RoundResponse['attempts'][number] = {
      word: '2:7:4',
      rating: 'skipped',
      recognised: true,
      hinted: false,
    }

    const active: RoundResponse = {
      id: '30600000-0000-4000-8000-000000000001',
      words: [first.word, '2:7:6'],
      mode: 'guided',
      multipleChoice,
      first: null,
      attempts: [first],
    }

    const answers: unknown[] = []
    mockNativeDialog()
    mockLibrary(() => libraryResponse([]))
    mockChoicePage()
    server.use(
      http.post(`${reviewRpc}review_state`, () =>
        HttpResponse.json(buildReviewState({ active })),
      ),
      http.post(`${reviewRpc}rate_review`, async ({ request }) => {
        answers.push(await request.json())
        await confirmation.promise

        return HttpResponse.json<RoundResponse>({
          ...active,
          attempts: [first, { ...first, word: '2:7:6' }],
        })
      }),
    )

    renderAtPath(libraryPath, readerAuth)
    const press = async (name: string) =>
      user.click(await screen.findByRole('button', { name }))

    await press('Choose for review')

    expect(await screen.findByText(label)).toBeVisible()

    await press('Resume review')

    expect(await screen.findByText('Word 2 of 2')).toBeVisible()
    expect(screen.getByRole('dialog')).toHaveTextContent('سَمۡعِهِمۡۖ')

    if (!multipleChoice) await press('Show choices')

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
    expect(review.queryByText('0 skipped')).toBeNull()
    expect(review.queryByText('0 remembered')).toBeNull()

    await user.click(review.getByText('Reviewed words (2)'))

    expect(await review.findByText('قُلُوبِهِمۡ')).toBeVisible()
    expect(await review.findByText('سَمۡعِهِمۡۖ')).toBeVisible()
    expect(answers).toEqual([
      {
        round_id: active.id,
        word: '2:7:6',
        rating: 'recognised',
        hinted: false,
      },
    ])
  },
)
