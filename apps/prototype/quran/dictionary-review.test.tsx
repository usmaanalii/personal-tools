import { render, screen } from '@testing-library/react'
import { expect, it, vi, onTestFinished } from 'vitest'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import { WordMufradat } from './word-mufradat'
import { WordDictionary } from './word-dictionary'
import { renderWords } from './test-utils/render-word-study'
import { buildSwitchableReaderAuth } from '../quran-vocabulary-tracker/test-utils/vocabulary-learning'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import { buildLaneEntry } from './test-utils/lane-entry'
import {
  buildMufradatEntry,
  buildMufradatWord,
} from './mufradat-fixtures.test-data'

it('exports separate Lane and Mufradāt flags at the same position and removes only the Lane flag', async () => {
  const user = userEvent.setup()
  const word = buildMufradatWord()
  const entry = buildLaneEntry('n20831', { headword: 'رحيم', root: 'رحم' })
  onTestFinished(() => localStorage.clear())
  const view = render(
    <WordMufradat
      word={word}
      reader={async () => ({ status: 'missing', items: [] })}
    />,
  )

  await user.click(await screen.findByText('Flag for review'))
  await user.click(screen.getByRole('button', { name: 'Save flag' }))
  view.rerender(
    <WordDictionary
      word={word}
      reader={async () => ({ items: [{ id: entry.id, entry }] })}
    />,
  )
  await user.click(await screen.findByText('Flag for review'))
  await user.type(screen.getByRole('textbox'), 'Wrong spelling')
  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  expect(getExportedFlags(2)).toMatchObject([
    { dictionary: 'mufradat', position: '1:1:4', status: 'missing', note: '' },
    {
      dictionary: 'lane',
      position: '1:1:4',
      status: 'available',
      articles: [entry.id],
      note: 'Wrong spelling',
    },
  ])

  await user.click(screen.getByRole('button', { name: 'Remove flag' }))

  expect(getExportedFlags(1)).toMatchObject([{ dictionary: 'mufradat' }])
})

it.each(['unknown', 'ambiguous'] as const)(
  'exports a Lane result with no entries as %s when the lookup reports that status',
  async (status) => {
    const user = userEvent.setup()
    onTestFinished(() => localStorage.clear())
    render(
      <WordDictionary
        word={buildMufradatWord()}
        reader={async () => ({ items: [], [status]: true })}
      />,
    )

    await user.click(await screen.findByText('Flag for review'))
    await user.click(screen.getByRole('button', { name: 'Save flag' }))

    expect(getExportedFlags(1)).toMatchObject([
      { dictionary: 'lane', status, articles: [] },
    ])
  },
)

function getExportedFlags(count: number): unknown {
  const link = screen.getByRole('link', { name: `Download flags (${count})` })
  const href = link.getAttribute('href') ?? ''

  return JSON.parse(decodeURIComponent(href.slice(href.indexOf(',') + 1)))
}

it('exports the Hans Wehr entry ID and omits definition text', async () => {
  vi.stubEnv('VITE_HANS_WEHR', 'local')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  const entry = {
    id: 12,
    word: 'اسم',
    definition: 'ism · name',
    match: 'headword',
  }
  server.use(http.get('*/__hans-wehr', () => HttpResponse.json([entry])))

  const user = await openHansReview()
  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  const flags = getExportedFlags(1)

  expect(flags).toMatchObject([
    { dictionary: 'hans-wehr', status: 'available', articles: [entry.id] },
  ])
  expect(JSON.stringify(flags)).not.toContain(entry.definition)
})

it('exports a scan flag when a signed-in reader has no private Hans Wehr dictionary', async () => {
  const { auth } = buildSwitchableReaderAuth()
  server.use(
    http.post('*/rest/v1/rpc/quran_reader_hans_wehr_lookup', () =>
      HttpResponse.json(null),
    ),
  )

  const user = await openHansReview({ auth })
  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  expect(getExportedFlags(1)).toMatchObject([
    { dictionary: 'hans-wehr', status: 'scan', articles: [] },
  ])
})

it('flags an unverified Hans Wehr word without inventing a lookup', async () => {
  const user = await openHansReview({
    verseWords: [buildWord({ grammar: { status: 'unavailable' } })],
  })

  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  expect(getExportedFlags(1)).toMatchObject([
    { dictionary: 'hans-wehr', status: 'unknown', lookups: [], articles: [] },
  ])
})

async function openHansReview(options: Parameters<typeof renderWords>[0] = {}) {
  const selected = buildWord({ grammar: buildGrammarFixture() })
  const { user, word } = await renderWords({
    verseWords: [selected],
    ...options,
  })

  onTestFinished(() => {
    window.history.pushState({}, '', '/')
    localStorage.clear()
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Hans Wehr' }))
  await user.click(await screen.findByText('Flag for review'))

  return user
}

it('exports the root and position for a guest Hans Wehr scan without claiming an article match', async () => {
  const user = await openHansReview()

  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  expect(getExportedFlags(1)).toMatchObject([
    {
      dictionary: 'hans-wehr',
      status: 'scan',
      position: '1:1:1',
      articles: [],
      lookups: [{ root: 'سمو' }],
    },
  ])
})

it('removes a flag on a missing result and drops its download link', async () => {
  const user = userEvent.setup()
  onTestFinished(() => localStorage.clear())
  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'missing', items: [] })}
    />,
  )

  await user.click(await screen.findByText('Flag for review'))
  await user.click(screen.getByRole('button', { name: 'Save flag' }))
  await user.click(screen.getByRole('button', { name: 'Remove flag' }))

  expect(screen.getByText('Flag removed.')).toBeVisible()
  expect(screen.queryByRole('link', { name: /Download flags/ })).toBeNull()
})

it('keeps the dictionary readable when browser storage is blocked', async () => {
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage blocked')
  })

  onTestFinished(() => read.mockRestore())
  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'missing', items: [] })}
    />,
  )

  expect(await screen.findByText(/No verified Mufradāt/)).toBeVisible()
  expect(
    screen.getByText('Review flags are unavailable in this browser.'),
  ).toBeVisible()
})

it('preserves the draft and reports an unsuccessful save when storage is full', async () => {
  const user = userEvent.setup()
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new Error('Storage full')
    })

  onTestFinished(() => write.mockRestore())
  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'missing', items: [] })}
    />,
  )

  await user.click(await screen.findByText('Flag for review'))
  await user.type(screen.getByRole('textbox'), 'Missing')
  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  expect(
    screen.getByText('Could not save changes in this browser.'),
  ).toBeVisible()
  expect(screen.getByRole('textbox')).toHaveValue('Missing')
})

it('restores a saved review note and exports the word, lookup and article together', async () => {
  const user = userEvent.setup()
  const word = buildMufradatWord()
  const entry = buildMufradatEntry('jk-l5840')
  const panel = (
    <WordMufradat
      word={word}
      reader={async () => ({ status: 'available', items: [entry] })}
    />
  )

  onTestFinished(() => localStorage.clear())
  const first = render(panel)

  await user.click(await screen.findByText('Flag for review'))
  await user.type(
    screen.getByRole('textbox', { name: 'Review note' }),
    'Check the quote',
  )
  await user.click(screen.getByRole('button', { name: 'Save flag' }))
  first.unmount()
  render(panel)
  await user.click(await screen.findByText('Flagged for review'))

  expect(screen.getByRole('textbox')).toHaveValue('Check the quote')
  const link = screen.getByRole('link', { name: 'Download flags (1)' })

  expect(link).toHaveAttribute('download', 'dictionary-flags.json')
  expect(getExportedFlags(1)).toEqual([
    {
      dictionary: 'mufradat',
      position: '1:1:4',
      arabic: word.arabic,
      lookups: [{ root: 'رحم', lemma: 'رَحِيم' }],
      articles: [entry.id],
      status: 'available',
      note: 'Check the quote',
    },
  ])
})
