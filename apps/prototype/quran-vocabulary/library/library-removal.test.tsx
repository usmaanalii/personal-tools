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

test('restores the removed word and returns focus to its removal button after Undo', async () => {
  const entry = buildEntry()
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
