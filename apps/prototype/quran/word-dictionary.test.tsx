/// <reference lib="es2024.promise" />
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server, quranEndpoint } from '../src/test-server'
import { buildLanePage, buildWord } from './quran-fixtures.test-data'
import { importCorpus } from '../scripts/quran-data/corpus'
import {
  WordGrammarSchema,
  LaneEntrySchema,
  LanePageResponseSchema,
  type LaneMatch,
  type LaneEntry,
} from '@scratch-pages/api-contracts/quran'
import { WordDictionary } from './word-dictionary'

const endpoint = `${quranEndpoint}/dictionary/entries`
function buildDictionaryWord() {
  const segments = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']?.words['1:1:1']?.segments
  return buildWord({
    grammar: WordGrammarSchema.parse({ status: 'available', segments }),
  })
}
function buildLaneEntry(id = 'n20831', overrides: Partial<LaneEntry> = {}) {
  return LaneEntrySchema.parse({
    id,
    headword: id === 'n20831' ? 'اِسْمٌ' : 'اسم آخر',
    root: 'سمو',
    file: 'us0.xml',
    sourceUrl:
      'https://github.com/alpheios-project/lan/blob/7dd04e1182c13a4b0883978867d2a3b04616542a/db/lexica/ara/lan/us0.xml',
    blocks: [
      {
        kind: 'form',
        label: '',
        runs: [{ text: 'اِسْمٌ', lang: 'ar', emphasis: false }],
      },
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: 'The name of a thing. (S, M, Msb, K.)',
            lang: null,
            emphasis: true,
          },
        ],
      },
      { kind: 'sense', label: '2', runs: [] },
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: '<img src=x onerror=alert(1)> More senses.',
            lang: null,
            emphasis: false,
          },
        ],
      },
    ],
    ...overrides,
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

it('shows every Lane entry by following the supplied continuation', async () => {
  const entries = Array.from({ length: 13 }, (_, index) => ({
    id: `n${100 + index}`,
    entry: buildLaneEntry(`n${100 + index}`),
  }))
  const revision = 'a'.repeat(64)
  const cursor = `${revision}.12.${'b'.repeat(64)}`

  server.use(
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      const continued = query.get('cursor')
      if (
        query.get('root') !== 'سمو' ||
        query.get('lemma') !== 'ٱسْم' ||
        (continued !== null && continued !== cursor)
      ) {
        return new HttpResponse(null, { status: 400 })
      }

      return HttpResponse.json(
        LanePageResponseSchema.parse({
          entries: continued ? entries.slice(12) : entries.slice(0, 12),
          entryIds: entries.map((item) => item.id),
          revision,
          nextCursor: continued ? null : cursor,
        }),
      )
    }),
  )

  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findAllByRole('article')).toHaveLength(13)
  expect(screen.getAllByRole('article')[12]).toHaveAccessibleDescription(
    'Entry n112',
  )
  expect(
    within(screen.getByLabelText('Dictionary sources')).getByRole('link', {
      name: 'Original XML · n112',
    }),
  ).toBeVisible()
})

it('retains loaded entries and retries when a continuation fails', async () => {
  const results = Array.from({ length: 13 }, (_, index) => ({
    id: `n${100 + index}`,
    entry: buildLaneEntry(`n${100 + index}`),
  }))
  const cursor = `${'a'.repeat(64)}.12.${'b'.repeat(64)}`
  server.use(
    http.get(endpoint, ({ request }) =>
      new URL(request.url).searchParams.has('cursor')
        ? new HttpResponse(null, { status: 503 })
        : HttpResponse.json(
            buildLanePage({
              entries: results.slice(0, 12),
              entryIds: results.map((item) => item.id),
              nextCursor: cursor,
            }),
          ),
    ),
  )
  const user = userEvent.setup()
  render(<WordDictionary word={buildDictionaryWord()} />)
  expect(await screen.findAllByRole('article')).toHaveLength(12)
  expect(
    await screen.findByText('Entry n112 is temporarily unavailable.'),
  ).toBeVisible()
  server.use(
    http.get(endpoint, ({ request }) =>
      HttpResponse.json(
        buildLanePage({
          entries: new URL(request.url).searchParams.has('cursor')
            ? results.slice(12)
            : results.slice(0, 12),
          entryIds: results.map((item) => item.id),
          nextCursor: new URL(request.url).searchParams.has('cursor')
            ? null
            : cursor,
        }),
      ),
    ),
  )
  await user.click(screen.getByRole('button', { name: 'Retry dictionary' }))
  expect(
    await within(screen.getByLabelText('Dictionary sources')).findByRole(
      'link',
      { name: 'Original XML · n112' },
    ),
  ).toBeVisible()
  expect(screen.getAllByRole('article')).toHaveLength(13)
  expect(
    screen.queryByText('Entry n112 is temporarily unavailable.'),
  ).not.toBeInTheDocument()
})

it('rejects continuation results from a changed catalogue without discarding the loaded page', async () => {
  const results = Array.from({ length: 13 }, (_, index) => ({
    id: `n${100 + index}`,
    entry: buildLaneEntry(`n${100 + index}`),
  }))
  const cursor = `${'a'.repeat(64)}.12.${'b'.repeat(64)}`
  server.use(
    http.get(endpoint, ({ request }) => {
      const continued = new URL(request.url).searchParams.has('cursor')
      return HttpResponse.json(
        buildLanePage({
          entries: continued ? results.slice(12) : results.slice(0, 12),
          entryIds: results.map((item) => item.id),
          revision: (continued ? 'c' : 'a').repeat(64),
          nextCursor: continued ? null : cursor,
        }),
      )
    }),
  )
  render(<WordDictionary word={buildDictionaryWord()} />)
  expect(
    await screen.findByText('Entry n112 is temporarily unavailable.'),
  ).toBeVisible()
  expect(screen.getAllByRole('article')).toHaveLength(12)
})

it('stops a repeated continuation instead of requesting it indefinitely', async () => {
  const results = Array.from({ length: 13 }, (_, index) => ({
    id: `n${100 + index}`,
    entry: buildLaneEntry(`n${100 + index}`),
  }))
  const requests: string[] = []
  server.use(
    http.get(endpoint, ({ request }) => {
      requests.push(request.url)
      if (requests.length > 2) return new HttpResponse(null, { status: 503 })
      return HttpResponse.json(
        buildLanePage({
          entries: results.slice(0, 12),
          entryIds: results.map((item) => item.id),
          nextCursor: `${'a'.repeat(64)}.12.${'b'.repeat(64)}`,
        }),
      )
    }),
  )
  render(<WordDictionary word={buildDictionaryWord()} />)
  expect(
    await screen.findByText('Entry n112 is temporarily unavailable.'),
  ).toBeVisible()
  expect(screen.getAllByRole('article')).toHaveLength(12)
  expect(requests).toHaveLength(2)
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

it('shows the dictionary entry for the selected word', async () => {
  serveSelectedEntry(buildLaneEntry(), { kind: 'lemma', key: 'ٱسْم' })
  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(
    await screen.findByText('The name of a thing. (S, M, Msb, K.)'),
  ).toBeVisible()
  const article = within(screen.getByRole('article', { name: 'اِسْمٌ' }))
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
  expect(
    screen.getByText(
      'Root-related entries may discuss other words and senses. A lemma match identifies a headword, not the meaning in this verse.',
    ),
  ).toBeVisible()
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

it('retries a dictionary request failure without losing focus or sending duplicate requests', async ({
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

it('retains distinct successful entries while a failed entry offers retry and announces loading', async ({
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

it('shows unavailable without requests when grammar is unverified', async () => {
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
  expect(requests).toEqual([
    new URLSearchParams({ root: 'سمو', lemma: 'ٱسْم' }).toString(),
    new URLSearchParams({ lemma: 'ٱسْم' }).toString(),
  ])
})

it('discards an in-flight dictionary request when another word is selected', async ({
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
