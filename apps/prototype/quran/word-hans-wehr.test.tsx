import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, it } from 'vitest'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import { server } from '../src/test-server'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import {
  buildDictionaries,
  occurrence,
} from './test-utils/occurrence-dictionaries'
import { renderWords } from './test-utils/render-word-study'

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
