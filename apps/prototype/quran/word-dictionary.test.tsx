/// <reference lib="es2024.promise" />
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  buildLanePage,
  buildWord,
} from '@prototype/src/features/quran/quran-fixtures.test-data'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import {
  WordGrammarSchema,
  type LaneMatch,
} from '@scratch-pages/api-contracts/quran'
import { WordDictionary } from './word-dictionary'
import { buildLaneEntry } from './test-utils/lane-entry'

const endpoint = '*/functions/v1/quran-reader/v3/dictionaries/lane/entries'

it('shows the matching reading of مِنْ before the conflicting مَنْ lemma candidate', async () => {
  const lemma = 'مِن'
  const stem = {
    kind: 'stem',
    arabic: lemma,
    lemma,
    root: null,
    partOfSpeech: 'Preposition',
    features: [],
  }
  const word = buildWord({
    grammar: WordGrammarSchema.parse({ status: 'available', segments: [stem] }),
  })
  const items = ['مَنْ', 'مِنْ'].map((headword, index) => {
    const entry = buildLaneEntry(`n${43716 + index}`, {
      headword,
      root: 'من',
    })

    return {
      id: entry.id,
      entry,
      match: { kind: 'lemma' as const, key: lemma },
    }
  })

  render(<WordDictionary word={word} reader={async () => ({ items })} />)

  const article = within(await screen.findByRole('article', { name: 'مِنْ' }))

  expect(article.getByText(/Lemma match/)).toHaveTextContent('مِن')
  expect(article.getAllByText(/مِن$/u)).toHaveLength(1)
  expect(screen.getByText('Entry n43717')).toBeVisible()
  expect(screen.getByText('Entry n43716')).not.toBeVisible()
})

it('shows an inflected heading as a related verb form ahead of other root entries', async () => {
  const root = 'نزل'
  const stem = {
    kind: 'stem',
    arabic: 'أُنزِلَ',
    lemma: 'أَنزَلَ',
    root,
    partOfSpeech: 'Verb',
    features: ['Verb form IV'],
  }
  const word = buildWord({
    grammar: WordGrammarSchema.parse({ status: 'available', segments: [stem] }),
  })
  const headword = 'أَنْزَلَتْ'
  const entry = buildLaneEntry('n43923', {
    root,
    headword,
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [
          { text: '4', lang: null, emphasis: false },
          { text: headword, lang: 'ar', emphasis: false },
        ],
      },
    ],
  })
  const other = buildLaneEntry('n43922', { root, headword: 'مَنْزِلٌ' })
  const items = [other, entry].map((item) => ({
    id: item.id,
    entry: item,
    match: { kind: 'root' as const, key: root },
  }))

  render(<WordDictionary word={word} reader={async () => ({ items })} />)

  expect(await screen.findByText('Related verb form')).toBeVisible()
  expect(screen.queryByText(/Reading match/)).not.toBeInTheDocument()
  expect(screen.getByText('Entry n43922')).not.toBeVisible()
})

it('marks the razor heading for Moses as unconfirmed without a matching root', async () => {
  const lemma = 'مُوسَىٰ'
  const stem = {
    kind: 'stem',
    arabic: lemma,
    lemma,
    root: null,
    partOfSpeech: 'Proper noun',
    features: [],
  }
  const word = buildWord({
    grammar: WordGrammarSchema.parse({ status: 'available', segments: [stem] }),
  })
  const entry = buildLaneEntry('n39046', { root: 'موس', headword: 'مُوسَى' })
  const match: LaneMatch = { kind: 'lemma', key: lemma }

  render(
    <WordDictionary
      word={word}
      reader={async () => ({ items: [{ entry, id: entry.id, match }] })}
    />,
  )

  expect(await screen.findByText(/Unconfirmed spelling/)).toHaveTextContent(
    'Unconfirmed spelling · مُوسَىٰ',
  )
  expect(
    screen.queryByText(/Reading match|Lemma match/),
  ).not.toBeInTheDocument()
})

function buildDictionaryWord() {
  const segments = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']?.words['1:1:1']?.segments
  return buildWord({
    grammar: WordGrammarSchema.parse({ status: 'available', segments }),
  })
}

function serveSelectedEntry(
  selectedEntry = buildLaneEntry(),
  match?: LaneMatch,
) {
  server.use(
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      if (
        query.get('root') !== 'سمو' ||
        query.get('lemma') !== 'ٱسْم' ||
        request.headers.get('apikey') !== 'sb_publishable_test_only'
      ) {
        return new HttpResponse(null, { status: 400 })
      }
      return HttpResponse.json(
        buildLanePage({
          entries: [{ id: selectedEntry.id, entry: selectedEntry, match }],
        }),
      )
    }),
  )
}

it('keeps Lane’s root-only results closed and shows their senses on request', async () => {
  const user = userEvent.setup()
  serveSelectedEntry(buildLaneEntry('n20832', { headword: 'سُمُوٌّ' }), {
    kind: 'root',
    key: 'سمو',
  })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(
    await screen.findByText('No direct match. These entries share the root.'),
  ).toBeVisible()
  expect(screen.getByText('Entry n20832')).not.toBeVisible()

  await user.click(screen.getByText('Related entries (1)'))

  expect(screen.getByText('Entry n20832')).toBeVisible()
  expect(screen.getByText(/Related to root/)).toHaveTextContent('سمو')
})

it('groups dictionary attribution and entry links in Dictionary sources', async () => {
  const selectedEntry = buildLaneEntry()
  serveSelectedEntry(selectedEntry)
  render(<WordDictionary word={buildDictionaryWord()} />)
  const article = within(await screen.findByRole('article', { name: 'اِسْمٌ' }))
  expect(article.getByText('Match basis unavailable.')).toBeVisible()
  expect(
    article.queryByText(/Lemma match|Related to root/),
  ).not.toBeInTheDocument()
  expect(article.getByText('Entry n20831')).toBeVisible()
  expect(
    article.queryByRole('link', { name: /Original XML/ }),
  ).not.toBeInTheDocument()
  const sources = within(screen.getByLabelText('Dictionary sources'))
  const original = sources.getByRole('link', { name: 'Original XML · n20831' })
  expect(original).toBeVisible()
  expect(original).toHaveAttribute('href', selectedEntry.sourceUrl)
  expect(
    sources.getByText(/Dictionary senses are not the contextual verse meaning/),
  ).toBeVisible()
  const licence = sources.getByRole('link', { name: 'CC BY-SA 3.0 US' })
  expect(licence).toBeVisible()
  expect(licence).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/3.0/us/',
  )
})

it('shows all senses for the selected lemma before the source controls and match guidance', async () => {
  serveSelectedEntry(buildLaneEntry(), { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findByText('The name of a thing.')).toBeVisible()
  const article = within(screen.getByRole('article', { name: 'اِسْمٌ' }))
  expect(article.getByText('Sense 2')).toBeVisible()
  expect(
    article.queryByRole('button', { name: 'Read full entry' }),
  ).not.toBeInTheDocument()
  expect(article.getByRole('heading', { name: /اِسْمٌ/ })).toHaveAttribute(
    'lang',
    'ar',
  )
  expect(article.getByText(/Lemma match/)).toHaveTextContent(
    'Lemma match · ٱسْم',
  )
  expect(article.getByText('ٱسْم', { exact: true })).toHaveAttribute(
    'lang',
    'ar',
  )
  const secondSense = article.getByText('Sense 2')
  expect(secondSense).toAppearBefore(
    article.getByRole('button', { name: 'Show source abbreviations' }),
  )
  expect(secondSense).toAppearBefore(screen.getByText(/Root-related entries/))
  expect(article.queryByText('Reading match')).toBeNull()
})

it('restores Lane’s source abbreviations in place without hiding later senses', async () => {
  serveSelectedEntry(buildLaneEntry(), { kind: 'lemma', key: 'ٱسْم' })
  const user = userEvent.setup()
  render(<WordDictionary word={buildDictionaryWord()} />)
  const article = await screen.findByRole('article', { name: 'اِسْمٌ' })

  expect(article).not.toHaveTextContent('Msb')

  await user.click(
    within(article).getByRole('button', { name: 'Show source abbreviations' }),
  )

  expect(article).toHaveTextContent('The name of a thing. (S, M, Msb, K.)')
  expect(within(article).getByText('Sense 2')).toBeVisible()
})

it('shows the remaining senses as safe text when Read full entry is selected', async () => {
  serveSelectedEntry()
  const user = userEvent.setup()
  render(<WordDictionary word={buildDictionaryWord()} />)
  const article = within(await screen.findByRole('article', { name: 'اِسْمٌ' }))

  await user.click(article.getByRole('button', { name: 'Read full entry' }))

  expect(article.getByText('Sense 2')).toBeVisible()
  expect(
    article.getByText('<img src=x onerror=alert(1)> More senses.'),
  ).toBeVisible()
  expect(article.queryByRole('img')).not.toBeInTheDocument()
})

it('reuses the dictionary entry when its word is selected again', async () => {
  const requests: string[] = []
  server.use(
    http.get(endpoint, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json(
        buildLanePage({
          entries: [
            {
              id: 'n20831',
              entry: buildLaneEntry(),
              match: { kind: 'lemma', key: 'ٱسْم' },
            },
          ],
        }),
      )
    }),
  )
  const view = render(<WordDictionary word={buildDictionaryWord()} />)
  expect(await screen.findByRole('article', { name: 'اِسْمٌ' })).toBeVisible()
  view.rerender(
    <WordDictionary
      word={buildWord({ position: 2, grammar: { status: 'unavailable' } })}
    />,
  )
  expect(
    await screen.findByText(
      'Verified morphology is unavailable for this word.',
    ),
  ).toBeVisible()
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
  view.rerender(<WordDictionary word={buildDictionaryWord()} />)
  expect(await screen.findByRole('article', { name: 'اِسْمٌ' })).toBeVisible()
  expect(screen.getByText(/Lemma match/)).toHaveTextContent('Lemma match · ٱسْم')
  expect(requests).toHaveLength(1)
})

it('focuses Lane’s dictionary and reports no verified entry after retry', async ({
  onTestFinished,
}) => {
  server.use(http.get(endpoint, () => new HttpResponse(null, { status: 503 })))
  const user = userEvent.setup()
  render(<WordDictionary word={buildDictionaryWord()} />)
  expect(
    await screen.findByText('Dictionary temporarily unavailable.'),
  ).toBeVisible()
  const response = Promise.withResolvers<Response>()
  onTestFinished(() =>
    response.resolve(new HttpResponse(null, { status: 503 })),
  )
  const requests: string[] = []
  server.use(
    http.get(endpoint, ({ request }) => {
      requests.push(request.url)
      return response.promise
    }),
  )
  const retry = screen.getByRole('button', { name: 'Retry dictionary' })
  await user.click(retry)
  await user.click(retry)
  expect(retry).toHaveFocus()
  expect(requests).toHaveLength(1)
  response.resolve(HttpResponse.json(buildLanePage({ entries: [] })))
  expect(
    await screen.findByText(
      'No verified Lane’s entry is available for this word.',
    ),
  ).toBeVisible()
  expect(
    screen.getByRole('region', { name: 'Lane’s dictionary' }),
  ).toHaveFocus()
  expect(
    screen.queryByText('Dictionary temporarily unavailable.'),
  ).not.toBeInTheDocument()
})

it('keeps loaded entries visible until the missing dictionary entry loads on retry', async ({
  onTestFinished,
}) => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json(
        buildLanePage({
          entries: [
            {
              id: 'n20811',
              entry: buildLaneEntry('n20811'),
              match: { kind: 'root', key: 'سمو' },
            },
            { id: 'n20831', entry: null },
          ],
        }),
      ),
    ),
  )
  const user = userEvent.setup()
  render(<WordDictionary word={buildDictionaryWord()} />)
  expect(await screen.findByRole('article', { name: 'اسم آخر' })).toBeVisible()
  expect(
    within(screen.getByRole('article', { name: 'اسم آخر' })).getByText(
      /Related to root/,
    ),
  ).toHaveTextContent('Related to root · سمو')
  expect(screen.queryByText(/Lemma match/)).not.toBeInTheDocument()
  expect(
    await screen.findByText('Entry n20831 is temporarily unavailable.'),
  ).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent(
    'Some dictionary entries are temporarily unavailable.',
  )
  expect(
    within(screen.getByLabelText('Dictionary sources')).getByText(
      'Entry n20831 is temporarily unavailable.',
    ),
  ).toBeVisible()
  const response = Promise.withResolvers<Response>()
  onTestFinished(() =>
    response.resolve(new HttpResponse(null, { status: 503 })),
  )
  server.use(http.get(endpoint, () => response.promise))
  await user.click(screen.getByRole('button', { name: 'Retry dictionary' }))
  expect(screen.getByText('Loading dictionary…')).toHaveAttribute(
    'role',
    'status',
  )
  expect(
    screen.getByRole('button', { name: 'Retry dictionary' }),
  ).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('article', { name: 'اسم آخر' })).toBeVisible()
  response.resolve(
    HttpResponse.json(
      buildLanePage({
        entries: [
          {
            id: 'n20811',
            entry: buildLaneEntry('n20811'),
            match: { kind: 'root', key: 'سمو' },
          },
          {
            id: 'n20831',
            entry: buildLaneEntry(),
            match: { kind: 'root', key: 'سمو' },
          },
        ],
      }),
    ),
  )
  expect(await screen.findByRole('article', { name: 'اِسْمٌ' })).toBeVisible()
  expect(screen.getByRole('article', { name: 'اسم آخر' })).toBeVisible()
  expect(screen.getAllByText(/Related to root/)).toHaveLength(2)
  expect(
    screen.queryByText('Entry n20831 is temporarily unavailable.'),
  ).not.toBeInTheDocument()
})

it('reports unavailable morphology when the grammar is unverified', async () => {
  const requests: string[] = []
  server.use(
    http.get(endpoint, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json(buildLanePage({ entries: [] }))
    }),
  )
  render(
    <WordDictionary
      word={buildWord({ arabic: 'اِسْمٌ', grammar: { status: 'unavailable' } })}
    />,
  )
  expect(
    await screen.findByText(
      'Verified morphology is unavailable for this word.',
    ),
  ).toHaveAttribute('role', 'status')
  expect(requests).toEqual([])
})

it('requests each distinct stem lookup once and ignores affix roots', async () => {
  const selected = buildDictionaryWord()
  if (selected.grammar?.status !== 'available')
    throw new Error('Expected verified grammar')
  const stem = selected.grammar.segments.find(
    (segment) => segment.kind === 'stem',
  )
  if (!stem) throw new Error('Expected a stem')
  const requests: string[] = []
  server.use(
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      requests.push(query.toString())
      return HttpResponse.json(
        buildLanePage({ entries: [{ id: 'n20831', entry: buildLaneEntry() }] }),
      )
    }),
  )
  render(
    <WordDictionary
      word={buildWord({
        grammar: {
          status: 'available',
          segments: [
            { ...stem, kind: 'prefix', root: 'رحم' },
            stem,
            stem,
            { ...stem, root: null },
          ],
        },
      })}
    />,
  )
  expect(await screen.findByRole('article', { name: 'اِسْمٌ' })).toBeVisible()
  const expectedRequests = [
    new URLSearchParams({ root: 'سمو', lemma: 'ٱسْم' }).toString(),
    new URLSearchParams({ lemma: 'ٱسْم' }).toString(),
  ]

  expect(requests).toHaveLength(expectedRequests.length)
  expect(requests).toEqual(expect.arrayContaining(expectedRequests))
})

it('keeps the first stem visible while retrying the unavailable stem', async ({
  onTestFinished,
}) => {
  const user = userEvent.setup()
  const { grammar } = buildDictionaryWord()

  if (grammar?.status !== 'available') throw new Error('Expected grammar')

  const stem = grammar.segments.find((segment) => segment.kind === 'stem')

  if (!stem) throw new Error('Expected a stem')

  const word = buildWord({
    grammar: { status: 'available', segments: [stem, { ...stem, root: null }] },
  })

  const first = buildLaneEntry()
  const second = buildLaneEntry('n1123')
  const retry = Promise.withResolvers<Response>()
  onTestFinished(() => retry.resolve(HttpResponse.error()))
  const firstLookup = vi.fn(() =>
    HttpResponse.json(
      buildLanePage({ entries: [{ id: first.id, entry: first }] }),
    ),
  )

  const secondLookup = vi
    .fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new HttpResponse(null, { status: 503 }))
    .mockReturnValue(retry.promise)

  server.use(
    http.get(endpoint, ({ request }) => {
      const params = new URL(request.url).searchParams
      const root = params.get('root')

      if (params.get('lemma') !== 'ٱسْم' || (root && root !== 'سمو'))
        return new HttpResponse(null, { status: 400 })

      return root ? firstLookup() : secondLookup()
    }),
  )

  render(<WordDictionary word={word} />)

  expect(await screen.findByText(`Entry ${first.id}`)).toBeVisible()
  expect(
    screen.getByText('Some dictionary entries are temporarily unavailable.'),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry dictionary' }))

  expect(screen.getByText('Loading dictionary…')).toBeVisible()
  expect(screen.getByText(`Entry ${first.id}`)).toBeVisible()

  retry.resolve(
    HttpResponse.json(
      buildLanePage({ entries: [{ id: second.id, entry: second }] }),
    ),
  )

  expect(await screen.findByText(`Entry ${second.id}`)).toBeVisible()
  expect(firstLookup).toHaveBeenCalledTimes(1)
  expect(screen.getByText(`Entry ${first.id}`)).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Retry dictionary' }),
  ).not.toBeInTheDocument()
})

it('keeps the new word’s dictionary entry when the previous lookup finishes late', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() => pending.resolve(new HttpResponse(null, { status: 503 })))
  const started = Promise.withResolvers<Request>()
  server.use(
    http.get(endpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('lemma') === 'ٱللَّه')
        return HttpResponse.json(
          buildLanePage({
            entries: [
              {
                id: 'n1123',
                entry: buildLaneEntry('n1123', {
                  headword: 'اللّٰهُ',
                  root: 'اله',
                }),
                match: { kind: 'lemma', key: 'ٱللَّه' },
              },
            ],
          }),
        )
      started.resolve(request)
      return pending.promise
    }),
  )
  const view = render(<WordDictionary word={buildDictionaryWord()} />)
  const request = await started.promise
  const segments = importCorpus(
    '(1:1:2:1)\t{ll~ahi\tPN\tSTEM|POS:PN|LEM:{ll~ah|ROOT:Alh|GEN',
  ).chapters['1']?.words['1:1:2']?.segments
  view.rerender(
    <WordDictionary
      word={buildWord({
        position: 2,
        arabic: 'ٱللَّهِ',
        grammar: WordGrammarSchema.parse({ status: 'available', segments }),
      })}
    />,
  )
  expect(await screen.findByRole('article', { name: 'اللّٰهُ' })).toBeVisible()
  expect(request.signal.aborted).toBe(true)
  pending.resolve(
    HttpResponse.json(
      buildLanePage({ entries: [{ id: 'n20831', entry: buildLaneEntry() }] }),
    ),
  )
  expect(screen.getByText(/Lemma match/)).toHaveTextContent(
    'Lemma match · ٱللَّه',
  )
  expect(screen.queryByRole('article', { name: 'اِسْمٌ' })).not.toBeInTheDocument()
})
