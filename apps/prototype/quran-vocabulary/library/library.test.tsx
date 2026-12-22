import { HttpResponse, http } from 'msw'
import type { VocabularyLibraryEntry } from '@scratch-pages/api-contracts/quran-vocabulary'
import { server } from '../../src/test-server'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WordGrammar } from '@scratch-pages/api-contracts/quran-reading'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import App from '../../src/app/app'
import type { ReaderAuth } from '../../src/app/reader-account'
import {
  mockVocabularyPage,
  readerAuth,
  learnedWordsUrl,
  buildRemovalChangedResponse,
  buildSwitchableReaderAuth,
} from '../test-utils/vocabulary-learning'

const libraryPath = `${import.meta.env.BASE_URL}quran-vocabulary/library/`

function renderLibrary({
  auth,
  search = '',
}: {
  auth?: ReaderAuth
  search?: string
} = {}) {
  mockVocabularyPage({ meanings: {} })
  window.history.replaceState({}, '', libraryPath + search)

  return render(<App {...(auth && { auth })} />)
}

afterEach(() => window.history.replaceState({}, '', '/'))

test('offers guests a sign-in link that returns to their vocabulary library', async () => {
  renderLibrary()

  const signIn = await screen.findByRole('link', {
    name: 'Sign in to view learned words',
  })

  expect(signIn).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}sign-in/?${new URLSearchParams({ returnTo: libraryPath })}`,
  )
})

function buildEntry(
  overrides: Partial<VocabularyLibraryEntry> = {},
): VocabularyLibraryEntry {
  return {
    identityKey: 'كِتَاب',
    occurrence: '2:2:2',
    learnedAt: '2026-12-20T14:30:00Z',
    meaning: 'the Book',
    ...overrides,
  }
}

function mockLibrary(
  getResponse: () => Response,
  removal?: {
    readonly occurrence: string
    readonly remove: () => Response
    readonly undo?: (removalId: string) => Response
  },
) {
  server.use(
    http.get(learnedWordsUrl, ({ request }) =>
      request.headers.get('authorization') === 'Bearer user-session'
        ? getResponse()
        : new HttpResponse(null, { status: 401 }),
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals`,
      async ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer user-session' &&
        removal &&
        params.occurrence === removal.occurrence &&
        (await request.text()) === ''
          ? removal.remove()
          : new HttpResponse(null, { status: 400 }),
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals/:removalId/undo`,
      async ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer user-session' &&
        removal?.undo &&
        params.occurrence === removal.occurrence &&
        typeof params.removalId === 'string' &&
        (await request.text()) === ''
          ? removal.undo(params.removalId)
          : new HttpResponse(null, { status: 400 }),
    ),
  )
}

function libraryResponse(items: readonly VocabularyLibraryEntry[]) {
  return HttpResponse.json({
    items,
    totalLearned: items.length,
    nextCursor: null,
  })
}

function mockGrammar(
  grammarFor: (occurrence: string) => WordGrammar | Promise<WordGrammar>,
) {
  server.use(
    http.get(
      'https://vocabulary.example/functions/v1/quran-reader/v3/chapters/:chapter/verses/:verse/words/:position',
      async ({ request, params }) => {
        const query = new URL(request.url).searchParams
        const chapter = Number(params.chapter)
        const verse = Number(params.verse)
        const position = Number(params.position)

        if (query.get('include') !== 'grammar')
          return new HttpResponse(null, { status: 400 })

        return HttpResponse.json({
          word: {
            chapter,
            verse,
            position,
            arabic: 'كِتَاب',
            transliteration: null,
          },
          translation: {
            status: 'missing',
            source: 'Quran Foundation',
            language: 'en',
          },
          grammar: {
            source: 'Quranic Arabic Corpus 0.4',
            result: await grammarFor(`${chapter}:${verse}:${position}`),
          },
        })
      },
    ),
  )
}

function buildGrammar(...partsOfSpeech: string[]): WordGrammar {
  return {
    status: 'available',
    segments: partsOfSpeech.map((partOfSpeech) => ({
      kind: 'stem',
      arabic: 'كِتَاب',
      partOfSpeech,
      root: 'كتب',
      lemma: 'كِتَاب',
      features: [],
    })),
  }
}

test('combines the URL grammar filter with search and original Surah and keeps a word in each annotated type', async () => {
  const book = buildEntry()
  const entries = [
    book,
    buildEntry({
      occurrence: '2:3:1',
      identityKey: 'قَرَأَ',
      meaning: 'read a book',
    }),
    buildEntry({
      occurrence: '1:1:1',
      identityKey: 'حَمْد',
      meaning: 'a book elsewhere',
    }),
    buildEntry({ occurrence: '2:4:1', identityKey: 'قَلَم', meaning: 'a pen' }),
  ]
  mockLibrary(() => libraryResponse(entries))
  mockGrammar((occurrence) =>
    occurrence === book.occurrence
      ? buildGrammar('Noun', 'Negative particle')
      : occurrence === '2:3:1'
        ? buildGrammar('Verb')
        : buildGrammar('Noun'),
  )
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth, search: '?q=BOOK&surah=2&grammar=noun' })

  await user.click(await screen.findByText('Sort and filter (active)'))
  const grammar = screen.getByRole('combobox', { name: 'Grammatical type' })
  expect(grammar).toHaveValue('noun')
  await vi.waitFor(() => {
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText(book.meaning ?? '')).toBeVisible()
  })
  await user.selectOptions(grammar, 'particle')
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByText(book.meaning ?? '')).toBeVisible()
  expect(new URLSearchParams(location.search).get('grammar')).toBe('particle')
  await user.selectOptions(grammar, 'verb')
  expect(screen.getByText('read a book')).toBeVisible()
  expect(screen.queryByText(book.meaning ?? '')).not.toBeInTheDocument()
})

test('shows one learned entry with its Arabic and contextual English meaning', async () => {
  const entry = buildEntry()
  mockLibrary(() => libraryResponse([entry]))

  renderLibrary({ auth: readerAuth })

  expect(await screen.findByText('1 learned word')).toBeVisible()
  expect(screen.getAllByText(entry.identityKey)).toHaveLength(1)
  expect(screen.getByText('the Book')).toBeVisible()
})

test('shows searchable words while grammar loads and gives missing roots and temporary failures different groups', async () => {
  const rootWord = buildEntry()
  const noRoot = buildEntry({
    occurrence: '2:3:1',
    identityKey: 'لا',
    meaning: 'no',
  })
  const failed = buildEntry({
    occurrence: '2:4:1',
    identityKey: 'قَلَم',
    meaning: 'a pen',
  })
  const pending = Promise.withResolvers<WordGrammar>()
  mockLibrary(() => libraryResponse([rootWord, noRoot, failed]))
  mockGrammar((occurrence) => {
    if (occurrence === rootWord.occurrence) return pending.promise
    if (occurrence === noRoot.occurrence) return { status: 'unavailable' }

    return { status: 'temporarily_unavailable' }
  })

  renderLibrary({ auth: readerAuth, search: '?group=root' })

  expect(
    await screen.findByText('Loading linguistic annotations…'),
  ).toBeVisible()
  expect(
    screen.getByRole('searchbox', { name: 'Search learned words' }),
  ).toBeEnabled()
  expect(screen.getByText('a pen')).toBeVisible()
  pending.resolve(buildGrammar('Noun'))
  const rootGroup = await screen.findByRole('list', { name: 'كتب' })
  expect(within(rootGroup).getByText('the Book')).toBeVisible()
  expect(
    within(screen.getByRole('list', { name: 'No verified root' })).getByText(
      'no',
    ),
  ).toBeVisible()
  expect(
    within(
      screen.getByRole('list', { name: 'Annotations temporarily unavailable' }),
    ).getByText('a pen'),
  ).toBeVisible()
})

test('shows each root group’s word count', async () => {
  const book = buildEntry()
  const pen = buildEntry({
    occurrence: '2:3:1',
    identityKey: 'قَلَم',
    meaning: 'a pen',
  })
  mockLibrary(() => libraryResponse([book, pen]))
  mockGrammar((occurrence) =>
    occurrence === book.occurrence
      ? buildGrammar('Noun')
      : { status: 'unavailable' },
  )

  renderLibrary({ auth: readerAuth, search: '?group=root' })

  const root = await screen.findByRole('region', { name: 'كتب' })
  expect(within(root).getByText('1 word', { exact: true })).toBeVisible()
})

test('restores an exact Arabic root filter from the URL and clears it with the other filters', async () => {
  const book = buildEntry()
  const pen = buildEntry({
    occurrence: '2:3:1',
    identityKey: 'قَلَم',
    meaning: 'a pen',
  })
  mockLibrary(() => libraryResponse([book, pen]))
  mockGrammar((occurrence) =>
    occurrence === book.occurrence
      ? buildGrammar('Noun')
      : { status: 'unavailable' },
  )
  const user = userEvent.setup()

  renderLibrary({
    auth: readerAuth,
    search: `?${new URLSearchParams({ root: 'كتب' })}`,
  })

  await user.click(await screen.findByText('Sort and filter (active)'))
  expect(screen.getByRole('textbox', { name: 'Arabic root' })).toHaveValue(
    'كتب',
  )
  await vi.waitFor(() =>
    expect(screen.queryByText('a pen')).not.toBeInTheDocument(),
  )
  expect(screen.getByText('the Book')).toBeVisible()
  await user.click(
    screen.getByRole('button', { name: 'Reset search and filters' }),
  )
  expect(screen.getByText('a pen')).toBeVisible()
  expect(new URLSearchParams(location.search).has('root')).toBe(false)
})

test('keeps invalid root input visible with format guidance and leaves the root filter inactive', async () => {
  mockLibrary(() => libraryResponse([buildEntry()]))
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth })
  await user.click(await screen.findByText('Sort and filter'))
  const root = screen.getByRole('textbox', { name: 'Arabic root' })
  await user.type(root, 'kataba')

  expect(root).toHaveValue('kataba')
  expect(root).toHaveAccessibleName('Arabic root')
  expect(root).toHaveAttribute('aria-invalid', 'true')
  expect(root).toHaveAccessibleDescription('Enter an Arabic root such as كتب.')
  expect(new URLSearchParams(location.search).has('root')).toBe(false)
  expect(screen.getByText('the Book')).toBeVisible()
})

test('retries retrieval after the library fails to load', async () => {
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

test('shows how to learn the first word when the library is empty', async () => {
  mockLibrary(() => libraryResponse([]))

  renderLibrary({ auth: readerAuth })

  expect(
    await screen.findByText(
      'No learned words yet. In the reader, open a word and choose Mark as known.',
    ),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Back to reader' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary/`,
  )
})

test('restores Arabic search from the URL and matches diacritised forms as separate entries', async () => {
  const entries = [
    buildEntry(),
    buildEntry({
      identityKey: 'كَتَبَ',
      occurrence: '2:3:1',
      meaning: 'he wrote',
    }),
    buildEntry({ identityKey: 'كُتُب', occurrence: '2:4:2', meaning: 'books' }),
    buildEntry({
      identityKey: 'عِلْم',
      occurrence: '2:4:1',
      meaning: 'knowledge',
    }),
  ]
  mockLibrary(() => libraryResponse(entries))

  renderLibrary({
    auth: readerAuth,
    search: `?${new URLSearchParams({ q: 'كتب' })}`,
  })

  expect(
    await screen.findByRole('searchbox', { name: 'Search learned words' }),
  ).toHaveValue('كتب')
  expect(screen.getByText('he wrote')).toBeVisible()
  expect(screen.getByText('books')).toBeVisible()
  expect(screen.queryByText('the Book')).not.toBeInTheDocument()
  expect(screen.getByText('4 learned words')).toBeVisible()
})

test('combines case-insensitive English search, oldest first and an original Surah from the URL', async () => {
  const entries = [
    buildEntry({ meaning: 'the Book of guidance' }),
    buildEntry({
      identityKey: 'صَبْر',
      occurrence: '2:3:1',
      meaning: 'a BOOK',
      learnedAt: '2026-12-19T14:30:00Z',
    }),
    buildEntry({
      identityKey: 'عِلْم',
      occurrence: '1:1:1',
      meaning: 'a book from another Surah',
    }),
    buildEntry({ identityKey: 'سَلَام', occurrence: '2:4:1', meaning: 'peace' }),
  ]
  mockLibrary(() => libraryResponse(entries))

  renderLibrary({ auth: readerAuth, search: '?q=BoOk&sort=oldest&surah=2' })

  expect(await screen.findByText('a BOOK')).toBeVisible()
  expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(
    [
      expect.stringContaining('a BOOK'),
      expect.stringContaining('the Book of guidance'),
    ],
  )
  expect(
    screen.getByRole('searchbox', { name: 'Search learned words' }),
  ).toHaveValue('BoOk')
})

test('groups Arabic-sorted results by original Surah and clears a search with no matches', async () => {
  const entries = [
    buildEntry({ identityKey: 'كِتَاب', meaning: 'the Book' }),
    buildEntry({
      identityKey: 'بَاب',
      occurrence: '2:4:1',
      meaning: 'door',
      learnedAt: '2026-12-19T14:30:00Z',
    }),
    buildEntry({ identityKey: 'حَمْد', occurrence: '1:2:1', meaning: 'praise' }),
  ]
  mockLibrary(() => libraryResponse(entries))
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth, search: '?sort=unknown&surah=115' })

  await screen.findByText('the Book')
  await user.click(screen.getByText('Sort and filter'))
  await user.selectOptions(screen.getByLabelText('Sort by'), 'arabic')
  await user.click(screen.getByRole('button', { name: 'By surah' }))

  expect(
    screen.getByRole('button', { name: 'By surah', pressed: true }),
  ).toBeVisible()
  const group = screen.getByRole('list', { name: 'البقرة' })
  expect(
    within(group)
      .getAllByRole('listitem')
      .map((row) => row.textContent),
  ).toEqual([
    expect.stringContaining('door'),
    expect.stringContaining('the Book'),
  ])

  const params = new URLSearchParams(window.location.search)
  expect(params.get('sort')).toBe('arabic')
  expect(params.get('group')).toBe('surah')

  await user.type(
    screen.getByRole('searchbox', { name: 'Search learned words' }),
    'nomatch',
  )
  expect(
    screen.getByText('No words match your search or filters.'),
  ).toBeVisible()
  await user.click(
    screen.getByRole('button', { name: 'Reset search and filters' }),
  )
  expect(screen.getByText('praise')).toBeVisible()
  expect(window.location.search).toBe('')
})

test('resets filters from the collapsed panel and returns focus to search', async () => {
  mockLibrary(() => libraryResponse([buildEntry()]))
  const user = userEvent.setup()

  renderLibrary({
    auth: readerAuth,
    search: '?q=other&sort=oldest&group=surah&surah=1',
  })
  const reset = await screen.findByRole('button', {
    name: 'Reset search and filters',
  })
  expect(
    screen.getByText('Sort and filter (active)').closest('details'),
  ).toHaveProperty('open', false)
  await user.click(reset)

  const search = screen.getByRole('searchbox', { name: 'Search learned words' })
  expect(search).toHaveFocus()
  expect(search).toHaveValue('')
  expect(screen.getByText('the Book')).toBeVisible()
  expect(location.search).toBe('')
})

test('removes a learned entry after confirmation and restores it with Undo removal', async () => {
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
  expect(undo).toHaveFocus()
  expect(screen.getByText('0 learned words')).toBeVisible()
  expect(screen.queryByText(entry.identityKey)).not.toBeInTheDocument()

  await user.click(undo)

  expect(await screen.findByText('the Book')).toBeVisible()
  expect(screen.getByText('1 learned word')).toBeVisible()
  expect(
    screen.getByRole('button', { name: /Remove from known words/ }),
  ).toHaveFocus()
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
    `${import.meta.env.BASE_URL}quran-vocabulary/?${new URLSearchParams({
      page: '3',
      view: 'word',
      word: entry.occurrence,
      origin: '1',
    })}`,
  )
})

test('keeps the entry and offers another removal attempt when saving fails', async () => {
  const entry = buildEntry()
  const remove = vi
    .fn<() => Response>()
    .mockImplementationOnce(() => new HttpResponse(null, { status: 503 }))
    .mockImplementation(() => HttpResponse.json({ removalId: null }))
  mockLibrary(() => libraryResponse([entry]), {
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

test('updates the library when returning from a reader visit that learned a word', async () => {
  const entry = buildEntry()
  const stored = new Map<string, VocabularyLibraryEntry>()
  mockLibrary(() => libraryResponse([...stored.values()]))
  renderLibrary({ auth: readerAuth })
  await screen.findByText('0 learned words')
  stored.set(entry.identityKey, entry)

  fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))

  expect(await screen.findByText('the Book')).toBeVisible()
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

test('shows the original Surah selected in the URL even when it has no learned entries', async () => {
  mockLibrary(() => libraryResponse([buildEntry()]))
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth, search: '?surah=1' })

  expect(
    await screen.findByText('No words match your search or filters.'),
  ).toBeVisible()
  await user.click(screen.getByText('Sort and filter (active)'))
  expect(screen.getByLabelText('Original Surah')).toHaveDisplayValue('الفاتحة')
})

test('shows the complete library across pages and counts each learned identity once', async () => {
  const book = buildEntry()
  const door = buildEntry({
    identityKey: 'بَاب',
    occurrence: '2:58:10',
    meaning: 'door',
  })
  const cursor = 'continue-from-book'
  server.use(
    http.get(learnedWordsUrl, ({ request }) => {
      const next = new URL(request.url).searchParams.get('cursor')

      return HttpResponse.json(
        next === cursor
          ? { items: [book, door], totalLearned: 2, nextCursor: null }
          : { items: [book], totalLearned: 2, nextCursor: cursor },
      )
    }),
  )

  renderLibrary({ auth: readerAuth })

  expect(await screen.findByText('the Book')).toBeVisible()
  expect(screen.getByText('door')).toBeVisible()
  expect(screen.getByText('2 learned words')).toBeVisible()
})

test('cancels the prior account’s continuation when the library switches accounts', async () => {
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

      return HttpResponse.json({
        items: [previous],
        totalLearned: 1,
        nextCursor: 'next',
      })
    }),
  )
  renderLibrary({ auth })
  const continuationSignal = await continuationStarted.promise

  act(switchAccount)

  expect(continuationSignal.aborted).toBe(true)
  expect(await screen.findByText(current.meaning ?? '')).toBeVisible()
  expect(screen.queryByText(previous.meaning ?? '')).toBeNull()
})
