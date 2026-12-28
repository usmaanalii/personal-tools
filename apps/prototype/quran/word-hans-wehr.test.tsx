import { act, screen, within } from '@testing-library/react'
import { buildSwitchableReaderAuth } from '../quran-vocabulary-tracker/test-utils/vocabulary-learning'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import { server } from '../src/test-server'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import {
  buildDictionaries,
  occurrence,
} from './test-utils/occurrence-dictionaries'
import { renderWords } from './test-utils/render-word-study'
import type { HansWehrEntry } from './hans-wehr-data'

const path = '*/__hans-wehr'

afterEach(() => window.history.pushState({}, '', '/'))

async function openHansWehr(...verseWords: QuranWord[]) {
  const { user, word } = await renderWords({ verseWords })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Hans Wehr' }))

  return user
}

function buildVerifiedStem() {
  const grammar = buildGrammarFixture()

  if (grammar.status !== 'available')
    throw new Error('Expected verified grammar')

  const stem = grammar.segments.find((segment) => segment.kind === 'stem')

  if (!stem) throw new Error('Expected a stem')

  return stem
}

function enableInlineDictionary() {
  vi.stubEnv('VITE_HANS_WEHR', 'local')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })
}

function buildEntry(overrides: Partial<HansWehrEntry> = {}): HansWehrEntry {
  return {
    id: 1,
    word: 'اسم',
    definition: 'ism · name',
    match: 'headword',
    ...overrides,
  }
}

it('shows the full headword and related root entries inline for بِسْمِ', async () => {
  enableInlineDictionary()
  const name = buildEntry()
  const related = buildEntry({
    id: 2,
    word: 'سمو',
    definition: 'height',
    match: 'root',
  })

  server.use(
    http.get(path, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (params.get('root') !== 'سمو' || params.get('lemma') !== 'ٱسْم')
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json([name, related])
    }),
  )

  await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))

  const panel = within(screen.getByRole('tabpanel', { name: 'Hans Wehr' }))
  const first = await panel.findByRole('article', { name: name.word })
  expect(first).toBeVisible()
  expect(first).toHaveTextContent('Headword match')
  expect(first).toHaveTextContent(name.definition)
  const second = panel.getByRole('article', { name: related.word })
  expect(second).toBeVisible()
  expect(second).toHaveTextContent('Related to root')
  expect(second).toHaveTextContent(related.definition)
  expect(panel.queryByTitle(/Arabic Almanac/)).not.toBeInTheDocument()
})

it('shows private matches only for the owning session and keeps the scan after switching accounts', async () => {
  const { auth, switchAccount } = buildSwitchableReaderAuth()
  const entry = buildEntry()
  const endpoint = '*/rest/v1/rpc/quran_reader_hans_wehr_lookup'
  const nextAccount = Promise.withResolvers<void>()
  server.use(
    http.post(endpoint, async ({ request }) => {
      const token = request.headers.get('authorization')

      if (token === 'Bearer second-session') {
        nextAccount.resolve()
        return HttpResponse.json(null)
      }

      expect(token).toBe('Bearer first-session')
      expect(await request.json()).toEqual({ lemma: 'اسم', root: 'سمو' })
      return HttpResponse.json([entry])
    }),
  )

  const { user, word } = await renderWords({
    auth,
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Hans Wehr' }))

  expect(await screen.findByText(entry.definition)).toBeVisible()

  act(switchAccount)
  await nextAccount.promise

  expect(screen.queryByText(entry.definition)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Show.*سمو/ })).toBeVisible()
})

it('opens the scan alongside the inline headword without replacing it', async () => {
  enableInlineDictionary()
  server.use(http.get(path, () => HttpResponse.json([buildEntry()])))
  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))
  const entry = await screen.findByRole('article', { name: 'اسم' })

  await user.click(screen.getByRole('button', { name: /Show.*سمو/ }))

  expect(screen.getByTitle('Hans Wehr on Arabic Almanac · سمو')).toBeVisible()
  expect(entry).toBeVisible()
})

it('expands a long Hans Wehr definition and restores the shorter text', async () => {
  enableInlineDictionary()
  const opening = 'A definition for a name. '
  const ending = 'Final example.'
  const definition = opening.repeat(16) + ending
  const entry = buildEntry({ id: 3, word: 'سمو', definition, match: 'root' })
  server.use(http.get(path, () => HttpResponse.json([entry])))

  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))
  const article = await screen.findByRole('article', { name: entry.word })
  expect(article).toHaveTextContent(opening)
  expect(article).not.toHaveTextContent(ending)

  await user.click(
    within(article).getByRole('button', { name: /Read full entry/ }),
  )

  expect(article).toHaveTextContent(definition)

  await user.click(
    within(article).getByRole('button', { name: /Show shorter entry/ }),
  )

  expect(article).not.toHaveTextContent(ending)
  expect(
    within(article).getByRole('button', { name: /Read full entry/ }),
  ).toHaveFocus()
})

it('shows a shared entry once as a headword when another stem also matches its root', async () => {
  enableInlineDictionary()
  const stem = buildVerifiedStem()
  const word = buildWord({
    grammar: {
      status: 'available',
      segments: [stem, { ...stem, lemma: 'سَمَاء' }],
    },
  })

  const sky = buildEntry({ id: 5, word: 'سماء', definition: 'sky' })
  const name = buildEntry()
  server.use(
    http.get(path, ({ request }) => {
      const lemma = new URL(request.url).searchParams.get('lemma')

      if (lemma === 'ٱسْم')
        return HttpResponse.json([name, { ...sky, match: 'root' }])
      if (lemma === 'سَمَاء') return HttpResponse.json([sky])

      return new HttpResponse(null, { status: 404 })
    }),
  )

  await openHansWehr(word)

  expect(await screen.findByRole('article', { name: name.word })).toBeVisible()
  expect(
    await screen.findByText(`Headword match · Entry ${sky.id}`),
  ).toBeVisible()
  expect(screen.getByRole('article', { name: sky.word })).toHaveTextContent(
    sky.definition,
  )
})

it('shows a missing entry only after Hans Wehr finishes looking up the word', async () => {
  enableInlineDictionary()
  const lookup = Promise.withResolvers<void>()
  onTestFinished(() => lookup.resolve())

  server.use(
    http.get(path, async () => {
      await lookup.promise

      return HttpResponse.json([])
    }),
  )

  await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))

  const missing = 'No matching Hans Wehr entry for this word.'
  expect(await screen.findByText('Looking up Hans Wehr…')).toBeVisible()
  expect(screen.queryByText(missing)).not.toBeInTheDocument()

  lookup.resolve()

  expect(await screen.findByText(missing)).toBeVisible()
  expect(screen.queryByText('Looking up Hans Wehr…')).not.toBeInTheDocument()
})

it('keeps the first stem visible while retrying only the failed Hans Wehr lookup', async () => {
  enableInlineDictionary()
  const stem = buildVerifiedStem()
  const word = buildWord({
    grammar: {
      status: 'available',
      segments: [stem, { ...stem, root: 'كتب', lemma: 'كِتَٰب' }],
    },
  })

  const name = buildEntry()
  const book = buildEntry({ id: 2, word: 'كتاب', definition: 'book' })
  server.use(
    http.get(path, ({ request }) => {
      if (new URL(request.url).searchParams.get('root') === 'سمو')
        return HttpResponse.json([name])

      return new HttpResponse(null, { status: 503 })
    }),
  )

  const user = await openHansWehr(word)
  const retry = await screen.findByRole('button', { name: 'Retry Hans Wehr' })
  expect(await screen.findByRole('article', { name: name.word })).toBeVisible()
  expect(screen.getByText('Hans Wehr temporarily unavailable.')).toBeVisible()

  server.use(
    http.get(path, ({ request }) => {
      if (new URL(request.url).searchParams.get('root') === 'كتب')
        return HttpResponse.json([book])

      return new HttpResponse(null, { status: 503 })
    }),
  )

  await user.click(retry)

  expect(await screen.findByRole('article', { name: book.word })).toBeVisible()
  expect(screen.getByRole('article', { name: name.word })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Retry Hans Wehr' }),
  ).not.toBeInTheDocument()
})

it('links بِسْمِ to its verified root سمو in Hans Wehr on Arabic Almanac', async () => {
  server.use(http.get(occurrence, () => HttpResponse.json(buildDictionaries())))

  await openHansWehr(buildWord())

  const link = await screen.findByRole('link', { name: /سمو.*new tab/ })
  expect(link).toBeVisible()
  expect(link).toHaveAttribute('href', 'https://ejtaal.net/aa/#bwq=smw')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(screen.getByText(/Modern Written Arabic/)).toBeVisible()
})

it('embeds the Arabic Almanac lookup for سمو only while expanded', async () => {
  const title = 'Hans Wehr on Arabic Almanac · سمو'
  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))
  const show = await screen.findByRole('button', { name: /Show.*سمو/ })

  expect(screen.queryByTitle(title)).not.toBeInTheDocument()

  await user.click(show)

  const hostedReader = screen.getByTitle(title)
  expect(hostedReader).toBeVisible()
  expect(hostedReader).toHaveAttribute('src', 'https://ejtaal.net/aa/#bwq=smw')
  expect(hostedReader).toHaveAttribute('referrerpolicy', 'no-referrer')
  expect(hostedReader).toHaveAttribute(
    'sandbox',
    'allow-scripts allow-same-origin',
  )

  await user.click(screen.getByRole('button', { name: /Hide.*سمو/ }))

  expect(screen.queryByTitle(title)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Show.*سمو/ })).toHaveFocus()
})

it('offers one Hans Wehr lookup per distinct stem root in corpus order', async () => {
  const stem = buildVerifiedStem()
  const selected = buildWord({
    grammar: {
      status: 'available',
      segments: [
        { ...stem, kind: 'prefix', root: 'كتب' },
        { ...stem, root: 'شكر', lemma: 'شُكْر' },
        { ...stem, root: 'شكر', lemma: 'شَاكِر' },
        { ...stem, root: 'ذكر', lemma: 'ذِكْر' },
      ],
    },
  })

  await openHansWehr(selected)

  const links = screen.getAllByRole('link', { name: /new tab/ })
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    'https://ejtaal.net/aa/#bwq=$kr',
    'https://ejtaal.net/aa/#bwq=*kr',
  ])
})

it('replaces the Hans Wehr lookup with a no-root message on a lemma-only word', async () => {
  server.use(http.get(occurrence, () => HttpResponse.json(buildDictionaries())))
  const particle = buildWord({
    position: 2,
    arabic: 'فِي',
    meaning: 'in',
    transliteration: 'fī',
    grammar: {
      status: 'available',
      segments: [
        {
          kind: 'stem',
          arabic: 'فِي',
          partOfSpeech: 'Preposition',
          lemma: 'فِى',
          root: null,
          features: [],
        },
      ],
    },
  })

  const user = await openHansWehr(buildWord(), particle)
  await user.click(await screen.findByRole('button', { name: /Show.*سمو/ }))

  await user.click(screen.getByRole('button', { name: 'Next word' }))

  expect(screen.getByText('No root assigned by the corpus.')).toBeVisible()
  expect(
    screen.queryByTitle(/Hans Wehr on Arabic Almanac/),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: /new tab/ }),
  ).not.toBeInTheDocument()
})

it('reports unavailable morphology in Hans Wehr when the word is unverified', async () => {
  await openHansWehr(buildWord({ grammar: { status: 'unavailable' } }))

  expect(
    screen.getByText('Verified morphology is unavailable for this word.'),
  ).toBeVisible()
})

it('directs readers to Grammar to retry a temporary analysis failure', async () => {
  await openHansWehr(
    buildWord({ grammar: { status: 'temporarily_unavailable' } }),
  )

  expect(screen.getByText(/Open Grammar to retry/)).toBeVisible()
})

it('withholds the lookup and explains an unsupported root spelling', async () => {
  const selected = buildWord({
    grammar: {
      status: 'available',
      segments: [{ ...buildVerifiedStem(), root: 'سم?و' }],
    },
  })

  await openHansWehr(selected)

  expect(
    screen.getByText(/Arabic Almanac cannot search this root/),
  ).toBeVisible()
  expect(
    screen.queryByRole('link', { name: /new tab/ }),
  ).not.toBeInTheDocument()
})
