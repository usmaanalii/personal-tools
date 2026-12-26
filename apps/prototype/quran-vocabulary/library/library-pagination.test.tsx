import { http, HttpResponse } from 'msw'
import { buildProblemResponse } from '@scratch-pages/api-contracts/error'
import { server } from '../../src/test-server'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, onTestFinished, vi } from 'vitest'
import {
  readerAuth,
  learnedWordsUrl,
  buildSwitchableReaderAuth,
} from '../test-utils/vocabulary-learning'
import { renderLibrary } from './test-utils/render-library'
import {
  buildEntry,
  mockLibrary,
  libraryResponse,
} from '../test-utils/vocabulary-library'

test('shows the full word count before loading the remaining words', async () => {
  const book = buildEntry()
  const door = buildEntry({
    identityKey: 'بَاب',
    occurrence: '2:58:10',
    meaning: 'door',
  })
  const cursor = 'continue-from-book'
  server.use(
    http.get(learnedWordsUrl, ({ request }) => {
      const params = new URL(request.url).searchParams
      const next = params.get('cursor')
      if (params.get('sort') !== 'recent')
        return new HttpResponse(null, { status: 400 })

      return next === cursor
        ? libraryResponse([book, door])
        : libraryResponse([book], { all: [book, door], nextCursor: cursor })
    }),
  )
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth })

  expect(await screen.findByText('the Book')).toBeVisible()
  expect(screen.queryByText('door')).not.toBeInTheDocument()
  expect(screen.getByText('2 learned words')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Load more words' }))
  expect(await screen.findByText('door')).toBeVisible()
  expect(screen.getAllByText('the Book')).toHaveLength(1)
})

test('resets the results to the first page when Grammar matching changes', async () => {
  const book = buildEntry({ meaning: 'Book' })
  const pen = buildEntry({
    occurrence: '2:4:1',
    identityKey: 'قَلَم',
    meaning: 'Pen',
  })
  const doubt = buildEntry({
    occurrence: '2:2:4',
    identityKey: 'رَيْب',
    meaning: 'Doubt',
  })
  const learnedWords = [book, pen, doubt]

  mockLibrary((params) => {
    const grammarMatchingSource = params.get('matching')
    const cursor = params.get('cursor')
    const grammar = params.get('grammar')

    if (grammar !== 'noun') return new HttpResponse(null, { status: 400 })
    if (grammarMatchingSource === 'qul' && !cursor)
      return libraryResponse([doubt], { all: learnedWords })
    if (!grammarMatchingSource && cursor === 'default-next')
      return libraryResponse([pen], { all: learnedWords })
    if (!grammarMatchingSource && !cursor)
      return libraryResponse([book], {
        all: learnedWords,
        nextCursor: 'default-next',
      })

    return new HttpResponse(null, { status: 400 })
  })
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth, search: '?grammar=noun' })

  await user.click(
    await screen.findByRole('button', { name: 'Load more words' }),
  )
  expect(await screen.findByText(pen.meaning ?? '')).toBeVisible()
  await user.click(screen.getByText('Sort and filter (active)'))
  const grammarMatchingSelect = screen.getByRole('combobox', {
    name: 'Grammar matching',
  })
  expect(grammarMatchingSelect).toHaveDisplayValue('Quran.com spelling')

  await user.selectOptions(grammarMatchingSelect, 'QUL Mushaf spelling')

  expect(await screen.findByText(doubt.meaning ?? '')).toBeVisible()
  expect(screen.queryByText(book.meaning ?? '')).not.toBeInTheDocument()
  expect(screen.queryByText(pen.meaning ?? '')).not.toBeInTheDocument()
  expect(grammarMatchingSelect).toHaveFocus()
  expect(new URLSearchParams(location.search).get('matching')).toBe('qul')

  await user.selectOptions(grammarMatchingSelect, 'Quran.com spelling')
  expect(await screen.findByText(book.meaning ?? '')).toBeVisible()
  expect(screen.queryByText(pen.meaning ?? '')).not.toBeInTheDocument()
  expect(screen.queryByText(doubt.meaning ?? '')).not.toBeInTheDocument()
})

test('hides earlier results when the reader switches back before the new words load', async () => {
  const firstWord = buildEntry()
  const nextWord = buildEntry({
    occurrence: '2:4:1',
    identityKey: 'قَلَم',
    meaning: 'Pen',
  })
  const learnedWords = [firstWord, nextWord]
  const buildDefaultPageResponse = () =>
    libraryResponse([firstWord], {
      all: learnedWords,
      nextCursor: 'default-next',
    })
  const releaseDefaultPage = Promise.withResolvers<void>()
  const releaseQulPage = Promise.withResolvers<void>()

  onTestFinished(() => {
    releaseDefaultPage.resolve()
    releaseQulPage.resolve()
  })

  const respondWithDefaultPage = vi
    .fn<() => Response | Promise<Response>>()
    .mockImplementationOnce(buildDefaultPageResponse)
    .mockImplementation(async () => {
      await releaseDefaultPage.promise

      return buildDefaultPageResponse()
    })
  mockLibrary(async (params) => {
    if (params.get('matching') === 'qul') {
      await releaseQulPage.promise

      return libraryResponse([nextWord], { all: learnedWords })
    }

    if (params.get('cursor') === 'default-next')
      return libraryResponse([nextWord], { all: learnedWords })

    return respondWithDefaultPage()
  })
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth })

  await user.click(
    await screen.findByRole('button', { name: 'Load more words' }),
  )
  expect(await screen.findByText(nextWord.meaning ?? '')).toBeVisible()
  await user.click(screen.getByText('Sort and filter'))
  const grammarMatchingSelect = screen.getByRole('combobox', {
    name: 'Grammar matching',
  })
  await user.selectOptions(grammarMatchingSelect, 'QUL Mushaf spelling')
  expect(screen.queryByText(nextWord.meaning ?? '')).not.toBeInTheDocument()
  await user.selectOptions(grammarMatchingSelect, 'Quran.com spelling')

  expect(screen.queryByText(nextWord.meaning ?? '')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Load more words' }),
  ).not.toBeInTheDocument()

  releaseDefaultPage.resolve()
  expect(await screen.findByText(firstWord.meaning ?? '')).toBeVisible()
})

function buildPaginationWords() {
  const book = buildEntry()
  const door = buildEntry({
    identityKey: 'بَاب',
    occurrence: '2:58:10',
    meaning: 'door',
  })

  const pen = buildEntry({
    identityKey: 'قَلَم',
    occurrence: '2:4:1',
    meaning: 'pen',
  })

  return { book, door, pen, all: [book, door, pen] }
}

test('restarts at the current first page when a later continuation expires', async () => {
  const { book, door, pen, all } = buildPaginationWords()
  mockLibrary((params) =>
    params.get('cursor') === 'second'
      ? libraryResponse([door], { all, nextCursor: 'expired' })
      : libraryResponse([book], { all, nextCursor: 'second' }),
  )

  const user = userEvent.setup()
  renderLibrary({ auth: readerAuth })
  const more = await screen.findByRole('button', { name: 'Load more words' })
  await user.click(more)
  await screen.findByText('door')
  mockLibrary((params) => {
    if (params.get('cursor') === 'expired')
      return buildProblemResponse(
        {
          status: 400,
          code: 'INVALID_CURSOR',
          title: 'Invalid cursor',
          detail: 'The library changed. Start again from the first page.',
        },
        {},
      )

    if (params.get('cursor') === 'current')
      return libraryResponse([book], { all: [pen, book] })

    return libraryResponse([pen], { all: [pen, book], nextCursor: 'current' })
  })

  await user.click(more)

  expect(await screen.findByText('pen')).toBeVisible()
  expect(screen.queryByText('the Book')).not.toBeInTheDocument()
  expect(screen.queryByText('door')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Load more words' }))

  expect(await screen.findByText('the Book')).toBeVisible()
  expect(screen.getByText('pen')).toBeVisible()
})

test('keeps confirmed words and retries the same page when a continuation loops back', async () => {
  const { book, door, pen, all } = buildPaginationWords()
  const lastPage = vi
    .fn(() => libraryResponse([pen], { all }))
    .mockImplementationOnce(() =>
      libraryResponse([pen], { all, nextCursor: 'second' }),
    )

  mockLibrary((params) => {
    switch (params.get('cursor')) {
      case null:
        return libraryResponse([book], { all, nextCursor: 'second' })
      case 'second':
        return libraryResponse([door], { all, nextCursor: 'third' })
      case 'third':
        return lastPage()
      default:
        return new HttpResponse(null, { status: 400 })
    }
  })

  const user = userEvent.setup()
  renderLibrary({ auth: readerAuth })
  const more = await screen.findByRole('button', { name: 'Load more words' })
  await user.click(more)
  await screen.findByText('door')

  await user.click(more)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load more learned words.',
  )
  expect(screen.getByText('the Book')).toBeVisible()
  expect(screen.getByText('door')).toBeVisible()
  expect(screen.queryByText('pen')).not.toBeInTheDocument()

  await user.click(
    screen.getByRole('button', { name: 'Retry loading more words' }),
  )

  expect(await screen.findByText('pen')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('keeps loaded words after a pagination failure and appends the next page on retry', async () => {
  const first = buildEntry({ meaning: 'first saved word' })
  const next = buildEntry({
    identityKey: 'بَاب',
    occurrence: '2:58:10',
    meaning: 'another saved word',
  })
  const all = [first, next]
  mockLibrary((params) =>
    params.get('cursor') === 'next'
      ? new HttpResponse(null, { status: 503 })
      : libraryResponse([first], { all, nextCursor: 'next' }),
  )
  const user = userEvent.setup()
  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: 'Load more words' }),
  )
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load more learned words.',
  )
  expect(screen.getByText('first saved word')).toBeVisible()
  mockLibrary((params) =>
    params.get('cursor') === 'next'
      ? libraryResponse([next], { all })
      : libraryResponse([first], { all, nextCursor: 'next' }),
  )

  await user.click(
    screen.getByRole('button', { name: 'Retry loading more words' }),
  )

  expect(await screen.findByText('another saved word')).toBeVisible()
  expect(screen.getByText('first saved word')).toBeVisible()
})

test('moves keyboard focus to the first newly loaded word when more pages remain', async () => {
  const book = buildEntry()
  const nextWord = buildEntry({
    identityKey: 'بَاب',
    occurrence: '2:58:10',
    meaning: 'door',
  })
  const remaining = buildEntry({
    identityKey: 'عِلْم',
    occurrence: '2:59:1',
    meaning: 'knowledge',
  })
  const all = [book, nextWord, remaining]
  mockLibrary((params) =>
    params.get('cursor') === 'next-page'
      ? libraryResponse([nextWord], { all, nextCursor: 'last-page' })
      : libraryResponse([book], { all, nextCursor: 'next-page' }),
  )
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth })
  const loadMore = await screen.findByRole('button', {
    name: 'Load more words',
  })
  loadMore.focus()
  await user.keyboard('{Enter}')

  expect(
    await screen.findByRole('link', { name: /Original word at 2:58/ }),
  ).toHaveFocus()
})

test.each(['switching accounts', 'signing out'] as const)(
  'cancels loading more words for the previous account on %s',
  async (action) => {
    const previous = buildEntry({ meaning: 'previous account word' })
    const current = buildEntry({ meaning: 'current account word' })
    const { auth, switchAccount } = buildSwitchableReaderAuth()
    const continuationStarted = Promise.withResolvers<AbortSignal>()
    const releaseContinuation = Promise.withResolvers<void>()
    onTestFinished(() => releaseContinuation.resolve())
    server.use(
      http.get(learnedWordsUrl, async ({ request }) => {
        if (request.headers.get('authorization') === 'Bearer second-session') {
          return libraryResponse([current])
        }

        if (new URL(request.url).searchParams.has('cursor')) {
          continuationStarted.resolve(request.signal)
          await releaseContinuation.promise

          return libraryResponse([])
        }

        return libraryResponse([previous], { nextCursor: 'next' })
      }),
    )
    renderLibrary({ auth })
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Load more words' }),
    )
    const continuationSignal = await continuationStarted.promise

    if (action === 'switching accounts') {
      act(switchAccount)
      expect(await screen.findByText(current.meaning ?? '')).toBeVisible()
    } else {
      await act(() => auth.signOut())
      expect(
        await screen.findByRole('link', {
          name: 'Sign in',
        }),
      ).toBeVisible()
    }

    expect(continuationSignal.aborted).toBe(true)
    expect(screen.queryByText(previous.meaning ?? '')).toBeNull()
  },
)
