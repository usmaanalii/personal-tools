import type { CoveragePageResponse } from '@scratch-pages/api-contracts/quran-coverage'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../src/test-server'
import QuranDataCoverage from './quran-data-coverage'

const lookupUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/quran-reader/v3/coverage`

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

it('shows pinned dictionary coverage by word position and direct root', () => {
  render(<QuranDataCoverage />)

  const coverage = screen.getByRole('table', { name: 'Dictionary coverage' })
  expect(
    within(coverage).getByRole('row', {
      name: /All Corpus positions.*49,452 of 77,429.*63\.87%/,
    }),
  ).toBeVisible()
  expect(
    within(coverage).getByRole('row', {
      name: /Distinct Corpus roots.*1,283 of 1,642.*78\.14%/,
    }),
  ).toBeVisible()
})

it('offers a named search icon for an Arabic query', () => {
  render(<QuranDataCoverage />)

  const search = screen.getByRole('button', { name: 'Search' })

  expect(search).not.toHaveTextContent(/\S/)
  expect(search.querySelector('svg')).toBeVisible()
})

it('looks up a word with the keyboard and shows separate occurrences', async () => {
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
  render(<QuranDataCoverage />)
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    'أَظْلَمَ{Enter}',
  )

  expect(await screen.findByText('2:20, word 11')).toBeVisible()
  expect(screen.getByText('53:52, word 8')).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('2 Corpus occurrences')
})

it('shows direct root-index results independently for each source', async () => {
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
  render(<QuranDataCoverage />)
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

it('shows the dictionary evidence for each analysis at one word position', async () => {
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
  render(<QuranDataCoverage />)
  await user.type(
    screen.getByRole('textbox', { name: 'Arabic query' }),
    'فَإِمَّا{Enter}',
  )

  const first = await screen.findByRole('group', { name: 'Corpus segment 2' })
  expect(within(first).getByText('Lane: No indexed match')).toBeVisible()
  expect(
    within(first).getByText('Mufradāt: Temporarily unavailable'),
  ).toBeVisible()
  const second = screen.getByRole('group', { name: 'Corpus segment 3' })
  expect(within(second).getByText('Lane: No lexical key')).toBeVisible()
  expect(within(second).getByText('Mufradāt: No lexical key')).toBeVisible()
})

it('keeps results after a failed continuation and retries the submitted word', async () => {
  let attempts = 0
  const firstPage = Array.from({ length: 25 }, (_, index) => ({
    chapter: 2,
    verse: index + 2,
    position: 1,
    spelling: 'كَانَ',
    analyses: [],
  }))
  const continuation = 'fixture.25.word-binding'
  serveLookup('word', 'كان', (cursor) => {
    if (cursor === null)
      return HttpResponse.json({
        mode: 'word',
        total: 26,
        nextCursor: continuation,
        items: firstPage,
      } satisfies CoveragePageResponse)
    if (cursor !== continuation) return new HttpResponse(null, { status: 400 })
    if (++attempts === 1) return new HttpResponse(null, { status: 503 })

    return HttpResponse.json({
      mode: 'word',
      total: 26,
      nextCursor: null,
      items: [
        { chapter: 2, verse: 27, position: 2, spelling: 'كَانَ', analyses: [] },
      ],
    } satisfies CoveragePageResponse)
  })
  const user = userEvent.setup()
  render(<QuranDataCoverage />)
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
  expect(screen.getByText('2:2, word 1')).toBeVisible()

  await user.click(retry)

  expect(await screen.findByText('2:27, word 2')).toBeVisible()
  expect(screen.getByText('2:2, word 1')).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent(
    /^26 Corpus occurrences$/,
  )
  expect(
    screen.queryByRole('button', { name: 'Load more occurrences' }),
  ).not.toBeInTheDocument()
})

it('shows a validation message for an empty query and no occurrences for a valid miss', async () => {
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
  render(<QuranDataCoverage />)
  const query = screen.getByRole('textbox', { name: 'Arabic query' })
  await user.click(screen.getByRole('button', { name: 'Search' }))
  expect(query).toHaveFocus()
  expect(query).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByRole('status')).toHaveTextContent(
    'Enter an Arabic word or root.',
  )

  await user.type(query, 'أبجدهوز{Enter}')
  expect(await screen.findByText('No Corpus occurrences found.')).toBeVisible()
  expect(query).toHaveAttribute('aria-invalid', 'false')
})

it('shows historical, documented and unknown source coverage', () => {
  render(<QuranDataCoverage />)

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
