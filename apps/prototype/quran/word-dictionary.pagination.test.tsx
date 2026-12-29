/// <reference lib="es2024.promise" />
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import { buildLanePage } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { WordDictionary } from './word-dictionary'
import { buildDictionaryWord, buildLaneEntry } from './test-utils/lane-entry'

const endpoint = '*/functions/v1/quran-reader/v3/dictionaries/lane/entries'

it('avoids attributing Lane entries from different stems to a single root', async () => {
  const word = buildDictionaryWord()

  if (word.grammar?.status !== 'available')
    throw new Error('Missing fixture grammar')

  const stem = word.grammar.segments.find((segment) => segment.kind === 'stem')

  if (!stem) throw new Error('Missing stem')

  const segments = [stem, { ...stem, lemma: 'كِتَاب', root: 'كتب' }]
  const items = [
    buildLaneEntry('n20832', { headword: 'سُمُوٌّ' }),
    buildLaneEntry('n20833', { headword: 'كَاتِبٌ', root: 'كتب' }),
  ].map((entry) => ({
    id: entry.id,
    entry,
    match: { kind: 'root' as const, key: entry.root },
  }))

  render(
    <WordDictionary
      word={{ ...word, grammar: { status: 'available', segments } }}
      reader={async () => ({ items })}
    />,
  )

  expect(await screen.findByText('Related entries (2)')).toBeVisible()
  expect(screen.queryByText(/for this root/)).toBeNull()
})

it('starts a root preview at the first emphasised English explanation after conjugation notes', async () => {
  const entry = buildLaneEntry('n20832', {
    headword: 'سَمَا',
    blocks: [
      {
        kind: 'text',
        label: '',
        runs: [
          {
            text: '1 سَمَا, aor. يَسْمُو, inf. n. سُمُوٌّ, ',
            lang: null,
            emphasis: false,
          },
          { text: 'He rose;', lang: null, emphasis: true },
          { text: ' he ascended', lang: null, emphasis: false },
        ],
      },
    ],
  })

  render(
    <WordDictionary
      word={buildDictionaryWord()}
      reader={async () => ({
        items: [{ entry, id: entry.id, match: { kind: 'root', key: 'سمو' } }],
      })}
    />,
  )

  expect(await screen.findByText('He rose …')).toBeVisible()
  expect(screen.getByText(/aor\./)).not.toBeVisible()
})

it('continues after the opening words of a numbered Lane entry without repeating the excerpt', async () => {
  const user = userEvent.setup()
  const items = ['n20831', 'n20833'].map((id) => {
    const entry = buildLaneEntry(id, {
      headword: 'اِسْمٌ',
      blocks: [
        {
          kind: 'text',
          label: '',
          runs: [
            {
              text: `اِسْمٌ A name: a designation; ${'example '.repeat(44)}`,
              lang: null,
              emphasis: false,
            },
          ],
        },
      ],
    })

    return { entry, id, match: { kind: 'root' as const, key: 'سمو' } }
  })

  render(
    <WordDictionary
      word={buildDictionaryWord()}
      reader={async () => ({ items })}
    />,
  )
  await user.click(await screen.findByRole('button', { name: '2 A name …' }))

  expect(screen.getByText('a designation …')).toBeVisible()
  expect(screen.getAllByText('A name …')).toHaveLength(2)
  expect(screen.getByText('More from Lane')).toBeVisible()
})

it('counts Lane readings separately from relatives and numbers only the tied readings', async () => {
  const user = userEvent.setup()
  const items = [
    buildLaneEntry(),
    buildLaneEntry('n20832', { headword: 'سُمُوٌّ' }),
    buildLaneEntry('n20833', { headword: 'اِسْمٌ' }),
  ].map((entry) => ({
    entry,
    id: entry.id,
    match: { kind: 'root' as const, key: 'سمو' },
  }))

  render(
    <WordDictionary
      word={buildDictionaryWord()}
      reader={async () => ({ items, more: true, ambiguous: true })}
    />,
  )

  expect(
    await screen.findByText('2 entries match this reading so far'),
  ).toBeVisible()
  expect(screen.getByText('ism')).toBeVisible()
  expect(screen.queryByText('Entry n20831')).toBeNull()
  expect(screen.queryByText('Entry n20833')).toBeNull()

  await user.click(screen.getByRole('button', { name: /^2 The name/ }))
  expect(screen.getByText('Entry n20833')).toBeVisible()
  expect(screen.getByText('Entry n20832')).not.toBeVisible()
})

it('shows all 13 Lane entries and links to the last entry’s source', async () => {
  const user = userEvent.setup()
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

      return HttpResponse.json({
        status: 'ambiguous',
        total: entries.length,
        items: (continued ? entries.slice(12) : entries.slice(0, 12)).map(
          ({ entry }) => entry,
        ),
        entryIds: entries.map((item) => item.id),
        revision,
        nextCursor: continued ? null : cursor,
      })
    }),
  )

  render(<WordDictionary word={buildDictionaryWord()} />)

  expect(await screen.findAllByRole('article')).toHaveLength(13)
  expect(screen.getAllByRole('article')[12]).toHaveAccessibleDescription(
    'Entry n112',
  )

  await user.click(screen.getByText('Source notes'))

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
  await screen.findByText('Entry n112')
  await user.click(screen.getByText('Source notes'))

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

it('keeps the first 12 entries when the Lane catalogue changes between pages', async () => {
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

it('marks the next entry unavailable when Lane repeats the same page link', async () => {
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

it.each(['service failure', 'cursor cycle'])(
  'keeps 24 Lane entries when the third page fails (%s)',
  async (failure) => {
    const entries = Array.from({ length: 25 }, (_, index) => ({
      id: `n${100 + index}`,
      entry: buildLaneEntry(`n${100 + index}`),
    }))
    const revision = 'a'.repeat(64)
    const secondCursor = `${revision}.12.${'b'.repeat(64)}`
    const thirdCursor = `${revision}.24.${'b'.repeat(64)}`
    const requests: (string | null)[] = []

    server.use(
      http.get(endpoint, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor')
        requests.push(cursor)

        if (
          requests.length > 3 ||
          (cursor === thirdCursor && failure === 'service failure')
        )
          return new HttpResponse(null, { status: 503 })

        if (cursor === thirdCursor)
          return HttpResponse.json(
            buildLanePage({
              entries: entries.slice(24),
              entryIds: entries.map(({ id }) => id),
              nextCursor: secondCursor,
            }),
          )

        return HttpResponse.json(
          buildLanePage({
            entries:
              cursor === secondCursor
                ? entries.slice(12, 24)
                : entries.slice(0, 12),
            entryIds: entries.map(({ id }) => id),
            nextCursor: cursor === secondCursor ? thirdCursor : secondCursor,
          }),
        )
      }),
    )

    render(<WordDictionary word={buildDictionaryWord()} />)

    expect(await screen.findAllByRole('article')).toHaveLength(24)
    expect(
      screen.getByText('Entry n124 is temporarily unavailable.'),
    ).toBeVisible()
    expect(requests).toEqual([null, secondCursor, thirdCursor])
  },
)
