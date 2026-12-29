import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@prototype/src/test-server'
import { renderLibrary } from '../library/test-utils/render-library'
import {
  buildEntry,
  libraryResponse,
  mockLibrary,
} from '../test-utils/vocabulary-library'
import { readerAuth } from '../test-utils/vocabulary-learning'
import { resetVocabularyReader } from '../test-utils/vocabulary-reader'
import { reviewRpc as rpc } from '../test-utils/review-rpc'

afterEach(resetVocabularyReader)

test('keeps picks through pagination and search and lets the learner choose an individual addition outside Known', async () => {
  const user = userEvent.setup()
  const first = buildEntry()
  const last = buildEntry({
    identityKey: 'بَاب',
    occurrence: '2:58:10',
    meaning: 'door',
  })
  mockLibrary((params) => {
    if (params.has('q')) return libraryResponse([last])
    if (params.has('cursor'))
      return libraryResponse([last], { all: [first, last] })

    return libraryResponse([first], { all: [first, last], nextCursor: 'more' })
  })
  server.use(
    http.post(`${rpc}review_state`, () =>
      HttpResponse.json({
        active: null,
        today: '2026-12-29',
        items: [{ word: '1:1:1', due: null, difficult: false }],
        suggested: [],
      }),
    ),
  )

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Choose for review' }),
  )
  await user.click(
    await screen.findByRole('checkbox', { name: /Select 2:2:2/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Load more words' }))
  await user.click(
    await screen.findByRole('checkbox', { name: /Select 2:58:10/ }),
  )
  await user.type(
    screen.getByRole('searchbox', { name: 'Search learned words' }),
    'door',
  )

  await waitFor(() =>
    expect(screen.queryByText('the Book')).not.toBeInTheDocument(),
  )
  expect(screen.getByText('2 selected')).toBeVisible()

  await user.click(screen.getByText('In review (1)'))
  await user.click(screen.getByRole('checkbox', { name: /1:1:1.*New/ }))

  expect(screen.getByText('3 selected')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Remove 2:2:2 from review selection' }),
  ).toBeVisible()
})

test('offers retry when the schedule fails and keeps selected words if starting the round fails', async () => {
  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([buildEntry()]))
  server.use(
    http.post(
      `${rpc}review_state`,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
    http.post(`${rpc}review_state`, () =>
      HttpResponse.json({
        active: null,
        today: '2026-12-29',
        items: [],
        suggested: [],
      }),
    ),
    http.post(
      `${rpc}start_review`,
      () => new HttpResponse(null, { status: 500 }),
    ),
  )

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Choose for review' }),
  )

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load your review',
  )
  expect(screen.queryByText('Due today (0)')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Retry' }))
  await user.click(
    await screen.findByRole('checkbox', { name: /Select 2:2:2/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Start review' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not start')
  expect(screen.getByText('1 selected')).toBeVisible()
})

test('shows the next scheduled date when nothing is due and distinguishes each selected word by its meaning', async () => {
  const user = userEvent.setup()
  mockLibrary(() =>
    libraryResponse([
      buildEntry({ occurrence: '1:1:1', meaning: 'In the name' }),
    ]),
  )
  server.use(
    http.post(`${rpc}review_state`, () =>
      HttpResponse.json({
        active: null,
        today: '2026-12-29',
        items: [{ word: '1:1:1', due: '2026-12-31', difficult: true }],
        suggested: [],
      }),
    ),
  )

  renderLibrary({ auth: readerAuth })
  server.use(
    http.get('*/qul/english-wbw-translation.json', () =>
      HttpResponse.json({ '1:1:1': 'In the name' }),
    ),
  )
  await user.click(
    await screen.findByRole('button', { name: 'Choose for review' }),
  )
  await user.click(
    await screen.findByRole('button', { name: 'Needs practice (1)' }),
  )

  expect(screen.getByText('Next review · 31 Dec 2026')).toBeVisible()
  await waitFor(() =>
    expect(
      screen.getByRole('button', {
        name: 'Remove In the name 1:1:1 from review selection',
      }),
    ).toHaveTextContent('In the name'),
  )
})

test('limits a large due queue to the oldest 200 and explains the limit', async () => {
  const user = userEvent.setup()
  const items = Array.from({ length: 201 }, (_, index) => ({
    word: `2:${index + 1}:1`,
    due: '2026-12-20',
    difficult: false,
  }))
  mockLibrary(() => libraryResponse([]))
  server.use(
    http.post(`${rpc}review_state`, () =>
      HttpResponse.json({
        active: null,
        today: '2026-12-29',
        items,
        suggested: [],
      }),
    ),
  )

  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Choose for review' }),
  )
  await user.click(
    await screen.findByRole('button', { name: 'Due today (201)' }),
  )

  expect(screen.getByText('200 selected')).toBeVisible()
  expect(screen.getByText(/Up to 200 words/)).toBeVisible()
  expect(
    screen.queryByRole('button', {
      name: 'Remove 2:201:1 from review selection',
    }),
  ).not.toBeInTheDocument()
})
