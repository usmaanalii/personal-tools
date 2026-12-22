import { expect, it } from 'vitest'
import { createQuranHandler } from '../handler'
import { createCoverageLookup, type CoverageIndex } from '../coverage'
import { CoverageLookupResponseSchema } from '../../../../packages/api-contracts/src/quran-coverage'

const origin = 'https://usmaanalii.github.io'

function requestCoverage(
  handler: ReturnType<typeof createQuranHandler>,
  parameters: Record<string, string>,
) {
  const params = new URLSearchParams(parameters)
  return handler(
    new Request(
      `https://example.test/functions/v1/quran-reader/v2/coverage/lookup?${params}`,
      { headers: { Origin: origin } },
    ),
  )
}

it('returns ordered word pages and rejects cursors for a different word or corpus revision', async () => {
  const words = Array.from({ length: 26 }, (_, index) => ({
    chapter: 2,
    verse: index + 1,
    position: 1,
    spelling: 'كَانَ',
    analyses: [],
  }))
  let index: CoverageIndex = {
    revision: 'fixture',
    words: {
      كان: words,
      كاتب: words.map((word) => ({ ...word, spelling: 'كَاتِب' })),
    },
    roots: {},
  }
  const dictionary = async () => ({ roots: {}, lemmas: {} })
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: '',
    origins: [origin],
    lookupCoverage: createCoverageLookup(async () => index, {
      lane: dictionary,
      mufradat: dictionary,
    }),
  })
  const lookup = (query: string, cursor?: string) =>
    requestCoverage(handler, { mode: 'word', query, ...(cursor && { cursor }) })

  const firstResponse = await lookup('كان')

  expect(firstResponse.status).toBe(200)
  const first = CoverageLookupResponseSchema.parse(await firstResponse.json())
  if (first.mode !== 'word' || !first.nextCursor)
    throw new Error('Expected a word continuation')
  expect(first.total).toBe(26)
  expect(first.occurrences).toEqual(words.slice(0, 25))

  const next = await lookup('كَانَ', first.nextCursor)

  expect(next.status).toBe(200)
  expect(await next.json()).toEqual({
    mode: 'word',
    total: 26,
    occurrences: words.slice(25),
    nextCursor: null,
  })

  const differentWord = await lookup('كاتب', first.nextCursor)
  expect(differentWord.status).toBe(400)
  expect(await differentWord.json()).toEqual({
    error: 'Restart the lookup to see current results.',
  })

  index = { ...index, revision: 'updated' }
  const staleRevision = await lookup('كان', first.nextCursor)
  expect(staleRevision.status).toBe(400)
  expect(await staleRevision.json()).toEqual({
    error: 'Restart the lookup to see current results.',
  })
})

it('returns word-level dictionary coverage without Quran Foundation credentials', async () => {
  const lookupCoverage = createCoverageLookup(
    async () => ({
      revision: 'fixture',
      words: {
        ٱلله: [
          {
            chapter: 1,
            verse: 1,
            position: 2,
            spelling: 'ٱللَّهِ',
            analyses: [{ segment: 1, root: 'اله', lemma: 'ٱللَّه' }],
          },
        ],
      },
      roots: { اله: 1 },
    }),
    {
      lane: async () => ({ roots: { اله: ['n1'] }, lemmas: { ٱللَّه: [] } }),
      mufradat: async () => ({ roots: {}, lemmas: { ٱللَّه: ['jk-l575'] } }),
    },
  )
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: '',
    origins: [origin],
    lookupCoverage,
  })
  const response = await requestCoverage(handler, {
    mode: 'word',
    query: 'ٱللَّهِ',
  })

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    mode: 'word',
    total: 1,
    nextCursor: null,
    occurrences: [
      {
        chapter: 1,
        verse: 1,
        position: 2,
        spelling: 'ٱللَّهِ',
        analyses: [
          {
            segment: 1,
            root: 'اله',
            lemma: 'ٱللَّه',
            lane: { status: 'missing' },
            mufradat: { status: 'indexed', count: 1, basis: 'lemma' },
          },
        ],
      },
    ],
  })
})

it('returns dictionary coverage for the exact root spelling using root matches', async () => {
  const lookup = createCoverageLookup(
    async () => ({ revision: 'fixture', words: {}, roots: { ظلم: 4 } }),
    {
      lane: async () => ({
        roots: { ظلم: ['n1'] },
        lemmas: { ظلم: ['n2', 'n3'] },
      }),
      mufradat: async () => ({ roots: {}, lemmas: { ظلم: ['jk-l1'] } }),
    },
  )
  const signal = new AbortController().signal

  const root = await lookup({ mode: 'root', query: 'ظلم' }, signal)
  const marked = await lookup({ mode: 'root', query: 'ظَلَم' }, signal)

  expect(root).toEqual({
    mode: 'root',
    root: 'ظلم',
    total: 4,
    lane: { status: 'indexed', count: 1, basis: 'root' },
    mufradat: { status: 'missing' },
  })
  expect(marked).toEqual({
    mode: 'root',
    root: 'ظَلَم',
    total: 0,
    lane: { status: 'missing' },
    mufradat: { status: 'missing' },
  })
})

it('returns v3 word coverage with canonical coordinates and source counts', async () => {
  const word = {
    chapter: 2,
    verse: 1,
    position: 1,
    spelling: 'كَانَ',
    analyses: [{ segment: 1, root: 'كون', lemma: null }],
  }
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: '',
    origins: [origin],
    lookupCoverage: createCoverageLookup(
      async () => ({ revision: 'fixture', words: { كان: [word] }, roots: {} }),
      {
        lane: async () => ({ roots: { كون: ['n1'] }, lemmas: {} }),
        mufradat: async () => ({ roots: {}, lemmas: {} }),
      },
    ),
  })

  const response = await handler(
    new Request(
      'https://example.test/functions/v1/quran-reader/v3/coverage?mode=word&query=كان',
      { headers: { Origin: origin } },
    ),
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    mode: 'word',
    total: 1,
    items: [
      {
        ...word,
        analyses: [
          {
            ...word.analyses[0],
            lane: { status: 'indexed', count: 1, basis: 'root' },
            mufradat: { status: 'missing' },
          },
        ],
      },
    ],
    nextCursor: null,
  })
})
