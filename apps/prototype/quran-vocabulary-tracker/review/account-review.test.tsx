import { act, screen, within } from '@testing-library/react'
import { reviewRpc as rpc } from '../test-utils/review-rpc'
import { z } from 'zod'
import { fontIntegrity } from '@prototype/src/features/mushaf/mushaf.test-data'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import { renderLibrary } from '../library/test-utils/render-library'
import {
  buildEntry,
  libraryResponse,
  mockLibrary,
} from '../test-utils/vocabulary-library'
import {
  readerAuth,
  mockVocabularyLearning,
  mockVocabularyPage,
} from '../test-utils/vocabulary-learning'
import { renderAtPath } from '@prototype/src/app/test-utils/render-at-path'
import {
  mockNativeDialog,
  resetVocabularyReader,
} from '../test-utils/vocabulary-reader'

afterEach(resetVocabularyReader)

async function openPicker(active: unknown = null) {
  const user = userEvent.setup()
  mockNativeDialog()
  mockLibrary(() =>
    libraryResponse([
      buildEntry({
        occurrence: '1:1:1',
        meaning: 'In the name',
        identityKey: 'بِسۡمِ',
      }),
    ]),
  )
  server.use(
    http.post(`${rpc}review_state`, ({ request }) =>
      request.headers.get('authorization') === 'Bearer user-session'
        ? HttpResponse.json({
            active,
            today: '2026-12-29',
            items: [{ word: '1:1:2', due: '2026-12-28', difficult: true }],
            suggested: ['1:1:2', '1:1:1'],
          })
        : new HttpResponse(null, { status: 401 }),
    ),
  )

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Choose for review' }),
  )

  return user
}

test('combines a due word with a Known occurrence and lets the learner remove either before starting', async () => {
  const user = await openPicker()
  const start = await screen.findByRole('button', { name: 'Start review' })

  expect(start).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'Due today (1)' }))
  await user.click(screen.getByRole('checkbox', { name: /Select 1:1:1/ }))

  expect(screen.getByText('2 selected')).toBeVisible()
  expect(start).toBeEnabled()

  await user.click(
    screen.getByRole('button', { name: 'Remove 1:1:2 from review selection' }),
  )

  expect(screen.getByText('1 selected')).toBeVisible()
  expect(screen.getByRole('checkbox', { name: /Select 1:1:1/ })).toBeChecked()
})

test('shows the selected Arabic before reveal and marks the chosen rating busy until the account confirms it', async ({
  onTestFinished,
}) => {
  const user = await openPicker()
  const confirmation = Promise.withResolvers<void>()
  onTestFinished(() => confirmation.resolve())

  const starts: unknown[] = []
  const answers: unknown[] = []
  let id = ''
  const started = {
    words: ['1:1:1'],
    attempts: [],
    mode: 'guided',
    first: null,
  }
  server.use(
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ '1:1:1': 'In the name' }),
    ),
    http.post(`${rpc}start_review`, async ({ request }) => {
      const body = await request.json()
      starts.push(body)
      id = z.object({ round_id: z.uuid() }).parse(body).round_id
      return HttpResponse.json({ ...started, id })
    }),
    http.post(`${rpc}rate_review`, async ({ request }) => {
      const answer = await request.json()
      answers.push([request.headers.get('authorization'), answer])
      await confirmation.promise

      return HttpResponse.json({ ...started, id, attempts: [answer] })
    }),
  )

  await user.click(await screen.findByRole('button', { name: 'Suggested (2)' }))
  await user.click(
    screen.getByRole('button', { name: 'Remove 1:1:2 from review selection' }),
  )
  await user.click(screen.getByRole('button', { name: 'Start review' }))
  const reveal = await screen.findByRole('button', { name: 'Reveal meaning' })
  const card = within(screen.getByRole('dialog'))

  expect(starts).toEqual([
    {
      round_id: expect.any(String),
      selection: ['1:1:1'],
      practice_mode: 'guided',
      retry_of: null,
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  ])
  expect(card.getByText('بِسۡمِ')).toBeVisible()
  expect(card.getByText('Surah 1, aayah 1 · Word 1')).toBeVisible()
  expect(card.queryByText('In the name')).not.toBeInTheDocument()

  await user.click(reveal)
  await user.click(screen.getByRole('button', { name: 'I remembered' }))

  expect(
    card.getByRole('button', { name: 'I remembered', busy: true }),
  ).toBeDisabled()
  expect(card.getByRole('button', { name: 'Review again' })).toBeDisabled()
  expect(card.getByRole('status')).toHaveTextContent('Saving answer')

  confirmation.resolve()

  expect(await screen.findByText('1 remembered')).toBeVisible()
  expect(answers).toEqual([
    [
      'Bearer user-session',
      { round_id: id, word: '1:1:1', rating: 'remembered', hinted: false },
    ],
  ])
})

test('resumes at the unanswered word, keeps a failed miss on screen and retries the same save before showing the due date', async () => {
  const id = '28500000-0000-4000-8000-000000000012'
  const active = {
    id,
    words: ['1:1:2', '1:1:1'],
    attempts: [{ word: '1:1:2', rating: 'skipped', hinted: false }],
    mode: 'guided',
    first: null,
  }
  const answers: unknown[] = []
  const user = await openPicker(active)
  server.use(
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ '1:1:1': 'In the name' }),
    ),
    http.post(`${rpc}rate_review`, async ({ request }) => {
      answers.push(await request.json())

      if (answers.length === 1) return new HttpResponse(null, { status: 503 })

      return HttpResponse.json({
        ...active,
        attempts: [
          ...active.attempts,
          { word: '1:1:1', hinted: true, rating: 'missed', due: '2026-12-30' },
        ],
      })
    }),
  )

  await user.click(await screen.findByRole('button', { name: 'Resume review' }))

  expect(await screen.findByText('Word 2 of 2')).toBeVisible()
  expect(screen.getByRole('dialog')).not.toHaveTextContent('In the name')

  await user.click(screen.getByRole('button', { name: 'Show the aayah' }))
  await user.click(screen.getByRole('button', { name: 'Reveal meaning' }))
  await user.click(screen.getByRole('button', { name: 'Review again' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not confirm',
  )
  expect(screen.getByRole('dialog')).toHaveTextContent('In the name')
  expect(screen.queryByText('Round complete')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Retry save' }))

  expect(await screen.findByText('1 missed')).toBeVisible()
  expect(screen.getByText('1 skipped')).toBeVisible()
  const result = within(
    screen.getByRole('region', { name: 'Try this word again' }),
  )

  expect(await result.findByText('بِسۡمِ')).toBeVisible()
  expect(result.getByText('In the name')).toBeVisible()
  expect(result.getByText('Due 30 Dec 2026')).toBeVisible()
  expect(screen.getByRole('dialog')).not.toHaveTextContent('1:1:1')

  const miss = { round_id: id, word: '1:1:1', rating: 'missed', hinted: true }

  expect(answers).toEqual([miss, miss])
})

test('practises a difficult occurrence in its Mushaf and keeps the first miss alongside a successful retry', async () => {
  const user = await openPicker()
  let id = ''
  const attempt = {
    word: '1:1:2',
    rating: 'missed',
    hinted: false,
    due: '2026-12-30',
  }
  const initial = {
    mode: 'mushaf',
    words: ['1:1:2'],
    attempts: [],
    first: null,
  }
  const starts: unknown[] = []
  let retry = false
  server.use(
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ '1:1:2': 'of Allah' }),
    ),
    http.get('*/p1.json', () =>
      HttpResponse.json({
        page: 1,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: true,
            tokens: [{ glyph: '', ref: '1:1:2', text: 'ٱللَّهِ' }],
          },
        ],
      }),
    ),
    http.post(`${rpc}start_review`, async ({ request }) => {
      const body = await request.json()
      starts.push(body)
      id = z.object({ round_id: z.uuid() }).parse(body).round_id
      retry = starts.length === 2
      return HttpResponse.json({
        ...initial,
        id,
        first: retry ? [attempt] : null,
      })
    }),
    http.post(`${rpc}rate_review`, async ({ request }) =>
      HttpResponse.json({
        ...initial,
        id,
        attempts: [await request.json()],
        first: retry ? [attempt] : null,
      }),
    ),
  )

  await user.click(
    await screen.findByRole('button', { name: 'Needs practice (1)' }),
  )
  await user.click(screen.getByRole('button', { name: 'In the Mushaf' }))
  await user.click(screen.getByRole('button', { name: 'Start review' }))

  expect(
    await screen.findByRole('region', { name: 'Mushaf page 1' }),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reveal meaning' }))
  await user.click(screen.getByRole('button', { name: 'Review again' }))
  await user.click(await screen.findByRole('button', { name: 'Retry 1 word' }))
  await user.click(
    await screen.findByRole('button', { name: 'Reveal meaning' }),
  )
  await user.click(screen.getByRole('button', { name: 'I remembered' }))

  expect(
    await screen.findByRole('region', { name: 'Latest retry' }),
  ).toHaveTextContent('1 remembered')
  expect(
    screen.getByRole('region', { name: 'First attempt' }),
  ).toHaveTextContent('1 missed')
  expect(starts[1]).toMatchObject({
    retry_of: z.object({ round_id: z.uuid() }).parse(starts[0]).round_id,
    selection: ['1:1:2'],
    practice_mode: 'mushaf',
  })
})

test('keeps Mark as known available while adding to review and focuses the confirmation', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  const confirmation = Promise.withResolvers<void>()
  onTestFinished(() => confirmation.resolve())

  const saved: unknown[] = []
  mockVocabularyPage({ meanings: { '1:1:1': 'In the name' } })
  mockVocabularyLearning({
    occurrence: '1:1:1',
    getPageStatus: () => 'unknown',
  })
  server.use(
    http.post(`${rpc}add_review_word`, async ({ request }) => {
      saved.push(await request.json())
      await confirmation.promise

      return HttpResponse.json('1:1:1')
    }),
  )

  renderAtPath(
    '/quran-vocabulary-tracker/?page=1&view=word&word=1%3A1%3A1',
    readerAuth,
  )

  await act(() => vi.dynamicImportSettled())

  const actions = within(
    await screen.findByRole('group', { name: 'Word actions' }),
  )
  const add = await actions.findByRole('button', { name: 'Add to review' })

  expect(actions.getByRole('button', { name: 'Mark as known' })).toBeEnabled()
  expect(actions.queryByRole('button', { name: 'Search Quran' })).toBeNull()

  await user.click(add)

  expect(
    actions.getByRole('button', { name: 'Add to review', busy: true }),
  ).toHaveAttribute('aria-disabled', 'true')
  expect(actions.getByRole('button', { name: 'Mark as known' })).toBeEnabled()

  confirmation.resolve()

  expect(await actions.findByText('In review')).toHaveFocus()
  expect(actions.getByRole('button', { name: 'Mark as known' })).toBeEnabled()
  expect(saved).toEqual([{ word: '1:1:1' }])
})

test('offers to end a different active round before starting the selected page word and saving its rating', async () => {
  const user = userEvent.setup()
  const active = {
    id: '28500000-0000-4000-8000-000000000050',
    words: ['1:1:2'],
    mode: 'mushaf',
    attempts: [],
    first: null,
  }
  let ended: unknown
  mockNativeDialog()
  mockVocabularyPage({ meanings: { '1:1:1': 'In the name' } })
  mockVocabularyLearning({
    occurrence: '1:1:1',
    getPageStatus: () => 'unknown',
  })
  server.use(
    http.post(`${rpc}start_review`, async ({ request }) => {
      const input = await request.json()

      if (!ended) return HttpResponse.json(active)
      const { round_id: id } = z.object({ round_id: z.uuid() }).parse(input)

      return HttpResponse.json({
        ...active,
        id,
        words: ['1:1:1'],
        mode: 'guided',
      })
    }),
    http.post(`${rpc}end_review`, async ({ request }) => {
      ended = await request.json()
      return HttpResponse.json(active.id)
    }),
    http.post(`${rpc}rate_review`, async ({ request }) =>
      HttpResponse.json({
        ...active,
        words: ['1:1:1'],
        attempts: [await request.json()],
      }),
    ),
  )

  renderAtPath('/quran-vocabulary-tracker/?page=1', readerAuth)
  await user.click(await screen.findByRole('button', { name: 'Show controls' }))
  await user.click(screen.getByRole('button', { name: 'Review' }))
  await user.click(await screen.findByRole('checkbox', { name: /1:1:1/ }))
  await user.click(screen.getByRole('button', { name: 'Start review' }))

  expect(
    await screen.findByRole('button', { name: 'Resume review' }),
  ).toBeVisible()
  expect(screen.queryByText(/Results disappear/)).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'End round' }))
  await user.click(await screen.findByRole('checkbox', { name: /1:1:1/ }))
  await user.click(screen.getByRole('button', { name: 'Start review' }))
  await user.click(await screen.findByRole('button', { name: 'Skip' }))

  expect(ended).toEqual({ round_id: active.id })
  expect(await screen.findByText('1 skipped')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Back to reading' })).toBeVisible()
})

test('announces loading and offers Skip when the resumed word has no meaning', async ({
  onTestFinished,
}) => {
  const meanings = Promise.withResolvers<void>()
  onTestFinished(() => meanings.resolve())

  const active = {
    id: '28500000-0000-4000-8000-000000000051',
    words: ['1:1:1'],
    mode: 'guided',
    attempts: [],
    first: null,
  }
  const user = await openPicker(active)
  server.use(
    http.get('*/qul/english-wbw-translation.json', async () => {
      await meanings.promise

      return HttpResponse.json({})
    }),
    http.post(`${rpc}rate_review`, async ({ request }) =>
      HttpResponse.json({ ...active, attempts: [await request.json()] }),
    ),
  )

  await user.click(await screen.findByRole('button', { name: 'Resume review' }))

  const review = within(await screen.findByRole('dialog'))

  expect(
    await review.findByRole('region', { name: 'Review card', busy: true }),
  ).toBeVisible()
  expect(review.getByRole('status')).toHaveTextContent('Loading word')

  meanings.resolve()

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load 1:1:1',
  )
  expect(
    screen.queryByRole('button', { name: 'Reveal meaning' }),
  ).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Skip' }))

  expect(await screen.findByText('1 skipped')).toBeVisible()
})

test('hides selection during an active round and rechecks progress before resuming after another device finishes', async () => {
  const active = {
    id: '28500000-0000-4000-8000-000000000052',
    words: ['1:1:1'],
    mode: 'guided',
    attempts: [],
    first: null,
  }
  const user = await openPicker(active)
  const resume = await screen.findByRole('button', { name: 'Resume review' })

  expect(
    screen.queryByRole('checkbox', { name: /Select 1:1:1/ }),
  ).not.toBeInTheDocument()

  server.use(
    http.post(`${rpc}review_state`, () =>
      HttpResponse.json({
        active: null,
        today: '2026-12-29',
        items: [],
        suggested: [],
      }),
    ),
  )

  await user.click(resume)

  expect(await screen.findByText('Choose words')).toBeVisible()
  expect(
    screen.queryByRole('dialog', { name: 'Review' }),
  ).not.toBeInTheDocument()
})
