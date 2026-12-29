import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi, onTestFinished } from 'vitest'
import {
  buildMufradatEntry,
  buildMufradatWord,
} from './mufradat-fixtures.test-data'
import { WordMufradat } from './word-mufradat'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import { renderWords } from './test-utils/render-word-study'
import { buildDictionaryWord, buildLaneEntry } from './test-utils/lane-entry'
import type { HansWehrEntry } from './hans-wehr-data'
import { WordDictionary } from './word-dictionary'

it('shows the doubled y in Lane’s pronunciation for إِيَّا', async () => {
  const word = buildDictionaryWord()
  const lemma = 'إِيَّا'
  const entry = buildLaneEntry('n20831', { headword: lemma })

  if (word.grammar?.status !== 'available')
    throw new Error('Missing fixture grammar')

  const segments = word.grammar.segments.map((segment) => ({
    ...segment,
    lemma,
  }))

  render(
    <WordDictionary
      word={{ ...word, grammar: { status: 'available', segments } }}
      reader={async () => ({
        items: [{ entry, id: entry.id, match: { kind: 'lemma', key: lemma } }],
      })}
    />,
  )

  expect(await screen.findByRole('heading', { name: 'iyyā' })).toBeVisible()
})

async function openEntries(entries: readonly HansWehrEntry[]) {
  vi.stubEnv('VITE_HANS_WEHR', 'local')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })
  server.use(http.get('*/__hans-wehr', () => HttpResponse.json(entries)))
  const { user, word } = await renderWords({
    verseWords: [buildDictionaryWord()],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Hans Wehr' }))

  return user
}

it('opens a printed cross-reference only for the same spelling, root and reading', async () => {
  const user = await openEntries([
    { id: 1, word: 'اسم', match: 'headword', definition: 'اسم ism see سمو' },
    {
      id: 2,
      word: 'سمو',
      match: 'root',
      definition: 'اسم (سمو) asam other reading',
    },
    {
      id: 3,
      word: 'سمو',
      match: 'root',
      definition: ' اسم (سمو) ism name; designation',
    },
  ])

  const link = await screen.findByText('Read referenced entry')
  expect(screen.getByText('name; designation')).not.toBeVisible()

  await user.click(link)
  expect(screen.getByText('name; designation')).toBeVisible()
  expect(screen.getByText(/other reading/)).not.toBeVisible()
})

it('separates a printed pronunciation from a spelling-only Hans Wehr match', async () => {
  await openEntries([
    {
      id: 1,
      word: 'اسم',
      match: 'headword',
      definition: 'اسم usam a different pronunciation',
    },
  ])

  expect(await screen.findByText('usam')).toBeVisible()
  expect(screen.getByText('Spelling match')).toBeVisible()
  expect(screen.getByText('a different pronunciation')).toBeVisible()
  expect(screen.queryByText('Reading match')).toBeNull()
})

it('lists other pronunciations of one spelling without claiming a reading match', async () => {
  const user = await openEntries([
    {
      id: 1,
      word: 'اسم',
      match: 'headword',
      definition: 'اسم asam first sense',
    },
    {
      id: 2,
      word: 'اسم',
      match: 'headword',
      definition: 'اسم usam second sense',
    },
  ])

  expect(await screen.findByText('Same spelling')).toBeVisible()
  expect(screen.queryByText('Reading match')).toBeNull()
  expect(screen.queryByRole('article')).toBeNull()

  await user.click(
    screen.getByRole('button', { name: /^2 usam.*second sense/ }),
  )
  expect(screen.getByRole('article')).toHaveTextContent('second sense')
})

it('continues the chosen Arabic article after its opening and keeps the complete source available', async () => {
  const user = userEvent.setup()
  const items = [
    buildMufradatEntry('jk-l5840', {
      headword: 'رحيم',
      paragraphs: ['رحيم : أول المقالة'],
      mentions: [],
      quotes: [],
    }),
    buildMufradatEntry('jk-l7446', {
      headword: 'رحيم',
      paragraphs: ['رحيم : بداية أخرى ، وهذه تتمتها .'],
      mentions: [],
      quotes: [],
    }),
  ]

  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'ambiguous', items })}
    />,
  )
  await user.click(
    await screen.findByRole('button', { name: '2 بداية أخرى …' }),
  )

  expect(screen.getByText('وهذه تتمتها .')).toBeVisible()
  await user.click(
    screen.getByRole('button', { name: 'Read full Arabic entry' }),
  )
  expect(screen.getByText(items[1]?.paragraphs[0] ?? '')).toBeVisible()
})

it('shows numbered Arabic openings for the same headword and opens only the requested article', async () => {
  const user = userEvent.setup()
  const items = [
    buildMufradatEntry('jk-l5840', {
      headword: 'رحيم',
      paragraphs: ['رحيم أول'],
      mentions: [],
      quotes: [],
    }),
    buildMufradatEntry('jk-l7446', {
      headword: 'رحيم',
      paragraphs: ['رحيم ثان'],
      mentions: [],
      quotes: [],
    }),
  ]

  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'ambiguous', items })}
    />,
  )

  expect(await screen.findByText('Same headword')).toBeVisible()
  expect(screen.queryByRole('article')).toBeNull()
  expect(screen.getByText('رحيم أول')).toHaveAttribute('dir', 'rtl')

  await user.click(screen.getByRole('button', { name: '2 رحيم ثان' }))
  expect(screen.getByRole('article')).toHaveTextContent('رحيم ثان')
  expect(screen.getByRole('button', { name: '1 رحيم أول' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
})
