/// <reference lib="es2024.promise" />
import { screen } from '@testing-library/react'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { buildMufradatEntry } from './mufradat-fixtures.test-data'
import { renderWords } from './test-utils/render-word-study'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import { buildLaneEntry } from './test-utils/lane-entry'
import {
  occurrence,
  buildDictionaries,
  buildNoMatch,
} from './test-utils/occurrence-dictionaries'

afterEach(() => window.history.pushState({}, '', '/'))

it('keeps flagging above the tabs and sources beside word navigation in each dictionary', async () => {
  vi.stubEnv('VITE_HANS_WEHR', 'local')
  onTestFinished(() => {
    vi.unstubAllEnvs()
  })

  server.use(
    http.get(occurrence, () => HttpResponse.json(buildDictionaries())),
    http.get('*/__hans-wehr', () =>
      HttpResponse.json([
        { id: 1, word: 'اسم', definition: 'اسم ism name', match: 'headword' },
      ]),
    ),
  )

  const { user, word } = await renderWords({ verseWords: [buildWord()] })

  await user.click(word)

  for (const [name, source] of [
    ['Hans Wehr', 'Source and scan'],
    ['Lane’s', 'Source notes'],
    ['Mufradāt', 'Source pages'],
  ] as const) {
    await user.click(screen.getByRole('tab', { name }))

    await screen.findByRole('article')

    expect(screen.getByText('Flag for review')).toAppearBefore(
      screen.getByRole('tablist'),
    )
    const control = screen.getByRole('button', { name: source })
    expect(screen.getByRole('tabpanel')).toAppearBefore(control)
    expect(control).toAppearBefore(
      screen.getByRole('button', { name: 'Next word' }),
    )

    await user.click(control)
    expect(screen.getByRole('dialog', { name: source })).toHaveTextContent(
      'English word data · Quran Foundation',
    )
    await user.keyboard('{Escape}')
    expect(control).toHaveFocus()
  }
})

it('keeps a stem’s part of speech in view without inventing a dictionary form or root', async () => {
  const details = buildDictionaries()
  const grammar = {
    status: 'available',
    segments: [
      {
        kind: 'stem',
        arabic: 'مَا',
        partOfSpeech: 'Particle',
        lemma: null,
        root: null,
        features: [],
      },
    ],
  }

  server.use(
    http.get(occurrence, () =>
      HttpResponse.json({
        ...details,
        grammar: { ...details.grammar, result: grammar },
      }),
    ),
  )

  const { user, word } = await renderWords({ verseWords: [buildWord()] })

  await user.click(word)
  await screen.findByText(/Stem.*Particle/)

  const context = screen.getByLabelText('In this aayah')

  expect(context).toHaveTextContent('Particle')
  expect(context).not.toHaveTextContent(/Dictionary form|Root/)
})

it('keeps the translation and verified stem above the tabs when switching dictionaries', async () => {
  server.use(http.get(occurrence, () => HttpResponse.json(buildDictionaries())))
  const { user, word } = await renderWords({ verseWords: [buildWord()] })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))

  const summary = await screen.findByLabelText('In this aayah')
  expect(summary).toHaveTextContent('In (the) name')
  expect(summary).toHaveTextContent(/Noun.*Dictionary form.*ٱسْم.*Root.*سمو/)
  expect(summary).toAppearBefore(
    screen.getByRole('tablist', { name: 'Word details' }),
  )

  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))

  expect(summary).toBeVisible()
  expect(await screen.findByText('Mention in the article')).toBeVisible()
})

it('keeps a conflicting vocalisation behind the matching Lane lemma', async () => {
  const details = buildDictionaries()
  const other = buildLaneEntry('n20832', { headword: 'اَسْمٌ' })
  const lane = {
    ...details.lane,
    match: { kind: 'lemma', key: 'ٱسْم' },
    total: 2,
    items: [other, buildLaneEntry()],
  }

  server.use(
    http.get(occurrence, () => HttpResponse.json({ ...details, lane })),
  )
  const { user, word } = await renderWords({ verseWords: [buildWord()] })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))

  expect(await screen.findByText('Entry n20831')).toBeVisible()
  expect(screen.getByText('Entry n20832')).not.toBeVisible()

  await user.click(screen.getByText('Related entries (1)'))

  expect(screen.getByText('Entry n20832')).toBeVisible()
})

it('previews the passage containing والاسم from the fetched lemma before expanding the whole article', async () => {
  server.use(http.get(occurrence, () => HttpResponse.json(buildDictionaries())))
  const { user, word } = await renderWords({ verseWords: [buildWord()] })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))

  expect(await screen.findByText('Mention in the article')).toBeVisible()
  expect(screen.getByText('والاسم')).toBeVisible()
  expect(screen.getByText(/ما يعرف به ذات الشيء/)).toBeVisible()

  await user.click(
    screen.getByRole('button', { name: 'Read full Arabic entry' }),
  )

  expect(screen.getByText(/^سما : سماء/)).toBeVisible()
  expect(screen.getByText(/والاسم ما يعرف به ذات الشيء/)).toBeVisible()
})

it('shows the matching Lane reading from the fetched grammar and collapses other root entries', async () => {
  const details = buildDictionaries()
  const other = buildLaneEntry('n20832', { headword: 'سُمُوٌّ' })
  const lane = { ...details.lane, total: 2, items: [other, buildLaneEntry()] }
  server.use(
    http.get(occurrence, () => HttpResponse.json({ ...details, lane })),
  )

  const { user, word } = await renderWords({ verseWords: [buildWord()] })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))

  expect(await screen.findByText('Reading match')).toHaveTextContent(
    'Reading match · ٱسْم',
  )
  expect(screen.getByText('Sense 2')).toBeVisible()
  expect(screen.getByText('Entry n20832')).not.toBeVisible()

  await user.click(screen.getByText('Related entries (1)'))

  expect(screen.getByText('Entry n20832')).toBeVisible()
})

it('cancels the previous word lookup and keeps the next word visible when a late reply arrives', async () => {
  const pending = Promise.withResolvers<Response>()
  const requested = Promise.withResolvers<AbortSignal>()
  const next = buildWord({
    position: 2,
    arabic: 'ٱللَّهِ',
    meaning: 'of Allah',
    grammar: buildGrammarFixture(),
  })

  server.use(
    http.get(occurrence, ({ request }) => {
      requested.resolve(request.signal)

      return pending.promise
    }),
    http.get('*/functions/v1/quran-reader/v3/chapters/1/verses/1/words/2', () =>
      HttpResponse.json({ ...buildNoMatch(), word: next }),
    ),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() }), next],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  const signal = await requested.promise

  await user.click(screen.getByRole('button', { name: 'Next word' }))
  pending.resolve(HttpResponse.json(buildDictionaries()))

  expect(signal.aborted).toBe(true)
  expect(
    await screen.findByText(
      'No verified Lane’s entry is available for this word.',
    ),
  ).toBeVisible()
  expect(screen.getByText('of Allah')).toBeVisible()
  expect(screen.queryByText('Entry n20831')).not.toBeInTheDocument()
})

it('reports unavailable morphology in both dictionary tabs', async () => {
  const { lane, mufradat, ...details } = buildNoMatch()
  const unknown = { status: 'unknown', lookups: [] }

  server.use(
    http.get(occurrence, () =>
      HttpResponse.json({
        ...details,
        lane: { source: lane.source, ...unknown },
        mufradat: { source: mufradat.source, ...unknown },
      }),
    ),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)

  for (const name of ['Lane’s', 'Mufradāt']) {
    await user.click(screen.getByRole('tab', { name }))

    expect(
      await screen.findByText(
        'Verified morphology is unavailable for this word.',
      ),
    ).toBeVisible()
    expect(screen.queryByText(/No verified .*entry/)).not.toBeInTheDocument()
  }
})

it('focuses Retry Mufradāt after a failed continuation and preserves focus moved to the article on retry', async ({
  onTestFinished,
}) => {
  const { mufradat, ...details } = buildDictionaries()
  const lookups = [...mufradat.lookups, { root: 'كتب' }]
  const retry = Promise.withResolvers<Response>()
  onTestFinished(() => retry.resolve(HttpResponse.error()))

  server.use(
    http.get(occurrence, ({ request }) => {
      if (new URL(request.url).searchParams.get('mufradatLookup') === '1')
        return new HttpResponse(null, { status: 503 })

      return HttpResponse.json({
        ...details,
        mufradat: { ...mufradat, lookups },
      })
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  await user.click(
    await screen.findByRole('button', { name: 'Load more Mufradāt entries' }),
  )

  await screen.findByText('Mufradāt temporarily unavailable.')
  expect(screen.getByRole('button', { name: 'Retry Mufradāt' })).toHaveFocus()

  server.use(http.get(occurrence, () => retry.promise))
  await user.keyboard('{Enter}')
  await screen.findByText('Loading Mufradāt…')
  const expand = screen.getByRole('button', { name: 'Read full Arabic entry' })
  await user.click(expand)
  retry.resolve(new HttpResponse(null, { status: 503 }))

  await screen.findByText('Mufradāt temporarily unavailable.')
  expect(expand).toHaveFocus()
})

it('shows ambiguous Mufradāt matches once per article across distinct stems', async () => {
  const { mufradat, ...details } = buildDictionaries()
  const lookups = [...mufradat.lookups, { root: 'كتب' }]

  server.use(
    http.get(occurrence, ({ request }) => {
      const lookup = Number(
        new URL(request.url).searchParams.get('mufradatLookup'),
      )

      return HttpResponse.json({
        ...details,
        mufradat: {
          ...mufradat,
          lookup,
          lookups,
          status: 'ambiguous',
          total: 2,
          items: [...mufradat.items, buildMufradatEntry()],
        },
      })
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  await user.click(
    await screen.findByRole('button', { name: 'Load more Mufradāt entries' }),
  )

  expect(
    await screen.findByText(/More than one Mufradāt entry may match/),
  ).toBeVisible()
  expect(
    screen.getAllByText(/^OpenITI original/).map((link) => link.textContent),
  ).toEqual(['OpenITI original · jk-l7446', 'OpenITI original · jk-l5840'])
})

it.each([
  { failure: 'changes revision', total: 2, lookup: 0 },
  { failure: 'repeats a cursor', total: 3, lookup: 0 },
  { failure: 'returns a different lookup', total: 2, lookup: 1 },
])(
  'keeps the original Lane entries and focuses retry when a continuation $failure',
  async ({ failure, total, lookup }) => {
    const { lane, ...details } = buildDictionaries()
    const cursor = ['a'.repeat(64), '1', 'b'.repeat(64), 'c'.repeat(64)].join(
      '.',
    )

    server.use(
      http.get(occurrence, ({ request }) => {
        const next =
          new URL(request.url).searchParams.get('laneCursor') === cursor
        const changed = next && failure === 'changes revision'
        const more = !next || failure === 'repeats a cursor'

        return HttpResponse.json({
          ...details,
          lane: {
            ...lane,
            total,
            lookups: [...lane.lookups, { root: 'كتب' }],
            lookup: next ? lookup : lane.lookup,
            status: 'ambiguous',
            items: next ? [buildLaneEntry('n20832')] : lane.items,
            revision: changed ? 'e'.repeat(64) : lane.revision,
            nextCursor: more ? cursor : null,
          },
        })
      }),
    )

    const { user, word } = await renderWords({
      verseWords: [buildWord({ grammar: buildGrammarFixture() })],
    })

    await user.click(word)
    await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
    await user.click(
      await screen.findByRole('button', { name: 'Load more Lane entries' }),
    )

    expect(
      await screen.findByText('Dictionary temporarily unavailable.'),
    ).toBeVisible()
    expect(screen.getByText('Entry n20831')).toBeVisible()
    expect(screen.queryByText('Entry n20832')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Retry dictionary' }),
    ).toHaveFocus()
  },
)

it('keeps a readable Lane article during a partial failure and restores the missing entry on retry', async () => {
  const { lane, ...details } = buildDictionaries()
  const requests: string[] = []

  server.use(
    http.get(occurrence, ({ request }) => {
      const include = new URL(request.url).searchParams.get('include') ?? ''
      requests.push(include)
      const recovered = include === 'lane'

      return HttpResponse.json({
        ...details,
        lane: {
          ...lane,
          total: 2,
          status: recovered ? 'ambiguous' : 'temporarily_unavailable',
          items: [
            ...lane.items,
            recovered
              ? buildLaneEntry('n20832')
              : { id: 'n20832', status: 'temporarily_unavailable' },
          ],
        },
      })
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  expect(await screen.findByText('Entry n20831')).toBeVisible()
  expect(
    screen.getByText('Entry n20832 is temporarily unavailable.'),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry dictionary' }))

  expect(await screen.findByText('Entry n20832')).toBeVisible()
  expect(screen.getAllByText('Entry n20831')).toHaveLength(1)
  expect(
    screen.getByRole('region', { name: 'Lane’s dictionary' }),
  ).toHaveFocus()
  expect(requests).toEqual(['grammar,lane,mufradat', 'lane'])
})

it('shows grammar, Lane and Mufradāt from one request on word selection', async () => {
  const requests: string[] = []
  const grammar = buildGrammarFixture()

  if (grammar.status !== 'available')
    throw new Error('Expected opening grammar')

  server.use(
    http.get(occurrence, ({ request }) => {
      requests.push(new URL(request.url).searchParams.toString())
      return HttpResponse.json(buildDictionaries())
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [
      buildWord({
        grammar: { ...grammar, segments: grammar.segments.slice(0, 1) },
      }),
    ],
  })

  await user.click(word)

  expect(await screen.findByText('Genitive')).toBeVisible()
  expect(requests).toEqual(['include=grammar%2Clane%2Cmufradat'])

  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  expect(await screen.findByText('Entry n20831')).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  expect(await screen.findByRole('article', { name: 'سما' })).toBeVisible()
  expect(requests).toEqual(['include=grammar%2Clane%2Cmufradat'])
})

it('retries only the failed Mufradāt source and keeps Lane available', async () => {
  const requests: string[] = []
  const dictionaries = buildDictionaries()

  server.use(
    http.get(occurrence, ({ request }) => {
      const include = new URL(request.url).searchParams.get('include') ?? ''
      requests.push(include)

      if (include === 'mufradat')
        return HttpResponse.json({ ...dictionaries, lane: undefined })

      return HttpResponse.json({
        ...dictionaries,
        mufradat: {
          ...buildNoMatch().mufradat,
          status: 'temporarily_unavailable',
        },
      })
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  await screen.findByText('Entry n20831')
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  expect(
    await screen.findByText('Mufradāt temporarily unavailable.'),
  ).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Retry Mufradāt' }))
  expect(await screen.findByRole('article', { name: 'سما' })).toBeVisible()

  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  expect(await screen.findByText('Entry n20831')).toBeVisible()
  expect(requests).toEqual(['grammar,lane,mufradat', 'mufradat'])
})

it('labels the first Lane reading as provisional and adds entries in source order across pages and stems', async () => {
  const queries: URLSearchParams[] = []
  const cursor = ['a'.repeat(64), '1', 'b'.repeat(64), 'c'.repeat(64)].join('.')
  const { lane, ...details } = buildDictionaries()
  const lookups = [...lane.lookups, { root: 'كتب' }]

  server.use(
    http.get(occurrence, ({ request }) => {
      const query = new URL(request.url).searchParams
      queries.push(query)

      if (query.get('laneLookup') === '1')
        return HttpResponse.json({
          ...details,
          mufradat: undefined,
          lane: {
            ...lane,
            lookups,
            lookup: 1,
            match: { kind: 'root', key: 'كتب' },
            items: [buildLaneEntry('n30555')],
          },
        })

      const next = query.get('laneCursor') === cursor

      return HttpResponse.json({
        ...details,
        lane: {
          ...lane,
          lookups,
          total: 2,
          status: 'ambiguous',
          items: next ? [buildLaneEntry('n20832')] : lane.items,
          nextCursor: next ? null : cursor,
        },
      })
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Lane’s' }))
  await screen.findByText('Entry n20831')

  expect(screen.getByText('1 reading match so far')).toBeVisible()
  expect(screen.queryByText('More than one Lane entry may match.')).toBeNull()
  expect(queries).toHaveLength(1)

  const more = () =>
    screen.getByRole('button', { name: 'Load more Lane entries' })
  await user.click(more())
  await screen.findByText('Entry n20832')
  expect(queries).toHaveLength(2)
  expect(Object.fromEntries(queries[1] ?? [])).toEqual({
    include: 'lane',
    laneLookup: '0',
    laneCursor: cursor,
  })

  await user.click(more())
  await screen.findByText('Entry n30555')

  expect(Object.fromEntries(queries[2] ?? [])).toEqual({
    include: 'lane',
    laneLookup: '1',
  })
  expect(
    screen.getAllByText(/^Entry n/).map((item) => item.textContent),
  ).toEqual(['Entry n20831', 'Entry n20832', 'Entry n30555'])
  expect(screen.queryByText('Load more Lane entries')).not.toBeInTheDocument()
})

it('replaces stale Mufradāt articles from the first page without restarting Lane', async () => {
  const queries: URLSearchParams[] = []
  const { mufradat, ...details } = buildDictionaries()
  const cursor = ['a'.repeat(64), '2', 'b'.repeat(64), 'c'.repeat(64)].join('.')

  server.use(
    http.get(occurrence, ({ request }) => {
      const query = new URL(request.url).searchParams
      queries.push(query)

      if (query.has('mufradatCursor'))
        return HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Invalid cursor',
            code: 'INVALID_CURSOR',
            detail: 'Restart the lookup.',
            status: 400,
          },
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        )

      if (query.get('include') === 'mufradat')
        return HttpResponse.json({
          ...details,
          lane: undefined,
          mufradat: {
            ...mufradat,
            revision: 'b'.repeat(64),
            items: [buildMufradatEntry()],
          },
        })

      return HttpResponse.json({
        ...details,
        mufradat: {
          ...mufradat,
          status: 'ambiguous',
          total: 2,
          nextCursor: cursor,
        },
      })
    }),
  )

  const { user, word } = await renderWords({
    verseWords: [buildWord({ grammar: buildGrammarFixture() })],
  })

  await user.click(word)
  await user.click(screen.getByRole('tab', { name: 'Mufradāt' }))
  await screen.findByRole('article', { name: 'سما' })
  await user.click(
    screen.getByRole('button', { name: 'Load more Mufradāt entries' }),
  )

  await screen.findByRole('article', { name: 'رحم' })
  await user.click(screen.getByText('Where this appears'))

  expect(screen.getByText('OpenITI original · jk-l5840')).toBeVisible()
  expect(
    screen.queryByText('OpenITI original · jk-l7446'),
  ).not.toBeInTheDocument()
  expect(queries.map((query) => Object.fromEntries(query))).toEqual([
    { include: 'grammar,lane,mufradat' },
    { include: 'mufradat', mufradatCursor: cursor, mufradatLookup: '0' },
    { include: 'mufradat' },
  ])
})
