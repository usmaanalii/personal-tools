import { render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi, onTestFinished } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import { buildWord } from '@prototype/src/features/quran/quran-fixtures.test-data'
import { WordMufradat } from './word-mufradat'
import { buildGrammarFixture } from '@prototype/src/features/quran/test-utils/word-study-grammar'
import {
  buildMufradatEntry,
  buildMufradatWord,
} from './mufradat-fixtures.test-data'
import userEvent from '@testing-library/user-event'

const endpoint = '*/functions/v1/quran-reader/v3/dictionaries/mufradat/entries'

it('keeps a variant article heading folded without claiming a root or spelling match', async () => {
  const user = userEvent.setup()
  const word = buildWord({ grammar: buildGrammarFixture() })
  const entry = buildMufradatEntry('jk-l7446', {
    paragraphs: ['سما'],
    mentions: [],
    quotes: [],
  })

  render(
    <WordMufradat
      word={word}
      reader={async () => ({ status: 'available', items: [entry] })}
    />,
  )

  expect(
    await screen.findByRole('heading', { name: 'سما', hidden: true }),
  ).not.toBeVisible()
  expect(screen.queryByText(/share the root/)).toBeNull()

  await user.click(screen.getByText('Related entries (1)'))

  expect(screen.getByRole('article', { name: 'سما' })).toBeVisible()
  expect(screen.queryByRole('mark')).toBeNull()
})

it('keeps a related form collapsed and highlights its recorded offset on request', async () => {
  const user = userEvent.setup()
  const entry = buildMufradatEntry('jk-l5840', {
    paragraphs: ['رحيم ثم الرحماء'],
    mentions: [
      {
        lemma: 'رَحِيم',
        root: 'رحم',
        partOfSpeech: 'ADJ',
        paragraph: 0,
        offset: 8,
        word: 'الرحماء',
        kind: 'related',
      },
    ],
  })

  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'available', items: [entry] })}
    />,
  )

  expect(await screen.findByText('Related word form')).not.toBeVisible()
  expect(screen.getByText('الرحماء')).not.toBeVisible()

  await user.click(screen.getByText('Related entries (1)'))

  expect(screen.getByText('Related word form')).toBeVisible()
  expect(screen.getByRole('mark')).toBeVisible()
  expect(screen.getByRole('mark')).toHaveTextContent('الرحماء')
})

it('collapses the root article and leaves a spelling unmarked when only the wrong part of speech matches', async () => {
  const user = userEvent.setup()
  const entry = buildMufradatEntry('jk-l5840', {
    paragraphs: ['رحيم', 'تتمة المقالة'],
    mentions: [
      {
        lemma: 'رَحِيم',
        root: 'رحم',
        partOfSpeech: 'Noun',
        paragraph: 0,
        offset: 0,
        word: 'رحيم',
        kind: 'lemma',
      },
    ],
  })

  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'available', items: [entry] })}
    />,
  )

  expect(
    await screen.findByText('1 related article for this root'),
  ).toBeVisible()
  expect(screen.getByText('No direct match')).toBeVisible()
  expect(screen.getByText('تتمة المقالة')).not.toBeVisible()

  await user.click(screen.getByText('Read full Arabic article'))

  expect(screen.getByRole('article')).toHaveTextContent('رحيم')
  expect(screen.getByRole('article')).toHaveTextContent('تتمة المقالة')
  expect(screen.queryByRole('mark')).toBeNull()
})

it('discloses only the Quran quotation containing the selected position on request', async () => {
  const user = userEvent.setup()
  const entry = buildMufradatEntry('jk-l5840', {
    quotes: [
      { text: 'الرحمن الرحيم مالك', positions: ['1:3:1', '1:3:2', '1:4:1'] },
      { text: 'الله الرحمن الرحيم', positions: ['1:1:2', '1:1:3', '1:1:4'] },
    ],
  })

  render(
    <WordMufradat
      word={buildMufradatWord()}
      reader={async () => ({ status: 'available', items: [entry] })}
    />,
  )

  const toggle = await screen.findByText('Quran quotation')
  const quotation = screen.getByText('الله الرحمن الرحيم')

  expect(quotation).not.toBeVisible()

  await user.click(toggle)

  expect(quotation).toBeVisible()
  expect(quotation).toHaveAttribute('dir', 'rtl')
  expect(screen.queryByText('الرحمن الرحيم مالك')).toBeNull()
})

it('warns when an article can match only one stem of a compound word', async () => {
  const word = buildWord({
    arabic: 'إِنَّمَا',
    grammar: {
      status: 'available',
      segments: [
        {
          kind: 'stem',
          arabic: 'إِنَّ',
          partOfSpeech: 'ACC',
          root: null,
          lemma: 'إِنّ',
          features: [],
        },
        {
          kind: 'stem',
          arabic: 'مَا',
          partOfSpeech: 'PREV',
          root: null,
          lemma: 'مَا',
          features: [],
        },
      ],
    },
  })
  const entry = buildMufradatEntry('jk-l5840', { headword: 'إن وأن' })

  render(
    <WordMufradat
      word={word}
      reader={async () => ({ status: 'available', items: [entry] })}
    />,
  )

  expect(
    await screen.findByText('Matches may refer to just one part of this word.'),
  ).toBeVisible()
})

function mockMufradatEntry() {
  server.use(
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      if (
        query.get('root') !== 'رحم' ||
        query.get('lemma') !== 'رَحِيم' ||
        request.headers.get('apikey') !== 'sb_publishable_test_only'
      )
        return new HttpResponse(null, { status: 400 })
      return HttpResponse.json({
        status: 'available',
        items: [buildMufradatEntry()],
        nextCursor: null,
      })
    }),
  )
}

it('labels the root article and reveals its source, pages and licence on request', async () => {
  const user = userEvent.setup()
  mockMufradatEntry()
  render(<WordMufradat word={buildMufradatWord()} />)
  const article = within(await screen.findByRole('article', { name: 'رحم' }))
  expect(article.getByText('Root article')).toBeVisible()
  expect(article.getByText(/نحو ندمان ونديم/)).toHaveAttribute('dir', 'rtl')
  expect(article.getByRole('heading', { name: 'رحم' })).toHaveAttribute(
    'lang',
    'ar',
  )
  const pages = screen.getByText('PageV01P190 · PageV01P191')

  expect(pages).not.toBeVisible()

  await user.click(screen.getByText('Where this appears'))

  const source = screen.getByRole('link', {
    name: /OpenITI original · jk-l5840/,
  })
  expect(source).toHaveAttribute(
    'href',
    expect.stringContaining('6290621b58e063ed1aa47ffd0a6fc1630191e7cb'),
  )
  expect(pages).toBeVisible()
  expect(screen.getByRole('link', { name: 'CC BY-NC-SA 4.0' })).toBeVisible()
})

it('reveals separate sources for the direct and related Mufradāt articles across pages', async () => {
  const user = userEvent.setup()
  const cursor = `${'a'.repeat(64)}.4.${'b'.repeat(64)}`
  server.use(
    http.get(endpoint, ({ request }) => {
      const continuation = new URL(request.url).searchParams.get('cursor')
      if (continuation !== null && continuation !== cursor)
        return new HttpResponse(null, { status: 400 })

      return HttpResponse.json({
        status: 'ambiguous',
        items: [buildMufradatEntry(continuation ? 'jk-l3990' : undefined)],
        nextCursor: continuation ? null : cursor,
      })
    }),
  )

  render(<WordMufradat word={buildMufradatWord()} />)

  expect(await screen.findByRole('article', { name: 'رحم' })).toBeVisible()
  expect(screen.getByRole('article', { name: 'حمد' })).not.toBeVisible()

  await user.click(screen.getByText('Related entries (1)'))

  expect(screen.getByRole('article', { name: 'حمد' })).toBeVisible()

  for (const source of screen.getAllByText('Where this appears')) {
    await user.click(source)
  }

  expect(
    screen.getByRole('link', { name: /OpenITI original · jk-l5840/ }),
  ).toBeVisible()
  expect(
    screen.getByRole('link', { name: /OpenITI original · jk-l3990/ }),
  ).toBeVisible()
})

function renderTwoStemWord() {
  const selected = buildMufradatWord()

  if (selected.grammar?.status !== 'available')
    throw new Error('Expected available grammar fixture')

  render(
    <WordMufradat
      word={buildWord({
        grammar: {
          status: 'available',
          segments: [
            ...selected.grammar.segments,
            {
              kind: 'stem',
              arabic: 'حمد',
              partOfSpeech: 'N',
              root: 'حمد',
              lemma: 'حَمْد',
              features: [],
            },
          ],
        },
      })}
    />,
  )
}

function mockStemMatches() {
  server.use(
    http.get(endpoint, ({ request }) => {
      const root = new URL(request.url).searchParams.get('root')

      if (root === 'حمد')
        return HttpResponse.json({
          status: 'available',
          items: [buildMufradatEntry('jk-l3990')],
          nextCursor: null,
        })

      if (root === 'رحم')
        return HttpResponse.json({
          status: 'available',
          items: [buildMufradatEntry()],
          nextCursor: null,
        })

      return new HttpResponse(null, { status: 400 })
    }),
  )
}

it('shows distinct verified entries when a word has different stem matches', async () => {
  mockStemMatches()

  renderTwoStemWord()

  expect(await screen.findByRole('article', { name: 'رحم' })).toBeVisible()
  expect(screen.getByRole('article', { name: 'حمد' })).toBeVisible()
  expect(
    screen.queryByText(
      'More than one Mufradāt entry may match. No entry has been selected.',
    ),
  ).not.toBeInTheDocument()
})

it('keeps the available Mufradāt stem visible while retrying the other stem', async () => {
  const user = userEvent.setup()
  const retry = Promise.withResolvers<Response>()
  onTestFinished(() => retry.resolve(HttpResponse.error()))
  const firstLookup = vi.fn()
  const otherLookup = vi
    .fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new HttpResponse(null, { status: 503 }))
    .mockReturnValue(retry.promise)

  mockMufradatEntry()
  server.use(
    http.get(endpoint, ({ request }) => {
      if (new URL(request.url).searchParams.get('root') === 'حمد')
        return otherLookup()

      firstLookup()

      return undefined
    }),
  )

  renderTwoStemWord()

  expect(await screen.findByRole('article', { name: 'رحم' })).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent(
    /temporarily unavailable/,
  )

  await user.click(screen.getByRole('button', { name: 'Retry Mufradāt' }))

  expect(screen.getByText('Loading Mufradāt…')).toBeVisible()
  expect(screen.getByRole('article', { name: 'رحم' })).toBeVisible()

  retry.resolve(
    HttpResponse.json({
      status: 'available',
      items: [buildMufradatEntry('jk-l3990')],
      nextCursor: null,
    }),
  )

  expect(await screen.findByRole('article', { name: 'حمد' })).toBeVisible()
  expect(firstLookup).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('article', { name: 'رحم' })).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Retry Mufradāt' }),
  ).not.toBeInTheDocument()
})

it('hides the previous entry and resets its expansion after changing words', async () => {
  mockMufradatEntry()
  const user = userEvent.setup()
  const view = render(<WordMufradat word={buildMufradatWord()} />)

  await screen.findByRole('article', { name: 'رحم' })
  await user.click(screen.getByRole('button', { name: 'Read more' }))
  expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute(
    'aria-expanded',
    'true',
  )

  view.rerender(
    <WordMufradat
      word={buildWord({
        position: 2,
        arabic: 'ٱللَّهِ',
        meaning: 'of Allah',
        transliteration: 'l-lāhi',
        grammar: { status: 'unavailable' },
      })}
    />,
  )
  expect(screen.queryByRole('article', { name: 'رحم' })).not.toBeInTheDocument()
  await screen.findByText(
    'No verified Mufradāt entry is available for this word.',
  )

  view.rerender(<WordMufradat word={buildMufradatWord()} />)
  await screen.findByRole('article', { name: 'رحم' })

  expect(
    screen.queryByText(buildMufradatEntry().paragraphs.join(' ')),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Read more' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
})

it('cancels Mufradāt for the previous occurrence even when both words share a stem', async ({
  onTestFinished,
}) => {
  const pending = Promise.withResolvers<Response>()
  onTestFinished(() =>
    pending.resolve(
      HttpResponse.json({ status: 'missing', items: [], nextCursor: null }),
    ),
  )
  const started = Promise.withResolvers<Request>()
  server.use(
    http.get(endpoint, ({ request }) => {
      started.resolve(request)
      return pending.promise
    }),
  )
  const selected = buildMufradatWord()

  const view = render(<WordMufradat word={selected} />)
  const previousRequest = await started.promise

  try {
    mockMufradatEntry()
    view.rerender(
      <WordMufradat word={{ ...selected, verse: 3, position: 2 }} />,
    )

    expect(await screen.findByRole('article', { name: 'رحم' })).toBeVisible()
    expect(previousRequest.signal.aborted).toBe(true)
  } finally {
    pending.resolve(
      HttpResponse.json({ status: 'missing', items: [], nextCursor: null }),
    )
  }
})

it('shows the recovered entry and focuses Mufradāt after retry', async () => {
  server.use(http.get(endpoint, () => new HttpResponse(null, { status: 503 })))
  const user = userEvent.setup()
  render(<WordMufradat word={buildMufradatWord()} />)
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mufradāt temporarily unavailable.',
    ),
  )
  mockMufradatEntry()
  const retry = screen.getByRole('button', { name: 'Retry Mufradāt' })
  await user.click(retry)
  expect(await screen.findByRole('article', { name: 'رحم' })).toBeVisible()
  expect(
    screen.getByRole('region', { name: 'Mufradāt dictionary' }),
  ).toHaveFocus()
  expect(
    screen.queryByText('Mufradāt temporarily unavailable.'),
  ).not.toBeInTheDocument()
})

it('shows an ambiguous match message without displaying an Arabic entry', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({ status: 'ambiguous', items: [], nextCursor: null }),
    ),
  )
  render(<WordMufradat word={buildMufradatWord()} />)
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent(
      'More than one Mufradāt entry may match. No entry has been selected.',
    ),
  )
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
})

it('reports no verified Mufradāt entry when grammar is unavailable', async () => {
  const requests: string[] = []
  server.use(
    http.get(endpoint, ({ request }) => {
      requests.push(request.url)
      return HttpResponse.json({
        status: 'missing',
        items: [],
        nextCursor: null,
      })
    }),
  )
  render(
    <WordMufradat word={buildWord({ grammar: { status: 'unavailable' } })} />,
  )
  expect(
    await screen.findByText(
      'No verified Mufradāt entry is available for this word.',
    ),
  ).toBeVisible()
  expect(requests).toEqual([])
})

it('shows that no verified entry is available', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({ status: 'missing', items: [], nextCursor: null }),
    ),
  )
  render(<WordMufradat word={buildMufradatWord()} />)
  expect(
    await screen.findByText(
      'No verified Mufradāt entry is available for this word.',
    ),
  ).toBeVisible()
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
})

it('expands and collapses the Arabic excerpt without moving keyboard focus', async () => {
  mockMufradatEntry()
  const fullParagraph = buildMufradatEntry().paragraphs.join(' ')
  const user = userEvent.setup()
  render(<WordMufradat word={buildMufradatWord()} />)
  await screen.findByRole('article', { name: 'رحم' })
  expect(screen.queryByText(fullParagraph)).not.toBeInTheDocument()
  expect(screen.getByText('والرحيم')).toBeVisible()
  const expand = screen.getByRole('button', {
    name: 'Read more',
    expanded: false,
  })

  await user.click(expand)

  expect(screen.getByText(fullParagraph)).toBeVisible()
  expect(expand).toHaveFocus()
  expect(expand).toHaveAttribute('aria-expanded', 'true')

  await user.click(screen.getByRole('button', { name: 'Show less' }))

  expect(screen.queryByText(fullParagraph)).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Read more', expanded: false }),
  ).toHaveFocus()
})
