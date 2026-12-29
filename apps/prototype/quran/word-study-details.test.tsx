/// <reference lib="es2024.promise" />
import { screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildMufradatEntry } from './mufradat-fixtures.test-data'
import { renderWords } from './test-utils/render-word-study'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import {
  occurrence,
  buildDictionaries,
  buildNoMatch,
} from './test-utils/occurrence-dictionaries'

afterEach(() => window.history.pushState({}, '', '/'))

it('moves focus to Lane’s for the same word from a missing Mufradāt article', async () => {
  const response = { ...buildDictionaries(), mufradat: buildNoMatch().mufradat }
  server.use(http.get(occurrence, () => HttpResponse.json(response)))
  const { user, word } = await renderWords({ verseWords: [buildWord()] })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  await user.click(
    await screen.findByRole('button', { name: 'Compare Lane’s entries' }),
  )

  expect(
    screen.getByRole('tab', { name: 'Lane’s', selected: true }),
  ).toHaveFocus()
  expect(await screen.findByText('Entry n20831')).toBeVisible()
})

it('shows fresh grammar when a word is reopened after cancelling its lookup', async () => {
  const pending = Promise.withResolvers<Response>()
  const started = Promise.withResolvers<AbortSignal>()
  server.use(
    http.get(
      occurrence,
      ({ request }) => {
        started.resolve(request.signal)

        return pending.promise
      },
      { once: true },
    ),
    http.get(occurrence, () => HttpResponse.json(buildDictionaries())),
  )

  const { user, word } = await renderWords()
  await user.click(word)
  const signal = await started.promise

  await user.click(screen.getByRole('button', { name: 'Close word meaning' }))
  await user.click(word)
  pending.resolve(HttpResponse.json(buildNoMatch(), { status: 503 }))

  expect(signal.aborted).toBe(true)
  expect(await screen.findByText('Genitive')).toBeVisible()
})

it('shows the Lane entry when a word is reopened after a failed request', async () => {
  server.use(
    http.get(occurrence, () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
    http.get(occurrence, () => HttpResponse.json(buildDictionaries())),
  )

  const { user, word } = await renderWords()
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  await screen.findByText('Dictionary temporarily unavailable.')

  await user.click(screen.getByRole('button', { name: 'Close word meaning' }))
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))

  expect(await screen.findByText('Entry n20831')).toBeVisible()
})

it('shows each reported source in Corpus, Lane and Mufradāt order', async () => {
  const { word } = await renderWords({
    verseWords: [
      buildWord({
        availability: {
          corpus: 'lexical',
          lane: 'missing',
          mufradat: 'indexed',
        },
      }),
      buildWord({
        position: 2,
        arabic: 'ٱللَّهِ',
        availability: {
          corpus: 'lexical',
          lane: 'multiple',
          mufradat: 'multiple',
        },
      }),
      buildWord({
        position: 3,
        arabic: 'وَٱلَّذِينَ',
        grammar: {
          status: 'available',
          segments: [
            {
              kind: 'stem',
              arabic: 'ٱلَّذِينَ',
              partOfSpeech: 'Relative pronoun',
              root: null,
              lemma: null,
              features: [],
            },
          ],
        },
        availability: {
          corpus: 'grammar_only',
          lane: 'missing',
          mufradat: 'missing',
        },
      }),
      buildWord({
        position: 4,
        arabic: 'أُنزِلَ',
        availability: {
          corpus: 'temporarily_unavailable',
          lane: 'unknown',
          mufradat: 'temporarily_unavailable',
        },
      }),
      buildWord({
        position: 5,
        arabic: 'إِلَيْكَ',
        availability: {
          corpus: 'missing',
          lane: 'indexed',
          mufradat: 'unknown',
        },
      }),
    ],
  })

  expect(word).toHaveTextContent('بِسْمِ●○●')
  expect(word).toHaveAccessibleDescription(
    'Corpus: Available. Lane: No indexed match. Mufradāt: Indexed.',
  )
  const multiple = screen.getByRole('button', { name: 'ٱللَّهِ · 1:1:2' })
  expect(multiple).toHaveTextContent('●●●')
  expect(multiple).toHaveAccessibleDescription(
    'Corpus: Available. Lane: Multiple indexed matches. Mufradāt: Multiple indexed matches.',
  )
  const grammarOnly = screen.getByRole('button', { name: 'وَٱلَّذِينَ · 1:1:3' })
  expect(grammarOnly).toHaveTextContent('●○○')
  expect(grammarOnly).toHaveAccessibleDescription(
    'Corpus: Grammar only. Lane: No indexed match. Mufradāt: No indexed match.',
  )
  const outage = screen.getByRole('button', { name: 'أُنزِلَ · 1:1:4' })
  expect(outage).toHaveTextContent('○○○')
  expect(outage).toHaveAccessibleDescription(
    'Corpus: Temporarily unavailable. Lane: Unknown. Mufradāt: Temporarily unavailable.',
  )
  const mixed = screen.getByRole('button', { name: 'إِلَيْكَ · 1:1:5' })
  expect(mixed).toHaveTextContent('○●○')
  expect(mixed).toHaveAccessibleDescription(
    'Corpus: No analysis. Lane: Indexed. Mufradāt: Unknown.',
  )
})

it('requests Mufradāt once across two openings of word details with no match', async () => {
  const requests: string[] = []
  server.use(
    http.get(occurrence, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json(buildNoMatch())
    }),
  )
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  await screen.findByText(
    'No verified Mufradāt entry is available for this word.',
  )
  await user.click(screen.getByRole('button', { name: 'Close word meaning' }))
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  await screen.findByText(
    'No verified Mufradāt entry is available for this word.',
  )
  expect(requests).toHaveLength(1)
})

it('shows the meaning and marks source availability as unreported', async () => {
  const { user, word } = await renderWords()

  expect(word).toHaveTextContent('بِسْمِ○○○')
  expect(word).toHaveAccessibleDescription('Source availability not reported.')
  await user.click(word)
  expect(
    within(screen.getByRole('dialog')).getByText('In (the) name'),
  ).toBeVisible()
})

it('explains circle order and what a hollow circle means in the reading panel', async () => {
  await renderWords()

  const reading = within(
    screen.getByRole('region', { name: 'Current chapter' }),
  )
  expect(
    reading.getByText('Left to right: Corpus, Lane, Mufradāt.'),
  ).toBeVisible()
  expect(reading.getByText('Available or indexed')).toBeVisible()
  expect(
    reading.getByText(
      'Missing, unknown, unreported or temporarily unavailable',
    ),
  ).toBeVisible()
})

it('shows the Mufradāt entry again without a second request when word details reopen', async () => {
  const entry = buildMufradatEntry('jk-l7446')
  const mention = 'والاسم'
  const requests: string[] = []
  server.use(
    http.get(occurrence, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json(buildDictionaries())
    }),
  )
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  expect(
    within(
      await screen.findByRole('article', { name: entry.headword }),
    ).getByText(mention),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close word meaning' }))
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  expect(
    within(
      await screen.findByRole('article', { name: entry.headword }),
    ).getByText(mention),
  ).toBeVisible()
  expect(requests).toHaveLength(1)
})

it('keeps the word meaning visible when Mufradāt has no match', async () => {
  const requests: string[] = []
  server.use(
    http.get(occurrence, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json(buildNoMatch())
    }),
  )
  const { user, word } = await renderWords({
    verseWords: [
      buildWord({
        grammar: buildGrammarFixture(),
        availability: {
          corpus: 'lexical',
          lane: 'missing',
          mufradat: 'indexed',
        },
      }),
    ],
  })
  await user.click(word)
  expect(requests).toHaveLength(1)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  const panel = within(screen.getByRole('tabpanel', { name: 'Mufradāt' }))
  expect(
    await panel.findByText(
      'No verified Mufradāt entry is available for this word.',
    ),
  ).toBeVisible()
  expect(screen.getByLabelText('In this aayah')).toHaveTextContent(
    'In (the) name',
  )
  expect(requests).toHaveLength(1)
  await user.click(screen.getByRole('tab', { name: 'Grammar' }))
  expect(screen.getByText('Stem · Noun')).toBeVisible()
})

it('shows Grammar initially and retains Lane’s when the next word is selected', async () => {
  const requests: string[] = []
  server.use(
    http.get(occurrence, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json(buildNoMatch())
    }),
  )
  const { user, word } = await renderWords({
    verseWords: [
      buildWord({
        grammar: buildGrammarFixture(),
        availability: {
          corpus: 'lexical',
          lane: 'indexed',
          mufradat: 'missing',
        },
      }),
      buildWord({ position: 2, arabic: 'ٱللَّهِ', meaning: 'of Allah' }),
    ],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(details.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'Grammar',
    'Hans Wehr',
    'Lane’s',
    'Mufradāt',
  ])
  expect(
    details.getByRole('tab', { name: 'Grammar', selected: true }),
  ).toBeVisible()
  expect(details.getByText('Stem · Noun')).toBeVisible()
  expect(requests).toHaveLength(1)
  await user.click(details.getByRole('tab', { name: 'Lane’s' }))
  expect(
    await details.findByText(
      'No verified Lane’s entry is available for this word.',
    ),
  ).toBeVisible()
  expect(requests).toHaveLength(1)
  expect(details.queryByText('Stem · Noun')).not.toBeInTheDocument()
  await user.click(details.getByRole('button', { name: 'Next word' }))
  expect(
    details.getByRole('tab', { name: 'Lane’s', selected: true }),
  ).toBeVisible()
  expect(details.getByText('of Allah')).toBeVisible()
})

it('shows the selected word’s meaning, pronunciation and verse', async () => {
  const { user, word } = await renderWords()
  await user.click(word)
  const details = within(screen.getByRole('dialog', { name: 'Word meaning' }))
  const arabic = details.getByText('بِسْمِ')
  expect(arabic).toBeVisible()
  expect(arabic).toHaveAttribute('lang', 'ar')
  expect(arabic).toHaveAttribute('dir', 'rtl')
  expect(arabic).toHaveAttribute('translate', 'no')
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.getByText("bis'mi")).toBeVisible()
  expect(details.getByText('Al-Fātiḥah · Verse 1')).toBeVisible()
  expect(word).toHaveAttribute('aria-pressed', 'true')
})

it('opens grammar and English word attribution from Source notes beside word navigation', async () => {
  const { user, word } = await renderWords()

  await user.click(word)

  const summary = within(screen.getByLabelText('Word summary'))
  expect(
    summary.queryByText('English word data · Quran Foundation'),
  ).not.toBeInTheDocument()
  const sources = screen.getByRole('button', { name: 'Source notes' })
  expect(screen.getByRole('tabpanel', { name: 'Grammar' })).toAppearBefore(
    sources,
  )
  expect(sources).toAppearBefore(
    screen.getByRole('button', { name: 'Next word' }),
  )

  await user.click(sources)

  const notes = screen.getByRole('dialog', { name: 'Source notes' })
  expect(notes).toHaveTextContent('Grammar · Quranic Arabic Corpus v0.4')
  expect(notes).toHaveTextContent('English word data · Quran Foundation')

  await user.keyboard('{Escape}')

  expect(sources).toHaveFocus()
})

function mockUnknownMorphology() {
  const { word, translation, lane, mufradat } = buildNoMatch()

  server.use(
    http.get(occurrence, () =>
      HttpResponse.json({
        word,
        translation,
        grammar: {
          source: 'Quranic Arabic Corpus 0.4',
          result: { status: 'unavailable' },
        },
        lane: { source: lane.source, lookups: [], status: 'unknown' },
        mufradat: { source: mufradat.source, lookups: [], status: 'unknown' },
      }),
    ),
  )
}

it('opens Dictionary within the selected word while keeping its meaning and verse context', async () => {
  mockUnknownMorphology()
  const { user, word } = await renderWords()
  await user.click(word)
  const details = within(screen.getByRole('dialog', { name: 'Word meaning' }))
  await user.click(details.getByRole('tab', { name: 'Lane’s' }))
  expect(
    await details.findByText(
      'Verified morphology is unavailable for this word.',
    ),
  ).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.getByText('Al-Fātiḥah · Verse 1')).toBeVisible()
})

it('retains Grammar for the next word after switching back from Lane’s', async () => {
  mockUnknownMorphology()
  const { user, word } = await renderWords()
  await user.click(word)
  const details = within(screen.getByRole('dialog', { name: 'Word meaning' }))
  await user.click(details.getByRole('tab', { name: 'Lane’s' }))
  expect(
    await details.findByText(
      'Verified morphology is unavailable for this word.',
    ),
  ).toBeVisible()

  await user.click(details.getByRole('tab', { name: 'Grammar' }))

  expect(details.getByText('Analysis unavailable.')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Next word' }))
  expect(details.getByText('of Allah')).toBeVisible()
  expect(
    details.getByRole('tab', { name: 'Grammar', selected: true }),
  ).toBeVisible()
})

it('shows no Lane’s match again without a second request when word details reopen', async () => {
  const requests: string[] = []
  server.use(
    http.get(occurrence, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json(buildNoMatch())
    }),
  )
  const { user, word } = await renderWords({
    verseWords: [buildWord()],
  })
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  expect(
    await screen.findByText(
      'No verified Lane’s entry is available for this word.',
    ),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close word meaning' }))
  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  expect(
    await screen.findByText(
      'No verified Lane’s entry is available for this word.',
    ),
  ).toBeVisible()
  expect(requests).toHaveLength(1)
})

it("shows when a word's meaning or pronunciation is unavailable", async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ meaning: null, transliteration: null })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(details.getByText('Meaning unavailable for this word.')).toBeVisible()
  expect(details.getByText('Transliteration unavailable')).toBeVisible()
})

it('keeps source links in one reader section while showing word grammar', async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })
  const sources = within(screen.getByRole('region', { name: 'Sources' }))
  expect(
    sources.getByRole('link', { name: 'Quranic Arabic Corpus v0.4' }),
  ).toHaveAttribute('href', 'https://corpus.quran.com/')
  expect(sources.getByRole('link', { name: 'Tanzil' })).toHaveAttribute(
    'href',
    'https://tanzil.net/',
  )
  expect(sources.getByRole('link', { name: 'Data notices' })).toHaveAttribute(
    'href',
    `${import.meta.env.BASE_URL}quran-data/NOTICE.txt`,
  )
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(await details.findByText('Genitive')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.getByText('Prefix · Preposition')).toBeVisible()
  expect(details.getByText('Stem · Noun')).toBeVisible()
  const grammar = within(details.getByRole('tabpanel', { name: 'Grammar' }))
  expect(grammar.getByText('سمو')).toHaveAttribute('lang', 'ar')
  expect(grammar.getByText('ٱسْم')).toHaveAttribute('dir', 'rtl')
  expect(details.queryByRole('link')).not.toBeInTheDocument()
  await user.click(details.getByRole('button', { name: 'Close word meaning' }))
  expect(
    screen.getAllByRole('link', { name: 'Quranic Arabic Corpus v0.4' }),
  ).toHaveLength(1)
  expect(screen.getAllByRole('link', { name: 'Tanzil' })).toHaveLength(1)
  expect(screen.getAllByRole('link', { name: 'Data notices' })).toHaveLength(1)
})
