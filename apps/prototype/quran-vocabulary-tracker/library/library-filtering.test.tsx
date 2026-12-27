import { HttpResponse } from 'msw'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { readerAuth } from '../test-utils/vocabulary-learning'
import { renderLibrary } from './test-utils/render-library'
import {
  buildEntry,
  mockLibrary,
  libraryResponse,
} from '../test-utils/vocabulary-library'

test('filters the current search and Surah by grammatical type', async () => {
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
