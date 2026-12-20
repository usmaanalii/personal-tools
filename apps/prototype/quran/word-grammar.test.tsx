/// <reference lib="es2024.promise" />
import { screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { WordGrammarSchema } from '@scratch-pages/api-contracts/quran'
import { server, quranEndpoint } from '../src/test-server'
import { buildWord } from './quran-fixtures.test-data'
import { importCorpus } from '../scripts/quran-data/corpus'
import { renderWords } from './test-utils/render-word-study'
import { buildGrammarFixture } from './test-utils/word-study-grammar'

afterEach(() => window.history.pushState({}, '', '/'))

it('keeps the meaning and displays an unavailable analysis outcome from verse data', async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: { status: 'unavailable' } })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(await details.findByText('Analysis unavailable.')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.queryByText('سمو')).not.toBeInTheDocument()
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
    http.get(`${quranEndpoint}/verses`, ({ request }) => {
      started.resolve(request)
      return pending.promise
    }),
  )
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  const request = await started.promise
  expect(details.getByRole('status')).toHaveTextContent('Loading grammar…')
  await user.click(details.getByRole('button', { name: 'Next word' }))
  expect(request.signal.aborted).toBe(true)
  pending.resolve(
    HttpResponse.json({
      verses: [
        {
          number: 1,
          arabic: 'بِسْمِ',
          translationHtml: 'Translation',
          words: [buildWord({ grammar: buildGrammarFixture() })],
        },
      ],
      translationName: 'Translator',
      nextPage: null,
    }),
  )
  expect(await details.findByText('Analysis unavailable.')).toBeVisible()
  expect(details.getByText('of Allah')).toBeVisible()
  expect(details.queryByText('سمو')).not.toBeInTheDocument()
})

it('retains recovered grammar when the same word is reopened', async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: { status: 'temporarily_unavailable' } })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(
    http.get(`${quranEndpoint}/verses`, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('chapter') !== '1' || params.get('page') !== '1')
        return HttpResponse.json(
          { error: 'Unexpected verse page' },
          { status: 404 },
        )
      return HttpResponse.json({
        verses: [
          {
            number: 1,
            arabic: 'بِسْمِ',
            translationHtml: 'Translation',
            words: [buildWord({ grammar: buildGrammarFixture() })],
          },
        ],
        translationName: 'Translator',
        nextPage: null,
      })
    }),
  )
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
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
    http.get(`${quranEndpoint}/verses`, () =>
      HttpResponse.json({
        verses: [
          {
            number: 1,
            arabic: 'ٱللَّهِ',
            translationHtml: 'Translation',
            words: [
              buildWord({ arabic: 'ٱللَّهِ', grammar: buildGrammarFixture() }),
            ],
          },
        ],
        translationName: 'Translator',
        nextPage: null,
      }),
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
    http.get(`${quranEndpoint}/verses`, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('chapter') !== '1' || params.get('page') !== '1')
        return HttpResponse.json(
          { error: 'Unexpected verse page' },
          { status: 404 },
        )
      return HttpResponse.json({
        verses: [
          {
            number: 1,
            arabic: 'بِسْمِ ٱللَّهِ',
            translationHtml: 'Translation',
            words: [first, { ...second, grammar }],
          },
        ],
        translationName: 'Translator',
        nextPage: null,
      })
    }),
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
