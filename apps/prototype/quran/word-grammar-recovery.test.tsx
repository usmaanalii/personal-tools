/// <reference lib="es2024.promise" />
import { screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import {
  WordGrammarSchema,
  type VersesResponse,
} from '@scratch-pages/api-contracts/quran'
import { server, quranEndpoint } from '../src/test-server'
import { buildWord } from './quran-fixtures.test-data'
import { importCorpus } from '../scripts/quran-data/corpus'
import { renderWords } from './test-utils/render-word-study'
import { buildGrammarFixture } from './test-utils/word-study-grammar'

afterEach(() => window.history.pushState({}, '', '/'))

it('shows Retry grammar and the word meaning when analysis is temporarily unavailable', async () => {
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: { status: 'temporarily_unavailable' } })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(details.getByText('Analysis temporarily unavailable.')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.getByRole('button', { name: 'Retry grammar' })).toBeVisible()
})

it('retries grammar on the current verse page and keeps the verse, meaning and keyboard focus in the dialog', async ({
  onTestFinished,
}) => {
  const { user } = await renderWords({
    chapter: 2,
    verseWords: [buildWord({ grammar: { status: 'temporarily_unavailable' } })],
  })
  await user.click(screen.getByRole('button', { name: 'Next verses' }))
  await user.click(await screen.findByRole('button', { name: 'بِسْمِ · 2:21:1' }))
  const details = within(screen.getByRole('dialog'))
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const requests: string[] = []
  server.use(
    http.get(`${quranEndpoint}/verses`, ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push(`${params.get('chapter')}:${params.get('page')}`)
      return pending.promise
    }),
  )
  const retry = details.getByRole('button', { name: 'Retry grammar' })
  await user.click(retry)
  expect(requests).toEqual(['2:2'])
  expect(details.getByRole('status')).toHaveTextContent('Loading grammar…')
  const analysis = details.getByRole('region', { name: 'Grammar analysis' })
  expect(analysis).not.toContainElement(details.getByRole('status'))
  expect(analysis).toHaveAttribute('aria-busy', 'true')
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.getByText('Al-Baqarah · Verse 21')).toBeVisible()
  expect(retry).toHaveAttribute('aria-disabled', 'true')
  expect(retry).toHaveFocus()
  pending.resolve(
    HttpResponse.json({
      verses: [
        {
          number: 21,
          arabic: 'بِسْمِ',
          translationHtml: 'Verse translation',
          words: [
            buildWord({
              chapter: 2,
              verse: 21,
              grammar: buildGrammarFixture(),
            }),
          ],
        },
      ],
      translationName: 'Verse translator',
      nextPage: null,
    }),
  )
  expect(await details.findByText('Genitive')).toBeVisible()
  expect(analysis).toHaveAttribute('aria-busy', 'false')
  expect(details.getByText('Al-Baqarah · Verse 21')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(
    details.getByRole('region', { name: 'Grammar analysis' }),
  ).toHaveFocus()
})

it('updates the selected word indicators when grammar retry returns fresh availability', async () => {
  const { user, word } = await renderWords({
    verseWords: [
      buildWord({
        grammar: { status: 'temporarily_unavailable' },
        availability: {
          corpus: 'temporarily_unavailable',
          lane: 'unknown',
          mufradat: 'unknown',
        },
      }),
    ],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(
    http.get(`${quranEndpoint}/verses`, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('chapter') !== '1' || params.get('page') !== '1')
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json({
        verses: [
          {
            number: 1,
            arabic: 'بِسْمِ',
            translationHtml: 'Verse translation',
            words: [
              buildWord({
                grammar: buildGrammarFixture(),
                availability: {
                  corpus: 'lexical',
                  lane: 'indexed',
                  mufradat: 'indexed',
                },
              }),
            ],
          },
        ],
        translationName: 'Verse translator',
        nextPage: null,
      } satisfies VersesResponse)
    }),
  )

  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  await details.findByText('Genitive')
  await user.click(details.getByRole('button', { name: 'Close word meaning' }))
  expect(word).toHaveFocus()
  expect(word).toHaveTextContent('بِسْمِ●●●')
  expect(word).toHaveAccessibleDescription(
    'Corpus: Available. Lane: Indexed. Mufradāt: Indexed.',
  )
})

it('clears the old source outage when grammar recovers without availability metadata', async () => {
  const { user, word } = await renderWords({
    verseWords: [
      buildWord({
        grammar: { status: 'temporarily_unavailable' },
        availability: {
          corpus: 'temporarily_unavailable',
          lane: 'unknown',
          mufradat: 'unknown',
        },
      }),
    ],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(
    http.get(`${quranEndpoint}/verses`, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('chapter') !== '1' || params.get('page') !== '1')
        return new HttpResponse(null, { status: 404 })
      return HttpResponse.json({
        verses: [
          {
            number: 1,
            arabic: 'بِسْمِ',
            translationHtml: 'Verse translation',
            words: [buildWord({ grammar: buildGrammarFixture() })],
          },
        ],
        translationName: 'Verse translator',
        nextPage: null,
      } satisfies VersesResponse)
    }),
  )

  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  expect(await details.findByText('Genitive')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Close word meaning' }))
  expect(word).toHaveAccessibleDescription('Source availability not reported.')
})

it('keeps the meaning visible when a verse-based grammar retry fails and can recover on another retry', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: { status: 'temporarily_unavailable' } })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(http.get(`${quranEndpoint}/verses`, () => pending.promise))
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  expect(details.getByRole('status')).toHaveTextContent('Loading grammar…')
  expect(details.getByText('In (the) name')).toBeVisible()
  pending.resolve(HttpResponse.json({}, { status: 503 }))
  expect(
    await details.findByText('Analysis temporarily unavailable.'),
  ).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  server.use(
    http.get(`${quranEndpoint}/verses`, () =>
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
    ),
  )
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  expect(await details.findByText('Genitive')).toBeVisible()
})

it('shows the negative particle and reports that it has no Corpus root', async () => {
  const chapter = importCorpus('(112:3:1:1)\tlamo\tNEG\tSTEM|POS:NEG|LEM:lam')
    .chapters['112']
  const { user, word } = await renderWords({
    chapter: 112,
    verseNumber: 3,
    verseWords: [
      buildWord({
        arabic: 'لَمْ',
        meaning: 'not',
        grammar: WordGrammarSchema.parse({
          status: 'available',
          segments: chapter?.words['112:3:1']?.segments,
        }),
      }),
    ],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  expect(await details.findByText('Stem · Negative particle')).toBeVisible()
  expect(details.getByText('No root assigned by the corpus.')).toBeVisible()
  expect(details.getByText('لَم')).toHaveAttribute('lang', 'ar')
})
