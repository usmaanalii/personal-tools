/// <reference lib="es2024.promise" />
import { screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import {
  buildGrammarResponse,
  occurrence,
} from './test-utils/occurrence-dictionaries'
import { WordGrammarSchema } from '@scratch-pages/api-contracts/quran'
import { server } from '../src/test-server'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import { renderWords } from './test-utils/render-word-study'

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

it('focuses the recovered grammar and keeps the selected verse and meaning visible', async ({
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
    http.get(
      '*/functions/v1/quran-reader/v3/chapters/2/verses/21/words/1',
      ({ request }) => {
        requests.push(new URL(request.url).search)

        return pending.promise
      },
    ),
  )
  const retry = details.getByRole('button', { name: 'Retry grammar' })
  await user.click(retry)
  expect(requests).toEqual(['?include=grammar'])
  expect(details.getByRole('status')).toHaveTextContent('Loading grammar…')
  const analysis = details.getByRole('region', { name: 'Grammar analysis' })
  expect(analysis).not.toContainElement(details.getByRole('status'))
  expect(analysis).toHaveAttribute('aria-busy', 'true')
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(details.getByText('Al-Baqarah · Verse 21')).toBeVisible()
  expect(retry).toHaveAttribute('aria-disabled', 'true')
  expect(retry).toHaveFocus()
  pending.resolve(
    HttpResponse.json(
      buildGrammarResponse(buildWord({ chapter: 2, verse: 21 })),
    ),
  )
  expect(await details.findByText('Genitive')).toBeVisible()
  expect(requests).toEqual(['?include=grammar'])
  expect(analysis).toHaveAttribute('aria-busy', 'false')
  expect(details.getByText('Al-Baqarah · Verse 21')).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  expect(
    details.getByRole('region', { name: 'Grammar analysis' }),
  ).toHaveFocus()
})

it('updates the Corpus indicator after grammar recovery and preserves dictionary indicators', async () => {
  const { user, word } = await renderWords({
    verseWords: [
      buildWord({
        grammar: { status: 'temporarily_unavailable' },
        availability: {
          corpus: 'temporarily_unavailable',
          lane: 'indexed',
          mufradat: 'indexed',
        },
      }),
    ],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(
    http.get(occurrence, () => HttpResponse.json(buildGrammarResponse())),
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

it('clears the Corpus outage and keeps unknown dictionary availability after recovery', async () => {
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
    http.get(occurrence, () => HttpResponse.json(buildGrammarResponse())),
  )

  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  expect(await details.findByText('Genitive')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Close word meaning' }))
  expect(word).toHaveAccessibleDescription(
    'Corpus: Available. Lane: Unknown. Mufradāt: Unknown.',
  )
})

it('keeps the meaning visible until a second grammar retry succeeds', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: { status: 'temporarily_unavailable' } })],
  })
  await user.click(word)
  const details = within(screen.getByRole('dialog'))
  server.use(http.get(occurrence, () => pending.promise))
  await user.click(details.getByRole('button', { name: 'Retry grammar' }))
  expect(details.getByRole('status')).toHaveTextContent('Loading grammar…')
  expect(details.getByText('In (the) name')).toBeVisible()
  pending.resolve(HttpResponse.json({}, { status: 503 }))
  expect(
    await details.findByText('Analysis temporarily unavailable.'),
  ).toBeVisible()
  expect(details.getByText('In (the) name')).toBeVisible()
  server.use(
    http.get(occurrence, () => HttpResponse.json(buildGrammarResponse())),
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
  const details = within(screen.getByRole('tabpanel', { name: 'Grammar' }))
  expect(await details.findByText('Stem · Negative particle')).toBeVisible()
  expect(details.getByText('No root assigned by the corpus.')).toBeVisible()
  expect(details.getByText('لَم')).toHaveAttribute('lang', 'ar')
})
