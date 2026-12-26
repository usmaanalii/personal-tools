/// <reference lib="es2024.promise" />
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../src/test-server'
import {
  buildLanePage,
  buildWord,
} from '@prototype/src/features/quran/quran-fixtures.test-data'
import { importCorpus } from 'edge-functions/quran-reader/corpus'
import { WordGrammarSchema } from '@scratch-pages/api-contracts/quran'
import { WordDictionary } from './word-dictionary'
import { buildLaneEntry } from './test-utils/lane-entry'

const endpoint = '*/functions/v1/quran-reader/v3/dictionaries/lane/entries'

function buildDictionaryWord() {
  const segments = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']?.words['1:1:1']?.segments
  return buildWord({
    grammar: WordGrammarSchema.parse({ status: 'available', segments }),
  })
}

it('shows all 13 Lane entries and links to the last entry’s source', async () => {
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
