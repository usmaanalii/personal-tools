import { buildProblemResponse } from '@scratch-pages/api-contracts/error'
import {
  COVERAGE_PAGE_SIZE,
  type CoveragePageResponse,
} from '@scratch-pages/api-contracts/quran-coverage'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import QuranWordRootCoverage from './quran-word-root-coverage'

const lookupUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/quran-reader/v3/word-root-coverage`

function serveLookup(
  mode: CoveragePageResponse['mode'],
  query: string,
  response: (cursor: string | null) => Response,
) {
  server.use(
    http.get(lookupUrl, ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get('mode') !== mode || params.get('query') !== query)
        return new HttpResponse(null, { status: 404 })

      return response(params.get('cursor'))
    }),
  )
}

function initialResult(result: CoveragePageResponse) {
  return (cursor: string | null) =>
    cursor === null
      ? HttpResponse.json(result)
      : new HttpResponse(null, { status: 400 })
}

it('shows dictionary coverage by word position and root', () => {
  render(<QuranWordRootCoverage />)

  const coverage = screen.getByRole('table', { name: 'Dictionary coverage' })
  expect(
    within(coverage).getByRole('row', {
      name: /All Corpus positions.*54,449 of 77,429.*70\.32%.*71,249 of 77,429.*92\.02%/,
    }),
  ).toBeVisible()
  expect(
    within(coverage).getByRole('row', {
      name: /Distinct Corpus roots.*1,380 of 1,642.*84\.04%.*1,554 of 1,642.*94\.64%/,
    }),
  ).toBeVisible()
})

it('offers a named search icon for an Arabic query', () => {
  render(<QuranWordRootCoverage />)

  const search = screen.getByRole('button', { name: 'Search' })

  expect(search).not.toHaveTextContent(/\S/)
  expect(search.querySelector('svg')).toBeVisible()
})

it('shows both occurrences when the reader presses Enter', async () => {
  serveLookup(
    'word',
    'أَظْلَمَ',
    initialResult({
      mode: 'word',
      total: 2,
      nextCursor: null,
      items: [
        {
          chapter: 2,
          verse: 20,
          position: 11,
          spelling: 'أَظْلَمَ',
          analyses: [],
        },
        {
          chapter: 53,
          verse: 52,
          position: 8,
          spelling: 'أَظْلَمَ',
          analyses: [],
        },
      ],
    }),
  )
  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    'أَظْلَمَ{Enter}',
  )

  expect(await screen.findByText('2:20, word 11')).toBeVisible()
  expect(screen.getByText('53:52, word 8')).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('2 Corpus occurrences')
})

it('shows each dictionary’s matches for the requested root', async () => {
  serveLookup(
    'root',
    'بعد',
    initialResult({
      mode: 'root',
      root: 'بعد',
      total: 3,
      lane: { status: 'missing' },
      mufradat: { status: 'indexed', count: 2, basis: 'root' },
    }),
  )
  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Lookup type' }),
    'root',
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    'بعد{Enter}',
  )

  expect(await screen.findByRole('heading', { name: 'بعد' })).toBeVisible()
  expect(screen.getByText('Lane: No indexed match')).toBeVisible()
  expect(
    screen.getByText('Mufradāt: 2 indexed matches (root association)'),
  ).toBeVisible()
  expect(
    screen.getByText('Quran Foundation: Unmeasured for this query'),
  ).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('3 Corpus occurrences')
})

it.each([null, 'next'])(
  'offers a retry when an empty first page reports one occurrence with cursor %s',
  async (nextCursor) => {
    const query = 'كان'
    serveLookup(
      'word',
      query,
      initialResult({ mode: 'word', total: 1, nextCursor, items: [] }),
    )

    const user = userEvent.setup()
    render(<QuranWordRootCoverage />)

    await user.type(
      screen.getByRole('textbox', { name: 'Arabic query' }),
      `${query}{Enter}`,
    )

    expect(
      await screen.findByRole('button', { name: 'Retry lookup' }),
    ).toBeVisible()
  },
)

it('offers a retry when the next cursor exceeds the lookup request limit', async () => {
  const query = 'كان'
  serveLookup(
    'word',
    query,
    initialResult({
      mode: 'word',
      total: 2,
      nextCursor: 'x'.repeat(161),
      items: [
        { chapter: 2, verse: 2, position: 1, spelling: query, analyses: [] },
      ],
    }),
  )

  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)

  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    `${query}{Enter}`,
  )

  expect(
    await screen.findByRole('button', { name: 'Retry lookup' }),
  ).toBeVisible()
})

it('offers a retry when the lookup returns a different root', async () => {
  const query = 'بعد'
  serveLookup(
    'root',
    query,
    initialResult({
      mode: 'root',
      root: 'ظلم',
      total: 3,
      lane: { status: 'missing' },
      mufradat: { status: 'missing' },
    }),
  )

  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Lookup type' }),
    'root',
  )
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    `${query}{Enter}`,
  )

  expect(
    await screen.findByRole('button', { name: 'Retry lookup' }),
  ).toBeVisible()
})

it('reports one Corpus occurrence with dictionary evidence for both analyses', async () => {
  serveLookup(
    'word',
    'فَإِمَّا',
    initialResult({
      mode: 'word',
      total: 1,
      nextCursor: null,
      items: [
        {
          chapter: 8,
          verse: 57,
          position: 1,
          spelling: 'فَإِمَّا',
          analyses: [
            {
              segment: 2,
              root: null,
              lemma: 'إِن',
              lane: { status: 'missing' },
              mufradat: { status: 'temporarily_unavailable' },
            },
            {
              segment: 3,
              root: null,
              lemma: null,
              lane: { status: 'no_key' },
              mufradat: { status: 'no_key' },
            },
          ],
        },
      ],
    }),
  )
  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    'فَإِمَّا{Enter}',
  )

  const first = await screen.findByRole('group', { name: 'Corpus segment 2' })

  expect(screen.getByRole('status')).toHaveTextContent(/^1 Corpus occurrence$/)
  expect(within(first).getByText('Lane: No indexed match')).toBeVisible()
  expect(
    within(first).getByText('Mufradāt: Temporarily unavailable'),
  ).toBeVisible()
  const second = screen.getByRole('group', { name: 'Corpus segment 3' })
  expect(within(second).getByText('Lane: No lexical key')).toBeVisible()
  expect(within(second).getByText('Mufradāt: No lexical key')).toBeVisible()
})

it('keeps earlier results and offers only a restart for an expired lookup', async () => {
  const query = 'كان'
  const first = {
    mode: 'word',
    total: 2,
    nextCursor: 'expired',
    items: [
      { chapter: 2, verse: 2, position: 1, spelling: query, analyses: [] },
    ],
  } satisfies CoveragePageResponse

  serveLookup('word', query, (cursor) =>
    cursor === 'expired'
      ? buildProblemResponse(
          {
            status: 400,
            code: 'INVALID_CURSOR',
            title: 'Invalid cursor',
            detail: 'Restart the lookup to see current results.',
          },
          {},
        )
      : HttpResponse.json(first),
  )

  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)
  const input = screen.getByRole('textbox', { name: 'Arabic query' })
  await user.type(input, `${query}{Enter}`)
  const more = await screen.findByRole('button', {
    name: 'Load more occurrences',
  })

  await user.clear(input)
  await user.type(input, 'كاتب')
  await user.click(more)

  const restart = await screen.findByRole('button', { name: 'Restart lookup' })
  expect(screen.getByRole('status')).toHaveTextContent(
    'Restart the lookup to see current results.',
  )
  expect(screen.getByText('2:2, word 1')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Retry loading more' }),
  ).not.toBeInTheDocument()

  serveLookup(
    'word',
    query,
    initialResult({ ...first, nextCursor: null, total: 1 }),
  )

  await user.click(restart)

  expect(await screen.findByText('1 Corpus occurrence')).toHaveFocus()
  expect(input).toHaveValue('كاتب')
})

it('keeps earlier occurrences and offers retry when a page points back to an earlier cursor', async () => {
  const query = 'كان'

  function buildPage(verse: number, nextCursor: string) {
    return HttpResponse.json({
      mode: 'word',
      total: 4,
      nextCursor,
      items: [
        { chapter: 2, verse, position: 1, spelling: query, analyses: [] },
      ],
    } satisfies CoveragePageResponse)
  }

  serveLookup('word', query, (cursor) => {
    switch (cursor) {
      case null:
        return buildPage(2, 'second')
      case 'second':
        return buildPage(3, 'third')
      case 'third':
        return buildPage(4, 'second')
      default:
        return new HttpResponse(null, { status: 400 })
    }
  })

  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    `${query}{Enter}`,
  )

  const more = { name: 'Load more occurrences' }
  await user.click(await screen.findByRole('button', more))
  await screen.findByText('2:3, word 1')

  await user.click(screen.getByRole('button', more))

  expect(
    await screen.findByRole('button', { name: 'Retry loading more' }),
  ).toBeVisible()
  expect(screen.getByText('2:2, word 1')).toBeVisible()
  expect(screen.getByText('2:3, word 1')).toBeVisible()
  expect(screen.queryByText('2:4, word 1')).not.toBeInTheDocument()
})

it.each([
  'unavailable',
  'repeated position',
  'missing position',
  'extra position',
  'extra cursor',
])(
  'keeps focus on lookup status through a retry of the original word (%s)',
  async (failure) => {
    let attempts = 0
    const firstPage = Array.from(
      { length: COVERAGE_PAGE_SIZE },
      (_, index) => ({
        chapter: 2,
        verse: index + 2,
        position: 1,
        spelling: 'كَانَ',
        analyses: [],
      }),
    )
    const continuation = 'fixture.25.word-binding'
    const lastItem = {
      chapter: 2,
      verse: 27,
      position: 2,
      spelling: 'كَانَ',
      analyses: [],
    }
    const lastPage = {
      mode: 'word',
      total: 26,
      nextCursor: null,
      items: [lastItem],
    } satisfies CoveragePageResponse

    serveLookup('word', 'كان', (cursor) => {
      if (cursor === null)
        return HttpResponse.json({
          mode: 'word',
          total: 26,
          nextCursor: continuation,
          items: firstPage,
        } satisfies CoveragePageResponse)
      if (cursor !== continuation)
        return new HttpResponse(null, { status: 400 })
      if (++attempts > 1) return HttpResponse.json(lastPage)

      switch (failure) {
        case 'repeated position':
          return HttpResponse.json({
            ...lastPage,
            items: firstPage.slice(0, 1),
          })
        case 'missing position':
          return HttpResponse.json({ ...lastPage, items: [] })
        case 'extra position':
          return HttpResponse.json({
            ...lastPage,
            items: [lastItem, { ...lastItem, verse: 28 }],
          })
        case 'extra cursor':
          return HttpResponse.json({
            ...lastPage,
            nextCursor: 'fixture.50.word-binding',
          })
        default:
          return new HttpResponse(null, { status: 503 })
      }
    })

    const user = userEvent.setup()
    render(<QuranWordRootCoverage />)
    const query = screen.getByRole('textbox', { name: 'Arabic query' })

    await user.type(query, 'كان{Enter}')
    const loadMore = await screen.findByRole('button', {
      name: 'Load more occurrences',
    })

    expect(screen.getByRole('status')).toHaveTextContent(
      '26 Corpus occurrences, showing 25',
    )

    await user.clear(query)
    await user.type(query, 'كاتب')
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Lookup type' }),
      'root',
    )
    await user.click(loadMore)

    const retry = await screen.findByRole('button', {
      name: 'Retry loading more',
    })
    expect(screen.getByRole('status')).toHaveTextContent(
      'More occurrences could not be loaded.',
    )
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.getByText('2:2, word 1')).toBeVisible()

    await user.click(retry)

    expect(await screen.findByText('2:27, word 2')).toBeVisible()
    expect(screen.getByText('2:2, word 1')).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent(
      /^26 Corpus occurrences$/,
    )
    expect(screen.getByRole('status')).toHaveFocus()
    expect(
      screen.queryByRole('button', { name: 'Load more occurrences' }),
    ).not.toBeInTheDocument()
  },
)

it('clears the error description as soon as the Arabic query is valid', async () => {
  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)
  const query = screen.getByRole('textbox', { name: 'Arabic query' })

  await user.type(query, '1{Enter}')

  expect(query).toBeInvalid()

  await user.clear(query)
  await user.type(query, 'كان')

  expect(query).toBeValid()
  expect(query).toHaveAccessibleDescription(
    'Word lookup ignores short vowels. Exact root lookup uses the Corpus root spelling.',
  )
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})

it('clears the empty search error when a valid query has no matches', async () => {
  serveLookup(
    'word',
    'أبجدهوز',
    initialResult({
      mode: 'word',
      total: 0,
      nextCursor: null,
      items: [],
    }),
  )

  const user = userEvent.setup()
  render(<QuranWordRootCoverage />)
  const query = screen.getByRole('textbox', { name: 'Arabic query' })
  const error = 'Enter an Arabic word or root.'

  await user.click(screen.getByRole('button', { name: 'Search' }))

  expect(query).toHaveFocus()
  expect(query).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByRole('status')).toHaveTextContent(error)
  expect(query).toHaveAccessibleDescription(expect.stringContaining(error))

  await user.type(query, 'أبجدهوز{Enter}')

  expect(await screen.findByText('No Corpus occurrences found.')).toBeVisible()
  expect(query).toHaveAttribute('aria-invalid', 'false')
  expect(query).toHaveAccessibleDescription(
    'Word lookup ignores short vowels. Exact root lookup uses the Corpus root spelling.',
  )
})

it('shows historical, documented and unknown source coverage', () => {
  render(<QuranWordRootCoverage />)

  const coverage = screen.getByRole('table', { name: 'Source coverage' })
  expect(
    within(coverage).getByRole('row', {
      name: /Historical strict joins.*5,250 of 6,145/,
    }),
  ).toBeVisible()
  expect(
    within(coverage).getByRole('row', {
      name: /Documented production core chapters.*114 of 114/,
    }),
  ).toBeVisible()
  expect(
    within(coverage).getByRole('row', {
      name: /Current production account coverage.*Unknown/,
    }),
  ).toBeVisible()
})
