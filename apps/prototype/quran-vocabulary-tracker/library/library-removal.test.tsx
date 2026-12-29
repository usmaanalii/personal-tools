import { HttpResponse } from 'msw'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import {
  readerAuth,
  buildRemovalChangedResponse,
} from '../test-utils/vocabulary-learning'
import { renderLibrary } from './test-utils/render-library'
import {
  buildEntry,
  mockLibrary,
  libraryResponse,
} from '../test-utils/vocabulary-library'

test('shows a busy library update before removal and returns focus to the restored word after Undo', async ({
  onTestFinished,
}) => {
  const confirmation = Promise.withResolvers<void>()
  onTestFinished(() => confirmation.resolve())

  const entry = buildEntry()
  const removalId = '18500000-0000-4000-8000-000000000001'
  const stored = new Map([[entry.identityKey, entry]])
  mockLibrary(() => libraryResponse([...stored.values()]), {
    occurrence: entry.occurrence,
    remove: async () => {
      await confirmation.promise
      stored.delete(entry.identityKey)

      return HttpResponse.json({ removalId })
    },
    undo: (receipt) => {
      if (receipt !== removalId) return new HttpResponse(null, { status: 400 })

      stored.set(entry.identityKey, entry)

      return HttpResponse.json({
        occurrence: entry.occurrence,
        learnedAt: entry.learnedAt,
      })
    },
  })

  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth })

  await user.click(
    await screen.findByRole('button', { name: /Remove from known words/ }),
  )

  expect(
    screen.getByRole('group', { name: 'Vocabulary update', busy: true }),
  ).toBeVisible()
  expect(screen.getByText(entry.identityKey)).toBeVisible()

  confirmation.resolve()

  const undo = await screen.findByRole('button', { name: 'Undo removal' })

  expect(undo.querySelector('svg')).toBeVisible()
  expect(undo).toHaveTextContent('Undo removal')
  await vi.waitFor(() => expect(undo).toHaveFocus())
  expect(screen.getByText('0 learned words')).toBeVisible()
  expect(screen.queryByText(entry.identityKey)).not.toBeInTheDocument()

  await user.click(undo)

  expect(await screen.findByText('the Book')).toBeVisible()
  expect(screen.getByText('1 learned word')).toBeVisible()
  await vi.waitFor(() =>
    expect(
      screen.getByRole('button', { name: /Remove from known words/ }),
    ).toHaveFocus(),
  )
})

async function searchAfterRemoval(options?: {
  readonly search: () => Promise<Response> | Response
  readonly undo: () => Response
}) {
  const entry = buildEntry()
  const other = buildEntry({
    identityKey: 'رَبّ',
    occurrence: '1:2:3',
    meaning: 'Lord',
  })

  const stored = new Map([entry, other].map((word) => [word.identityKey, word]))
  const removalId = '18500000-0000-4000-8000-000000000001'
  mockLibrary(
    (params) => {
      const all = [...stored.values()]

      if (params.get('q') !== 'Lord') return libraryResponse(all)

      return options?.search() ?? libraryResponse([other], { all })
    },
    {
      occurrence: entry.occurrence,
      remove: () => {
        stored.delete(entry.identityKey)

        return HttpResponse.json({ removalId })
      },
      undo: () => {
        if (options) return options.undo()

        stored.set(entry.identityKey, entry)

        return HttpResponse.json({
          occurrence: entry.occurrence,
          learnedAt: entry.learnedAt,
        })
      },
    },
  )

  const user = userEvent.setup()
  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', {
      name: /Remove from known words: the Book/,
    }),
  )

  await screen.findByText('1 learned word')
  const search = screen.getByRole('searchbox', { name: 'Search learned words' })
  await user.click(search)
  await user.paste('Lord')

  return { user, search, other }
}

test('focuses search when Undo restores a word outside the current results', async () => {
  const { user, search } = await searchAfterRemoval()
  await screen.findByText('Lord')

  await user.click(screen.getByRole('button', { name: 'Undo removal' }))

  expect(await screen.findByText('2 learned words')).toBeVisible()
  expect(screen.queryByText('the Book')).not.toBeInTheDocument()
  expect(search).toHaveValue('Lord')
  expect(search).toHaveFocus()
})

test('shows pending search results and keeps focus on Undo after a failed restore', async () => {
  const pending = Promise.withResolvers<Response>()
  const { user, other } = await searchAfterRemoval({
    search: () => pending.promise,
    undo: () => new HttpResponse(null, { status: 503 }),
  })

  await screen.findByText('Loading learned words…')
  const undo = screen.getByRole('button', { name: 'Undo removal' })

  await user.click(undo)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not undo this removal. Try again.',
  )

  pending.resolve(libraryResponse([other]))

  expect(await screen.findByText('Lord')).toBeVisible()
  expect(undo).toHaveFocus()
  expect(screen.queryByText('Loading learned words…')).not.toBeInTheDocument()
})

test('replaces a pending search with current results when Undo is superseded', async () => {
  const pending = Promise.withResolvers<Response>()
  const latest = buildEntry({
    identityKey: 'رَبّ',
    occurrence: '2:5:4',
    meaning: 'Lord of all',
  })

  const read = vi
    .fn<() => Promise<Response> | Response>(() => libraryResponse([latest]))
    .mockImplementationOnce(() => pending.promise)

  const { user, other } = await searchAfterRemoval({
    search: read,
    undo: buildRemovalChangedResponse,
  })

  await vi.waitFor(() => expect(read).toHaveBeenCalled())

  await user.click(screen.getByRole('button', { name: 'Undo removal' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'A newer change superseded this removal.',
  )

  pending.resolve(libraryResponse([other]))

  expect(await screen.findByText('Lord of all')).toBeVisible()
  expect(screen.queryByText('Lord')).not.toBeInTheDocument()
})

test('keeps focus in search when the restored word loads after Undo', async () => {
  const entry = buildEntry()
  const other = buildEntry({
    identityKey: 'رَبّ',
    occurrence: '1:2:3',
    meaning: 'Lord',
  })

  const refresh = Promise.withResolvers<Response>()
  const removalId = '18500000-0000-4000-8000-000000000001'
  const read = vi.fn<() => Response | Promise<Response>>(() =>
    libraryResponse([entry, other]),
  )

  mockLibrary(read, {
    occurrence: entry.occurrence,
    remove: () => {
      read.mockImplementation(() => libraryResponse([other]))

      return HttpResponse.json({ removalId })
    },
    undo: (receipt) => {
      if (receipt !== removalId) return new HttpResponse(null, { status: 400 })

      read.mockImplementation(() => refresh.promise)

      return HttpResponse.json({
        occurrence: entry.occurrence,
        learnedAt: entry.learnedAt,
      })
    },
  })

  const user = userEvent.setup()
  renderLibrary({ auth: readerAuth })

  await user.click(
    await screen.findByRole('button', {
      name: /Remove from known words: the Book/,
    }),
  )

  await user.click(await screen.findByRole('button', { name: 'Undo removal' }))
  await screen.findByText('Restored to known words.')
  const search = screen.getByRole('searchbox', { name: 'Search learned words' })
  await user.click(search)

  refresh.resolve(libraryResponse([entry, other]))

  expect(await screen.findByText('the Book')).toBeVisible()
  expect(search).toHaveFocus()
})

test('keeps the word visible until removal succeeds on retry', async () => {
  const entry = buildEntry()
  const stored = new Map([[entry.identityKey, entry]])
  const remove = vi
    .fn<() => Response>()
    .mockImplementationOnce(() => new HttpResponse(null, { status: 503 }))
    .mockImplementation(() => {
      stored.delete(entry.identityKey)

      return HttpResponse.json({ removalId: null })
    })
  mockLibrary(() => libraryResponse([...stored.values()]), {
    occurrence: entry.occurrence,
    remove,
  })
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth })

  const button = await screen.findByRole('button', {
    name: /Remove from known words/,
  })
  await user.click(button)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not remove this word. Try again.',
  )
  expect(screen.getByText(entry.identityKey)).toBeVisible()
  expect(button).toHaveFocus()

  await user.click(button)

  expect(await screen.findByText('0 learned words')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('refreshes the library when a newer change supersedes Undo removal', async () => {
  const entry = buildEntry()
  const remoteEntry = buildEntry({
    occurrence: '2:6:3',
    meaning: 'a new original meaning',
  })
  const removalId = '18500000-0000-4000-8000-000000000001'
  const stored = new Map([[entry.identityKey, entry]])
  mockLibrary(() => libraryResponse([...stored.values()]), {
    occurrence: entry.occurrence,
    remove: () => {
      stored.delete(entry.identityKey)
      return HttpResponse.json({ removalId })
    },
    undo: (receipt) => {
      if (receipt !== removalId) return new HttpResponse(null, { status: 400 })

      return buildRemovalChangedResponse()
    },
  })
  const user = userEvent.setup()
  renderLibrary({ auth: readerAuth })
  await user.click(
    await screen.findByRole('button', { name: /Remove from known words/ }),
  )
  const undo = await screen.findByRole('button', { name: 'Undo removal' })
  stored.set(remoteEntry.identityKey, remoteEntry)

  await user.click(undo)

  expect(await screen.findByText(remoteEntry.meaning ?? '')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Undo removal' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent(
    'A newer change superseded this removal.',
  )
})
