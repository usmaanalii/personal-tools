import { render, screen, within } from '@testing-library/react'
import { expect, it, vi, onTestFinished } from 'vitest'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import App from '../src/app/app'
import { buildDictionaries } from './test-utils/occurrence-dictionaries'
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

const flagsEndpoint = '*/rest/v1/quran_reader_dictionary_flags'

async function openQueue() {
  const { auth } = buildSwitchableReaderAuth()
  const user = userEvent.setup()
  window.history.pushState({}, '', '/quran-translation-grammar/')
  onTestFinished(() => window.history.pushState({}, '', '/'))
  render(<App auth={auth} />)

  await screen.findByRole('textbox', { name: 'Arabic word' })

  await user.click(screen.getByRole('button', { name: 'Page menu' }))
  const menu = screen.getByRole('dialog', { name: 'Menu' })
  await user.click(within(menu).getByRole('button', { name: 'Review flags' }))

  return user
}

it('keeps an unconfirmed resolution visible until refreshing from the other device', async () => {
  const flag = buildAccountFlag()
  server.use(
    http.get(flagsEndpoint, () => HttpResponse.json([flag]), { once: true }),
    http.get(flagsEndpoint, () => HttpResponse.json([])),
    http.patch(flagsEndpoint, () => HttpResponse.json([])),
  )

  const user = await openQueue()

  await user.click(
    await screen.findByRole('button', { name: 'Resolve Hans Wehr 1:1:1' }),
  )

  expect(await screen.findByText(/Could not update the flag/)).toBeVisible()
  expect(screen.getByText(flag.note)).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Refresh flags' }))

  expect(await screen.findByText('No open flags.')).toBeVisible()
  expect(screen.queryByText(/Could not update the flag/)).toBeNull()
})

it('retries an unavailable lookup and keeps a rejected save private with its draft intact', async () => {
  server.use(
    http.get(flagsEndpoint, () => new HttpResponse(null, { status: 503 }), {
      once: true,
    }),
    http.get(flagsEndpoint, () => HttpResponse.json([])),
    http.post(flagsEndpoint, () => new HttpResponse(null, { status: 403 })),
  )

  const user = await openAccountScan()

  await user.click(await screen.findByRole('button', { name: 'Retry flags' }))
  await user.click(await screen.findByText('Flag for review'))
  const note = screen.getByRole('textbox', { name: 'Review note' })
  await user.type(note, 'Private')
  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  expect(
    await screen.findByText('Could not save changes to your account.'),
  ).toBeVisible()
  expect(note).toHaveValue('Private')
  expect(localStorage.getItem('quran.mufradat.review.v1')).toBeNull()
})

it('loads only this word and dictionary and offers to reopen a resolved flag when saving', async () => {
  const flag = { ...buildAccountFlag(), resolved: true }
  server.use(
    http.get(flagsEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (
        params.get('dictionary') !== 'eq.hans-wehr' ||
        params.get('position') !== 'eq.1:1:1'
      )
        return HttpResponse.json([])

      return HttpResponse.json([flag])
    }),
    http.patch(flagsEndpoint, async ({ request }) => {
      expect(await request.json()).toMatchObject({
        resolved: false,
        note: flag.note,
      })

      return HttpResponse.json([buildAccountFlag()])
    }),
  )

  const user = await openAccountScan()

  await user.click(await screen.findByText('Resolved flag'))
  await user.click(screen.getByRole('button', { name: 'Save and reopen' }))

  expect(await screen.findByText('Flagged for review')).toBeVisible()
})

it('loads beyond the first page of flags and exports the whole account from Review flags', async () => {
  const flags = Array.from({ length: 101 }, (_, index) => ({
    ...buildAccountFlag(),
    position: `2:${index + 1}:1`,
    note: 'Note ' + (index + 1),
  }))

  server.use(
    http.get(flagsEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      const offset = Number(params.get('offset'))
      const limit = Number(params.get('limit') ?? 100)

      return HttpResponse.json(flags.slice(offset, offset + limit))
    }),
  )

  await openQueue()

  expect(await screen.findByText('Open (101)')).toBeVisible()
  expect(screen.getByText('Note 101')).toBeVisible()
  expect(getExportedFlags(101)).toEqual(flags)
})

it('opens the flagged word and dictionary from Menu without a separate Review flags button', async () => {
  const flag = {
    ...buildAccountFlag(),
    dictionary: 'lane',
    position: '11:41:4',
    arabic: 'بِسْمِ',
    lookups: [{ lemma: 'اسم', root: 'سمو' }],
  }

  const details = buildDictionaries()
  server.use(
    http.get(flagsEndpoint, () => HttpResponse.json([flag])),
    http.get('*/chapters/11/verses/41/words/4', () =>
      HttpResponse.json({
        ...details,
        word: { ...details.word, chapter: 11, verse: 41, position: 4 },
      }),
    ),
  )

  const user = await openQueue()

  expect(await screen.findByText('سمو')).toBeVisible()
  expect(screen.getByText('Scan only')).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Open aayah 11:41, word 4' }),
  )

  expect(await screen.findByText('Entry n20831')).toBeVisible()
  expect(
    screen.getByRole('tab', { name: 'Lane’s', selected: true }),
  ).toBeVisible()
  expect(screen.getByLabelText('Arabic word')).toHaveValue(flag.arabic)
  expect(screen.getByText('11:41 · Word 4')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Review flags' })).toBeNull()
})

it('reviews all three dictionaries together and resolves and reopens just the Lane flag', async () => {
  const flag = buildAccountFlag()
  const lane = {
    ...flag,
    dictionary: 'lane',
    note: 'Check citation',
    articles: ['n20831'],
  }

  const mufradat = { ...flag, dictionary: 'mufradat', note: 'Article split' }
  server.use(
    http.get(flagsEndpoint, () => HttpResponse.json([flag, lane, mufradat])),
    http.patch(flagsEndpoint, async ({ request }) => {
      const params = new URL(request.url).searchParams
      expect(params.get('dictionary')).toBe('eq.lane')
      expect(params.get('position')).toBe('eq.1:1:1')
      const body = await request.json()
      expect(body).toEqual({ resolved: expect.any(Boolean) })

      return HttpResponse.json([Object.assign({}, lane, body)])
    }),
  )

  const user = await openQueue()

  expect(await screen.findByText('Check citation')).toBeVisible()
  expect(screen.getByText('From my phone')).toBeVisible()
  expect(screen.getByText('Article split')).toBeVisible()
  expect(screen.getByText(/n20831/)).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Resolve Lane’s 1:1:1' }))

  expect(await screen.findByText('Open (2)')).toBeVisible()
  expect(screen.queryByText('Check citation')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Resolved (1)' }))
  await user.click(screen.getByRole('button', { name: 'Reopen Lane’s 1:1:1' }))

  expect(await screen.findByText('Open (3)')).toBeVisible()
  expect(screen.getByText('No resolved flags.')).toBeVisible()
})

function buildAccountFlag() {
  return {
    dictionary: 'hans-wehr',
    position: '1:1:1',
    arabic: 'اسم',
    lookups: [{ root: 'سمو' }],
    articles: [],
    status: 'scan',
    note: 'From my phone',
    resolved: false,
  }
}

it('restores a note from another device, edits it and removes only that dictionary flag', async () => {
  const flag = buildAccountFlag()
  const saved = { ...flag, note: 'Updated' }
  server.use(
    http.get(flagsEndpoint, () => HttpResponse.json([flag])),
    http.patch(flagsEndpoint, async ({ request }) => {
      expect(await request.json()).toMatchObject({ note: 'Updated' })
      expect(new URL(request.url).searchParams.get('dictionary')).toBe(
        'eq.hans-wehr',
      )

      return HttpResponse.json([saved])
    }),
    http.delete(flagsEndpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      expect(params.get('dictionary')).toBe('eq.hans-wehr')
      expect(params.get('position')).toBe('eq.1:1:1')

      return HttpResponse.json([saved])
    }),
  )

  const user = await openAccountScan()

  await user.click(await screen.findByText('Flagged for review'))
  const note = screen.getByRole('textbox', { name: 'Review note' })
  expect(note).toHaveValue(flag.note)

  await user.clear(note)
  await user.type(note, 'Updated')
  await user.click(screen.getByRole('button', { name: 'Update flag' }))

  expect(await screen.findByText('Flag saved to your account.')).toBeVisible()
  expect(getExportedFlags(1)).toEqual([saved])

  await user.click(screen.getByRole('button', { name: 'Remove flag' }))

  expect(await screen.findByText('Flag removed.')).toBeVisible()
  expect(screen.queryByRole('link', { name: /Download flags/ })).toBeNull()
})

it('saves and exports a private scan flag without copying browser notes or requiring a Hans Wehr dictionary', async () => {
  const key = 'quran.mufradat.review.v1'
  localStorage.setItem(key, 'browser-only')
  server.use(
    http.get(flagsEndpoint, ({ request }) => {
      expect(request.headers.get('authorization')).toBe('Bearer first-session')

      return HttpResponse.json([])
    }),
    http.post(flagsEndpoint, async ({ request }) => {
      expect(request.headers.get('authorization')).toBe('Bearer first-session')
      const flag = await request.json()
      expect(flag).toMatchObject({
        dictionary: 'hans-wehr',
        position: '1:1:1',
        note: 'Check scan',
      })

      return HttpResponse.json([flag])
    }),
  )

  const user = await openAccountScan()
  await user.click(await screen.findByText('Flag for review'))
  await user.type(
    screen.getByRole('textbox', { name: 'Review note' }),
    'Check scan',
  )
  await user.click(screen.getByRole('button', { name: 'Save flag' }))

  expect(await screen.findByText('Flag saved to your account.')).toBeVisible()
  expect(localStorage.getItem(key)).toBe('browser-only')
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

async function openAccountScan() {
  const { auth } = buildSwitchableReaderAuth()
  server.use(
    http.post('*/rest/v1/rpc/quran_reader_hans_wehr_lookup', () =>
      HttpResponse.json(null),
    ),
  )

  return openHansTab({ auth })
}

async function openHansTab(options: Parameters<typeof renderWords>[0] = {}) {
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

  return user
}

async function openHansReview(options: Parameters<typeof renderWords>[0] = {}) {
  const user = await openHansTab(options)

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
