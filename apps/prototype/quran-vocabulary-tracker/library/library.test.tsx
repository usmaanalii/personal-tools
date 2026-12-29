import { HttpResponse } from 'msw'
import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, onTestFinished, test, vi } from 'vitest'
import App from '../../src/app/app'
import { readerAuth } from '../test-utils/vocabulary-learning'
import { libraryPath, renderLibrary } from './test-utils/render-library'
import {
  buildEntry,
  mockLibrary,
  libraryResponse,
} from '../test-utils/vocabulary-library'

test('shows search and a loading status before the first learned word arrives', async () => {
  const first = buildEntry()
  const response = Promise.withResolvers<Response>()
  onTestFinished(() => response.resolve(libraryResponse([first])))
  mockLibrary(() => response.promise)

  renderLibrary({ auth: readerAuth })

  expect(
    await screen.findByRole('searchbox', { name: 'Search learned words' }),
  ).toBeVisible()
  expect(screen.getByText('Loading learned words…')).toBeVisible()
  expect(screen.queryByText('0 learned words')).not.toBeInTheDocument()
  response.resolve(libraryResponse([first]))
  expect(await screen.findByText('the Book')).toBeVisible()
})

test('offers guests a sign-in link that returns to their vocabulary library', async () => {
  renderLibrary()

  const signIn = await screen.findByRole('link', {
    name: 'Sign in',
  })

  expect(signIn).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}sign-in/?${new URLSearchParams({ returnTo: libraryPath })}`,
  )
})

test('links guests back to reading from the Vocabulary welcome screen', async () => {
  renderLibrary()

  expect(
    await screen.findByRole('heading', { name: 'Keep the words you know' }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Keep reading' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/`,
  )
})

test('shows one learned entry with its Arabic and contextual English meaning', async () => {
  const entry = buildEntry()
  mockLibrary(() => libraryResponse([entry]))

  renderLibrary({ auth: readerAuth })

  expect(await screen.findByText('1 learned word')).toBeVisible()
  expect(screen.getAllByText(entry.identityKey)).toHaveLength(1)
  expect(screen.getByText('the Book')).toBeVisible()
})

test('shows learned words after retrying a failed library load', async () => {
  const entry = buildEntry()
  const response = vi
    .fn<() => Response>()
    .mockImplementationOnce(() => new HttpResponse(null, { status: 503 }))
    .mockImplementation(() => libraryResponse([entry]))
  mockLibrary(response)
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth })

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load learned words',
  )
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('the Book')).toBeVisible()
})

test('shows default results and omits Grammar matching on old printed spelling links', async () => {
  const word = buildEntry()
  mockLibrary((params) => {
    if (params.get('matching') === 'qul')
      return new HttpResponse(null, { status: 503 })

    if (params.get('q') === 'Book') return libraryResponse([word])

    return new HttpResponse(null, { status: 400 })
  })

  const user = userEvent.setup()
  renderLibrary({ auth: readerAuth, search: '?q=Book&matching=qul' })

  expect(await screen.findByText('the Book')).toBeVisible()

  await user.click(screen.getByText('Sort and filter'))

  expect(
    screen.getByRole('combobox', { name: 'Grammatical type' }),
  ).toBeVisible()
  expect(screen.getByRole('textbox', { name: 'Arabic root' })).toBeVisible()
  expect(
    screen.queryByRole('combobox', { name: 'Grammar matching' }),
  ).not.toBeInTheDocument()
})

test('shows how to learn the first word when the library is empty', async () => {
  mockLibrary(() => libraryResponse([]))

  renderLibrary({ auth: readerAuth })

  expect(
    await screen.findByText(
      'No learned words yet. In the reader, open a word and choose Mark as known.',
    ),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Read' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/`,
  )
})

test('links a learned word to its original QUL page and word details', async () => {
  const entry = buildEntry({ occurrence: '2:6:3' })
  mockLibrary(() => libraryResponse([entry]))

  renderLibrary({ auth: readerAuth })

  const origin = await screen.findByRole('link', {
    name: 'Original word at 2:6, page 3',
  })
  expect(origin).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary-tracker/?${new URLSearchParams(
      {
        page: '3',
        view: 'word',
        word: entry.occurrence,
        origin: '1',
      },
    )}`,
  )
})

test('shows a newly learned word when browser history restores the library', async () => {
  const entry = buildEntry()
  const stored = new Map<string, VocabularyLibraryEntry>()
  mockLibrary(() => libraryResponse([...stored.values()]))
  renderLibrary({ auth: readerAuth })
  await screen.findByText('0 learned words')
  stored.set(entry.identityKey, entry)

  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))

  expect(await screen.findByText('the Book')).toBeVisible()
})

test('links home and preserves the library search in the Profile link', async () => {
  const user = userEvent.setup()
  mockLibrary(() => libraryResponse([buildEntry()]))
  renderLibrary({ auth: readerAuth })
  const search = await screen.findByRole('searchbox', {
    name: 'Search learned words',
  })

  await user.type(search, 'book')
  await user.click(screen.getByRole('button', { name: 'Page menu' }))

  expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
    'href',
    import.meta.env.BASE_URL,
  )
  const params = new URLSearchParams({ returnTo: `${libraryPath}?q=book` })
  expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}profile/?${params}`,
  )
})

test('returns from the account screen to the selected library filters', async () => {
  const returnTo = `${libraryPath}?q=book&surah=2&sort=oldest&extra=ignored`
  window.history.replaceState(
    {},
    '',
    `${import.meta.env.BASE_URL}sign-in/?${new URLSearchParams({ returnTo })}`,
  )

  render(<App />)

  expect(
    screen.getByRole('link', { name: 'Return to learned vocabulary' }),
  ).toHaveAttribute('href', `${libraryPath}?q=book&surah=2&sort=oldest`)
})

test('keeps confirmed entries visible when refreshing the library fails', async () => {
  const entry = buildEntry()
  const response = vi
    .fn<() => Response>()
    .mockImplementationOnce(() => libraryResponse([entry]))
    .mockImplementation(() => new HttpResponse(null, { status: 503 }))
  mockLibrary(response)
  renderLibrary({ auth: readerAuth })
  await screen.findByText('the Book')

  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load learned words.',
  )
  expect(screen.getByText('the Book')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('links a learned word at 5:77 to page 120 for a 1421H account', async () => {
  const entry = buildEntry({ occurrence: '5:77:1' })
  mockLibrary(() => libraryResponse([entry]))

  renderLibrary({
    auth: {
      ...readerAuth,
      reading: {
        load: async () => ({ edition: 'qul-1421h', layout: 'strict' }),
        save: async () => {},
      },
    },
  })

  const origin = await screen.findByRole('link', {
    name: 'Original word at 5:77, page 120',
  })

  expect(origin).toHaveAttribute('href', expect.stringContaining('page=120&'))
})
