/// <reference lib="es2024.promise" />
import { screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { WordGrammarSchema } from '@scratch-pages/api-contracts/quran'
import { server } from '../src/test-server'
import {
  buildDictionaries,
  buildGrammarResponse,
  occurrence,
} from './test-utils/occurrence-dictionaries'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import { renderWords } from './test-utils/render-word-study'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'

afterEach(() => window.history.pushState({}, '', '/'))

it('shows the word meaning alongside the unavailable analysis message', async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: { status: 'unavailable' } })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(await details.findByText('Analysis unavailable.')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.queryByText('سمو')).not.toBeInTheDocument()
})

it('shows each segment’s role once and the stem’s features, root and lemma', async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)

  const grammar = within(
    screen.getByRole('region', { name: 'Grammar analysis' }),
  )
  expect(
    grammar.getByRole('heading', { name: 'Prefix · Preposition' }),
  ).toBeVisible()
  expect(grammar.queryByText('Preposition prefix')).not.toBeInTheDocument()
  expect(grammar.getByRole('heading', { name: 'Stem · Noun' })).toBeVisible()
  expect(grammar.getByText('Genitive')).toBeVisible()
  expect(grammar.getByText('Root')).toBeVisible()
  expect(grammar.getByText('Lemma')).toBeVisible()
  expect(grammar.getByText('سمو')).toBeVisible()
  expect(grammar.getByText('ٱسْم')).toBeVisible()
})

it('shows the word meaning when grammar is missing', async () => {
  const { user, word } = await renderWords()
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(await details.findByText('Analysis unavailable.')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
})

it('shows the first word’s grammar when its dialog is reopened', async () => {
  const { user, word } = await renderWords({
    verseWords: [
      buildWord({ grammar: buildGrammarFixture() }),
      buildWord({
        position: 2,
        arabic: 'ٱللَّهِ',
        meaning: 'of Allah',
        grammar: { status: 'unavailable' },
      }),
    ],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(await details.findByText('Genitive')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Next word' }))
  expect(
    details.getByRole('tab', { name: 'Grammar', selected: true }),
  ).toBeVisible()
  expect(await details.findByText('Analysis unavailable.')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Close word meaning' }))
  await user.click(word)
  expect(
    await within(screen.getByRole('dialog')).findByText('Genitive'),
  ).toBeVisible()
})

it('cancels the grammar retry when the next word is selected', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const started = Promise.withResolvers<Request>()
  const { user, word } = await renderWords({
    verseWords: [
      buildWord({ grammar: { status: 'temporarily_unavailable' } }),
      buildWord({
        position: 2,
        arabic: 'ٱللَّهِ',
        meaning: 'of Allah',
        grammar: { status: 'unavailable' },
      }),
    ],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(
    http.get(occurrence, ({ request }) => {
      started.resolve(request)
      return pending.promise
    }),
  )
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  const request = await started.promise
  expect(details.getByRole('status')).toHaveTextContent('Loading grammar…')
  await user.click(details.getByRole('button', { name: 'Next word' }))
  expect(request.signal.aborted).toBe(true)
  pending.resolve(HttpResponse.json(buildGrammarResponse()))
  expect(await details.findByText('Analysis unavailable.')).toBeVisible()
  expect(details.getByText('of Allah')).toBeVisible()
  expect(details.queryByText('سمو')).not.toBeInTheDocument()
})

it('retains recovered grammar when the same word is reopened', async () => {
  const initial = buildDictionaries()
  const unavailable = { status: 'temporarily_unavailable', lookups: [] }
  server.use(
    http.get(occurrence, ({ request }) => {
      if (new URL(request.url).searchParams.get('include') === 'grammar')
        return HttpResponse.json(buildGrammarResponse())

      return HttpResponse.json({
        ...initial,
        grammar: {
          source: 'Quranic Arabic Corpus 0.4',
          result: { status: 'temporarily_unavailable' },
        },
        lane: { source: initial.lane.source, ...unavailable },
        mufradat: { source: initial.mufradat.source, ...unavailable },
      })
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord()],
  })

  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  await user.click(
    await details.findByRole('button', { name: 'Retry grammar' }),
  )
  expect(await details.findByText('Genitive')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Close word meaning' }))
  await user.click(word)
  const reopened = within(screen.getByRole('dialog'))
  expect(await reopened.findByText('Genitive')).toBeVisible()
  expect(reopened.getByText('In (the) name')).toBeVisible()
})

it('shows unavailable analysis and the original meaning when a retry changes the spelling', async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: { status: 'temporarily_unavailable' } })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(
    http.get(occurrence, () =>
      HttpResponse.json(
        buildGrammarResponse(
          buildWord({ arabic: 'ٱللَّهِ', meaning: 'of Allah' }),
        ),
      ),
    ),
  )
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  expect(await details.findByText('Analysis unavailable.')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
})

it('retains recovered grammar for the selected occurrence when moving between words', async () => {
  const first = buildWord({ grammar: { status: 'unavailable' } })
  const second = buildWord({
    position: 2,
    arabic: 'ٱللَّهِ',
    meaning: 'of Allah',
    grammar: { status: 'temporarily_unavailable' },
  })
  const chapter = importCorpus(
    '(1:1:2:1)\t{ll~ahi\tPN\tSTEM|POS:PN|LEM:{ll~ah|ROOT:Alh|GEN',
  ).chapters['1']
  const grammar = WordGrammarSchema.parse({
    status: 'available',
    segments: chapter?.words['1:1:2']?.segments,
  })
  const { user, word } = await renderWords({ verseWords: [first, second] })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  await user.click(details.getByRole('button', { name: 'Next word' }))
  server.use(
    http.get('*/functions/v1/quran-reader/v3/chapters/1/verses/1/words/2', () =>
      HttpResponse.json(buildGrammarResponse({ ...second, grammar })),
    ),
  )
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  expect(await details.findByText('Stem · Proper noun')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Previous word' }))
  expect(details.getByText('Analysis unavailable.')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Next word' }))
  expect(details.getByText('Stem · Proper noun')).toBeVisible()
  expect(details.getByText('of Allah')).toBeVisible()
})
