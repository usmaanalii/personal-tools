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

it('shows the meanings first and discloses plural forms and the original Hans Wehr wording separately', async () => {
  enableInlineDictionary()
  const entry = buildEntry({
    definition:
      'اسم ism pl. اسماء asmā’, اسام asāmin name; designation │ example',
  })

  server.use(http.get(path, () => HttpResponse.json([entry])))
  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))

  const article = within(
    await screen.findByRole('article', { name: entry.word }),
  )

  expect(article.getByText('name; designation')).toBeVisible()
  expect(article.getByText('اسماء asmā’, اسام asāmin')).not.toBeVisible()
  expect(article.getByText(entry.definition)).not.toBeVisible()

  await user.click(article.getByText('Plural forms'))

  expect(article.getByText('اسماء asmā’, اسام asāmin')).toBeVisible()

  await user.click(article.getByText('Original wording'))

  expect(article.getByText(entry.definition)).toBeVisible()
})

it('expands person and thing abbreviations for reading while preserving the printed wording', async () => {
  enableInlineDictionary()
  const entry = buildEntry({ definition: 'اسم ism to give s.o. s.th. (fig.)' })

  server.use(http.get(path, () => HttpResponse.json([entry])))
  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))

  expect(
    await screen.findByText('to give someone something (fig.)'),
  ).toBeVisible()

  await user.click(screen.getByText('Original wording'))

  expect(screen.getByText(entry.definition)).toBeVisible()
})

it('shows ‘ilm first for عِلْم and discloses ‘alam separately', async () => {
  enableInlineDictionary()
  const stem = { ...buildVerifiedStem(), lemma: 'عِلْم', root: 'علم' }
  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const sign = buildEntry({ word: 'علم', definition: 'علم ‘alam sign' })
  const knowledge = buildEntry({
    id: 2,
    word: 'علم',
    definition: 'علم ‘ilm knowledge; learning',
  })

  server.use(http.get(path, () => HttpResponse.json([sign, knowledge])))

  const user = await openHansWehr(word)

  expect(await screen.findByText('‘ilm')).toBeVisible()
  expect(screen.getByText('Reading match')).toBeVisible()
  const meanings = screen.getByText('knowledge; learning')
  expect(meanings).toBeVisible()
  expect(meanings).toAppearBefore(
    screen.getByRole('button', { name: 'Source and scan' }),
  )
  expect(screen.queryByText('Dictionary entries')).not.toBeInTheDocument()
  expect(screen.queryByText('Headword match · Entry 2')).not.toBeInTheDocument()
  expect(screen.getByText(/‘alam sign/)).not.toBeVisible()

  await user.click(screen.getByText('Other spellings and readings (1)'))

  expect(screen.getByText(/‘alam sign/)).toBeVisible()
})

it('numbers tied ṣabr previews and lets readers open either or both in source order', async () => {
  enableInlineDictionary()
  const stem = { ...buildVerifiedStem(), lemma: 'صَبْر', root: 'صبر' }
  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const entries = [
    buildEntry({ word: 'صبر', definition: 'صبر ṣabr patience; endurance' }),
    buildEntry({ id: 2, word: 'صبر', definition: 'صبر ṣabir, ṣabr aloe' }),
  ]

  server.use(http.get(path, () => HttpResponse.json(entries)))

  const user = await openHansWehr(word)

  expect(await screen.findByText('2 entries match this reading')).toBeVisible()
  const first = screen.getByRole('button', { name: '1 patience' })
  const second = screen.getByRole('button', { name: '2 aloe' })
  expect(first).toAppearBefore(second)
  expect(screen.queryByRole('article')).toBeNull()

  await user.click(second)
  expect(screen.getByRole('article')).toHaveTextContent('aloe')

  await user.click(first)
  expect(screen.getAllByRole('article')).toHaveLength(2)
  expect(screen.getByText('endurance')).toBeVisible()
  await user.click(screen.getByText('Original wording'))
  expect(screen.getByText('صبر ṣabr patience; endurance')).toBeVisible()
})

it('opens the matching verb form for ٱسْتَغْفَرَ and keeps other forms under the root', async () => {
  enableInlineDictionary()
  const stem = {
    ...buildVerifiedStem(),
    lemma: 'ٱسْتَغْفَرَ',
    root: 'غفر',
    partOfSpeech: 'Verb',
    features: ['Verb form X'],
  }

  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const entry = buildEntry({
    word: 'غفر',
    match: 'root',
    definition:
      'غفر gafara to forgive X (اِسْتَغْفَرَ) to ask pardon │ استغفر الله I ask forgiveness',
  })

  server.use(http.get(path, () => HttpResponse.json([entry])))

  const user = await openHansWehr(word)

  expect(await screen.findByText('Verb form X')).toBeVisible()
  const form = within(screen.getByRole('article', { name: 'اِسْتَغْفَرَ' }))
  expect(form.getByText('to ask pardon')).toBeVisible()
  expect(form.getByText(/I ask forgiveness/)).not.toBeVisible()

  await user.click(form.getByText('Phrases and examples'))

  expect(form.getByText(/I ask forgiveness/)).toBeVisible()
  expect(screen.getByText(/to forgive/)).not.toBeVisible()

  await user.click(screen.getByText('Related entries (1)'))

  expect(screen.getByText(/to forgive/)).toBeVisible()
})

it('prefers the printed verb under قول over the midday nap reading of قال', async () => {
  enableInlineDictionary()
  const stem = {
    ...buildVerifiedStem(),
    lemma: 'قَالَ',
    root: 'قول',
    partOfSpeech: 'Verb',
  }

  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const nap = buildEntry({ word: 'قال', definition: 'قيل (قال) qāla i to nap' })
  const speech = buildEntry({
    id: 2,
    word: 'قول',
    match: 'root',
    definition: 'قال (قول) qāla u to say',
  })

  server.use(http.get(path, () => HttpResponse.json([nap, speech])))

  const user = await openHansWehr(word)

  expect(await screen.findByText('qāla')).toBeVisible()
  expect(screen.getByText('Reading match')).toBeVisible()
  expect(screen.getByText(/to say/)).toBeVisible()
  expect(screen.getByText(/to nap/)).not.toBeVisible()

  await user.click(screen.getByText('Other spellings and readings (1)'))

  expect(screen.getByText(/to nap/)).toBeVisible()
})

it('falls back from فِى to في when no headword is returned', async () => {
  enableInlineDictionary()
  const stem = { ...buildVerifiedStem(), root: null, lemma: 'فِى' }
  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const entry = buildEntry({ word: 'في', definition: 'في fī in' })

  server.use(
    http.get(path, ({ request }) => {
      const lemma = new URL(request.url).searchParams.get('lemma')

      return HttpResponse.json(lemma === 'فِي' ? [entry] : [])
    }),
  )

  await openHansWehr(word)

  expect(await screen.findByText('fī')).toBeVisible()
  expect(screen.getByText('Reading match')).toBeVisible()
})

it('opens Form II for كَذَّبَ even when the root row is also a spelling match', async () => {
  enableInlineDictionary()
  const stem = {
    ...buildVerifiedStem(),
    lemma: 'كَذَّبَ',
    root: 'كذب',
    partOfSpeech: 'Verb',
    features: ['Verb form II'],
  }

  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const entry = buildEntry({
    word: 'كذب',
    definition: 'كذب kadaba to lie II (كَذَّبَ) to deny III (كَاذَبَ) another form',
  })

  server.use(http.get(path, () => HttpResponse.json([entry])))

  await openHansWehr(word)

  expect(await screen.findByText('to deny')).toBeVisible()
  expect(screen.getByText(/to lie/)).not.toBeVisible()
})

it('finds هَٰذَا without a written long vowel and keeps only the matching pronunciation', async () => {
  enableInlineDictionary()
  const stem = { ...buildVerifiedStem(), lemma: 'هَٰذَا', root: null }
  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const entry = buildEntry({
    word: 'هذا',
    definition: 'هذا hādā (dem. pron.) this',
  })

  server.use(
    http.get(path, ({ request }) => {
      const lemma = new URL(request.url).searchParams.get('lemma')

      return HttpResponse.json(lemma === 'هَذَا' ? [entry] : [])
    }),
  )

  await openHansWehr(word)

  expect(await screen.findByText('hādā')).toBeVisible()
  expect(screen.getByText('Reading match')).toBeVisible()
})

it.each([
  ['جَآءَ', 'جيا', 'جيء', 'جاء (جيء) jā’a to come', 'jā’a', []],
  [
    'أَوْحَىٰٓ',
    'وحي',
    'وحى',
    'وحى IV (أَوْحَىَ) to inspire',
    'Verb form IV',
    ['Verb form IV'],
  ],
])(
  'recovers %s under the alternate root spelling for %s',
  async (lemma, root, printed, definition, label, features) => {
    enableInlineDictionary()
    const stem = {
      ...buildVerifiedStem(),
      lemma,
      root,
      partOfSpeech: 'Verb',
      features,
    }
    const word = buildWord({
      grammar: { status: 'available', segments: [stem] },
    })
    const entry = buildEntry({ word: printed, definition, match: 'root' })

    server.use(
      http.get(path, ({ request }) => {
        const key = new URL(request.url).searchParams.get('root')

        return HttpResponse.json(key === printed ? [entry] : [])
      }),
    )

    await openHansWehr(word)

    expect(await screen.findByText(label)).toBeVisible()
    if (!features.length)
      expect(screen.getByText('Reading match')).toBeVisible()
  },
)

it('keeps the original spelling available after finding a better reading for رَضِيَ', async () => {
  enableInlineDictionary()
  const stem = {
    ...buildVerifiedStem(),
    lemma: 'رَّضِىَ',
    root: 'رضو',
    partOfSpeech: 'Verb',
  }
  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const noun = buildEntry({
    word: 'رضى',
    definition: 'رضى, رضا riḍan contentment',
  })
  const verb = buildEntry({
    id: 2,
    word: 'رضي',
    definition: 'رضي raḍiya to be satisfied',
  })

  server.use(
    http.get(path, ({ request }) => {
      const lemma = new URL(request.url).searchParams.get('lemma')

      return HttpResponse.json(lemma === 'رَّضِيَ' ? [verb] : [noun])
    }),
  )

  const user = await openHansWehr(word)

  expect(await screen.findByText('raḍiya')).toBeVisible()
  expect(screen.getByText('Reading match')).toBeVisible()
  await user.click(screen.getByText('Other spellings and readings (1)'))

  expect(screen.getByText(/contentment/)).toBeVisible()
})

it('finds the final yāʾ of سَعْي under the printed spelling سعى', async () => {
  enableInlineDictionary()
  const stem = { ...buildVerifiedStem(), lemma: 'سَعْي', root: 'سعي' }
  const word = buildWord({ grammar: { status: 'available', segments: [stem] } })
  const entry = buildEntry({ word: 'سعى', definition: 'سعى sa‘y run' })

  server.use(
    http.get(path, ({ request }) => {
      const lemma = new URL(request.url).searchParams.get('lemma')

      return HttpResponse.json(lemma === 'سَعْى' ? [entry] : [])
    }),
  )

  await openHansWehr(word)

  expect(await screen.findByText('sa‘y')).toBeVisible()
  expect(screen.getByText('Reading match')).toBeVisible()
})

it('shows the headword for بِسْمِ and reveals the related entry on request', async () => {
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

  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))

  const panel = within(screen.getByRole('tabpanel', { name: 'Hans Wehr' }))
  const first = await panel.findByRole('article', { name: name.word })
  expect(first).toBeVisible()
  expect(first).toHaveTextContent('Headword match')
  expect(first).toHaveTextContent(name.definition)
  expect(panel.getByText(related.definition)).not.toBeVisible()

  await user.click(panel.getByText('Related entries (1)'))

  const second = panel.getByRole('article', { name: related.word })
  expect(second).toBeVisible()
  expect(second).toHaveTextContent('Related to root')
  expect(second).toHaveTextContent(related.definition)
  expect(panel.queryByTitle(/Arabic Almanac/)).not.toBeInTheDocument()
})

it('hides private matches and the review note but keeps the scan after switching accounts', async () => {
  const { auth, switchAccount } = buildSwitchableReaderAuth()
  const entry = buildEntry()
  const endpoint = '*/rest/v1/rpc/quran_reader_hans_wehr_lookup'
  const nextAccount = Promise.withResolvers<void>()
  server.use(
    http.get('*/rest/v1/quran_reader_dictionary_flags', ({ request }) => {
      if (request.headers.get('authorization') === 'Bearer second-session')
        return HttpResponse.json([])

      return HttpResponse.json([
        {
          dictionary: 'hans-wehr',
          position: '1:1:1',
          arabic: 'اسم',
          lookups: [],
          articles: [entry.id],
          status: 'available',
          note: 'Only for me',
          resolved: false,
        },
      ])
    }),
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
  await user.click(await screen.findByText('Flagged for review'))
  expect(screen.getByLabelText('Review note')).toHaveValue('Only for me')

  act(switchAccount)
  await nextAccount.promise

  await user.click(await screen.findByText('Flag for review'))
  expect(screen.getByLabelText('Review note')).toHaveValue('')
  expect(screen.queryByText(entry.definition)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Show.*سمو/ })).toBeVisible()
})

it('opens the source and page scan and returns to the same inline headword', async () => {
  enableInlineDictionary()
  server.use(http.get(path, () => HttpResponse.json([buildEntry()])))
  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))
  const entry = await screen.findByRole('article', { name: 'اسم' })

  expect(screen.queryByText(/Modern Written Arabic/)).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Source and scan' }))

  const scan = screen.getByRole('button', { name: /Show.*سمو/ })
  expect(screen.getByText(/Gibreel Abdullah/)).toBeVisible()

  await user.click(scan)

  expect(screen.getByTitle('Hans Wehr on Arabic Almanac · سمو')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close sources' }))
  expect(entry).toBeVisible()
})

it('breaks a headword across lines at semicolons and keeps parenthetical text together', async () => {
  enableInlineDictionary()
  const entry = buildEntry({
    definition: 'kitāb writing, record; contract (legal; marriage); book',
  })

  server.use(http.get(path, () => HttpResponse.json([entry])))

  await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))

  const article = await screen.findByRole('article', { name: entry.word })
  expect(article).toHaveTextContent(
    'kitāb writing, record;\ncontract (legal; marriage);\nbook',
    { normalizeWhitespace: false },
  )
})

it('shows every meaning of a long headword immediately', async () => {
  enableInlineDictionary()
  const entry = buildEntry({ definition: `${'name; '.repeat(70)}designation` })

  server.use(http.get(path, () => HttpResponse.json([entry])))

  await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))

  const article = await screen.findByRole('article', { name: entry.word })
  expect(article).toHaveTextContent(entry.definition)
  expect(within(article).queryByRole('button')).not.toBeInTheDocument()
})

it('previews a root-only result and restores its shorter text after reading', async () => {
  enableInlineDictionary()
  const opening = 'A definition for a name. '
  const ending = 'Final example.'
  const definition = opening.repeat(16) + ending
  const entry = buildEntry({ id: 3, word: 'سمو', definition, match: 'root' })
  server.use(http.get(path, () => HttpResponse.json([entry])))

  const user = await openHansWehr(buildWord({ grammar: buildGrammarFixture() }))
  expect(await screen.findByText('No direct match')).toBeVisible()
  expect(screen.getByText('1 related entry for this root')).toBeVisible()
  expect(screen.getByText(entry.word, { selector: 'h3' })).not.toBeVisible()

  await user.click(screen.getByText('Browse 1 related entry'))

  const article = screen.getByRole('article', { name: entry.word })
  expect(article).toHaveTextContent(opening)
  expect(article).not.toHaveTextContent(ending)

  const expandName = `Read more · ${entry.word} · ${entry.id}`

  await user.click(within(article).getByRole('button', { name: expandName }))

  expect(article).toHaveTextContent(definition)

  await user.click(
    within(article).getByRole('button', {
      name: `Show less · ${entry.word} · ${entry.id}`,
    }),
  )

  expect(article).not.toHaveTextContent(ending)
  expect(
    within(article).getByRole('button', { name: expandName }),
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
  const name = buildEntry({ definition: 'اسم ism name' })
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
  expect(await screen.findByText('ism')).toBeVisible()
  expect(screen.getByText('Reading match')).toBeVisible()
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
