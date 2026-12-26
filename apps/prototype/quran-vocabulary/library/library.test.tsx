import { HttpResponse, http } from 'msw'
import type {
  VocabularyLibraryEntry,
  VocabularyLibrarySearchPage,
} from '@scratch-pages/api-contracts/quran-vocabulary'
import { server } from '../../src/test-server'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import App from '../../src/app/app'
import type { ReaderAuth } from '../../src/app/reader-account'
import { createLearningClient } from '../learning-client'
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

test('offers a guest a way to keep reading from the Vocabulary welcome screen', async () => {
  renderLibrary()

  expect(
    await screen.findByRole('heading', { name: 'Keep the words you know' }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Keep reading' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-vocabulary/`,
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
  getResponse: (params: URLSearchParams) => Response | Promise<Response>,
  removal?: {
    readonly occurrence: string
    readonly remove: () => Response
    readonly undo?: (removalId: string) => Response
  },
) {
  server.use(
    http.get(learnedWordsUrl, ({ request }) =>
      request.headers.get('authorization') === 'Bearer user-session'
        ? getResponse(new URL(request.url).searchParams)
        : new HttpResponse(null, { status: 401 }),
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals`,
      async ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer user-session' &&
        removal &&
        params['occurrence'] === removal.occurrence &&
        (await request.text()) === ''
          ? removal.remove()
          : new HttpResponse(null, { status: 400 }),
    ),
    http.post(
      `${learnedWordsUrl}/:occurrence/removals/:removalId/undo`,
      async ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer user-session' &&
        removal?.undo &&
        params['occurrence'] === removal.occurrence &&
        typeof params['removalId'] === 'string' &&
        (await request.text()) === ''
          ? removal.undo(params['removalId'])
          : new HttpResponse(null, { status: 400 }),
    ),
  )
}

function libraryResponse(
  items: readonly VocabularyLibrarySearchPage['items'][number][],
  {
    all = items,
    nextCursor = null,
  }: {
    readonly all?: readonly VocabularyLibraryEntry[]
    readonly nextCursor?: string | null
  } = {},
) {
  return HttpResponse.json({
    items,
    totalLearned: all.length,
    nextCursor,
    chapters: [
      ...new Set(all.map(({ occurrence }) => Number(occurrence.split(':')[0]))),
    ].sort((a, b) => a - b),
    hasUnavailableAnnotations: false,
  })
}

test('returns the recent library page and chapter options when only a page size is supplied', async () => {
  const client = createLearningClient(
    {
      supabaseUrl: new URL(learnedWordsUrl).origin,
      supabasePublishableKey: 'test-public-key',
    },
    readerAuth.getAccountAccessToken,
  )

  const entry = buildEntry()
  mockLibrary((params) => {
    if (!params.has('sort'))
      return HttpResponse.json({
        items: [entry],
        totalLearned: 1,
        nextCursor: null,
      })

    if (params.get('sort') !== 'recent' || params.get('limit') !== '1')
      return new HttpResponse(null, { status: 400 })

    return libraryResponse([entry])
  })

  const page = await client.getLibraryPage(
    { limit: 1 },
    new AbortController().signal,
  )

  expect(page).toEqual({
    items: [entry],
    totalLearned: 1,
    chapters: [2],
    hasUnavailableAnnotations: false,
    nextCursor: null,
  })
})

test('shows the results of the selected grammatical type with the original search and Surah', async () => {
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
  const categories = {
    noun: [book],
    particle: [book],
    verb: entries.slice(1, 2),
  }
  mockLibrary((params) => {
    const type = params.get('grammar')
    if (
      params.get('q') !== 'BOOK' ||
      params.get('chapter') !== '2' ||
      (type !== 'noun' && type !== 'particle' && type !== 'verb')
    ) {
      return new HttpResponse(null, { status: 400 })
    }

    return libraryResponse(categories[type], { all: entries })
  })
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
  expect(await screen.findByText(book.meaning ?? '')).toBeVisible()
  expect(new URLSearchParams(location.search).get('grammar')).toBe('particle')
  await user.selectOptions(grammar, 'verb')
  expect(await screen.findByText('read a book')).toBeVisible()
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

test('shows missing roots and temporary annotation failures in distinct groups', async () => {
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
  mockLibrary((params) =>
    params.get('group') === 'root'
      ? libraryResponse([
          {
            ...rootWord,
            group: { key: 'root:كتب', kind: 'root', label: 'كتب', total: 1 },
          },
          { ...noRoot, group: { key: 'no-root', kind: 'no-root', total: 1 } },
          {
            ...failed,
            group: { key: 'unavailable', kind: 'unavailable', total: 1 },
          },
        ])
      : new HttpResponse(null, { status: 400 }),
  )

  renderLibrary({ auth: readerAuth, search: '?group=root' })

  const rootGroup = await screen.findByRole('list', { name: 'كتب' })
  expect(
    screen.getByRole('searchbox', { name: 'Search learned words' }),
  ).toBeEnabled()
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

test('shows the full root group count before loading its remaining members', async () => {
  const book = buildEntry()
  mockLibrary((params) => {
    if (params.get('group') !== 'root')
      return new HttpResponse(null, { status: 400 })

    return HttpResponse.json({
      items: [
        {
          ...book,
          group: { key: 'root:كتب', kind: 'root', label: 'كتب', total: 3 },
        },
      ],
      nextCursor: 'next-root-members',
      totalLearned: 3,
      chapters: [2],
      hasUnavailableAnnotations: false,
    })
  })

  renderLibrary({ auth: readerAuth, search: '?group=root' })

  const root = await screen.findByRole('region', { name: 'كتب' })
  expect(within(root).getByText('3 words', { exact: true })).toBeVisible()
  expect(within(root).getAllByRole('listitem')).toHaveLength(1)
})

test('restores an exact Arabic root filter from the URL and clears it with the other filters', async () => {
  const book = buildEntry()
  const pen = buildEntry({
    occurrence: '2:3:1',
    identityKey: 'قَلَم',
    meaning: 'a pen',
  })
  mockLibrary((params) =>
    params.get('root') === 'كتب'
      ? libraryResponse([book], { all: [book, pen] })
      : libraryResponse([book, pen]),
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
  expect(await screen.findByText('a pen')).toBeVisible()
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

test('opens Quran.com results from a QUL link that fails to load', async () => {
  const word = buildEntry()
  mockLibrary((params) => {
    if (params.get('matching') === 'qul')
      return new HttpResponse(null, { status: 503 })

    if (params.get('q') === 'Book') return libraryResponse([word])

    return new HttpResponse(null, { status: 400 })
  })
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth, search: '?q=Book&matching=qul' })

  await user.click(
    await screen.findByRole('button', { name: 'Use Quran.com spelling' }),
  )

  expect(await screen.findByText(word.meaning ?? '')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(new URLSearchParams(location.search).has('matching')).toBe(false)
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
  mockLibrary((params) =>
    params.get('q') === 'كتب'
      ? libraryResponse(entries.slice(1, 3), { all: entries })
      : new HttpResponse(null, { status: 400 }),
  )

  renderLibrary({
    auth: readerAuth,
    search: `?${new URLSearchParams({ q: 'كتب' })}`,
  })

  expect(
    await screen.findByRole('searchbox', { name: 'Search learned words' }),
  ).toHaveValue('كتب')
  expect(await screen.findByText('he wrote')).toBeVisible()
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
  mockLibrary((params) =>
    params.get('q') === 'BoOk' &&
    params.get('sort') === 'oldest' &&
    params.get('chapter') === '2'
      ? libraryResponse(entries.slice(0, 2).reverse(), { all: entries })
      : new HttpResponse(null, { status: 400 }),
  )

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
  mockLibrary((params) => {
    if (params.get('q')) return libraryResponse([], { all: entries })
    if (params.get('group') !== 'chapter') return libraryResponse(entries)
    if (params.get('sort') !== 'arabic')
      return new HttpResponse(null, { status: 400 })

    const group = {
      key: 'chapter:2',
      kind: 'chapter',
      chapter: 2,
      total: 2,
    } as const
    const ordered = entries
      .slice(0, 2)
      .reverse()
      .map((entry) => ({ ...entry, group }))

    return libraryResponse(ordered, { all: entries })
  })
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth, search: '?sort=unknown&surah=115' })

  await screen.findByText('the Book')
  await user.click(screen.getByText('Sort and filter'))
  await user.selectOptions(screen.getByLabelText('Sort by'), 'arabic')
  await user.click(screen.getByRole('button', { name: 'By surah' }))

  expect(
    screen.getByRole('button', { name: 'By surah', pressed: true }),
  ).toBeVisible()
  const group = await screen.findByRole('list', { name: 'البقرة' })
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
    await screen.findByText('No words match your search or filters.'),
  ).toBeVisible()
  await user.click(
    screen.getByRole('button', { name: 'Reset search and filters' }),
  )
  expect(await screen.findByText('praise')).toBeVisible()
  expect(window.location.search).toBe('')
})

test('resets filters from the collapsed panel and returns focus to search', async () => {
  const entry = buildEntry()
  mockLibrary((params) =>
    libraryResponse(params.get('q') ? [] : [entry], { all: [entry] }),
  )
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
  expect(await screen.findByText('the Book')).toBeVisible()
  expect(location.search).toBe('')
})

test('focuses the labelled Undo removal icon and restores the learned entry on activation', async () => {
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

test('offers Home and a Profile link back to the current library search in the page menu', async () => {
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

test('shows the original Surah selected in the URL even when it has no learned entries', async () => {
  const entry = buildEntry()
  mockLibrary((params) =>
    params.get('chapter') === '1'
      ? libraryResponse([], { all: [entry] })
      : new HttpResponse(null, { status: 400 }),
  )
  const user = userEvent.setup()

  renderLibrary({ auth: readerAuth, search: '?surah=1' })

  expect(
    await screen.findByText('No words match your search or filters.'),
  ).toBeVisible()
  await user.click(screen.getByText('Sort and filter (active)'))
  expect(screen.getByLabelText('Original Surah')).toHaveDisplayValue('الفاتحة')
})

test('shows the global count and loads the next library page on request', async () => {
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

test('switching Grammar matching replaces the loaded results from page one', async () => {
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

test('switching back before a request finishes keeps old pages out of the results', async () => {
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
  'cancels the prior account’s continuation on %s',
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
