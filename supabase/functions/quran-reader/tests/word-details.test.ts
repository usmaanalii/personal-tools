import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { WordDetailsResponseSchema } from '../../../../packages/api-contracts/src/quran.ts'
import { importCorpus } from '../../../../apps/prototype/scripts/quran-data/corpus.ts'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'

const upstream = 'https://apis-prelive.quran.foundation/content/api/v4'
const origin = 'https://reader.example'
const first = {
  position: 1,
  char_type_name: 'word',
  text_uthmani: 'بِسْمِ',
  translation: { text: 'In the name', language_name: 'english' },
}
const end = { position: 2, char_type_name: 'end', text_uthmani: '١' }
const direct = { verse_key: '1:1', verse_number: 1, words: [first, end] }
function setup(
  overrides: Partial<Parameters<typeof createQuranHandler>[0]> = {},
  upstreamVerse: unknown = direct,
) {
  const token = vi.fn(() =>
    HttpResponse.json({ access_token: 'test-token', expires_in: 3600 }),
  )
  const readWord = vi.fn(({ request }: { request: Request }) => {
    const url = new URL(request.url)
    expect(url.searchParams.get('words')).toBe('true')
    expect(url.searchParams.has('page')).toBe(false)
    return HttpResponse.json({ verse: upstreamVerse })
  })
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', token),
    http.get(`${upstream}/verses/by_key/1:1`, readWord),
  )
  const handle = createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    ...overrides,
  })
  const get = (path: string) =>
    handle(
      new Request(`https://edge.example/quran-reader/${path}`, {
        headers: { Origin: origin },
      }),
    )
  return { get, token, readWord }
}
const reference = 'v2/word-details?chapter=1&verse=1&position=1'

it('serves just the requested word, shares token acquisition and keeps replies out of the cache', async () => {
  const grammar = vi.fn()
  const { get, token, readWord } = setup({ readMorphology: grammar })
  const responses = await Promise.all([get(reference), get(reference)])
  for (const response of responses) {
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(WordDetailsResponseSchema.parse(await response.json())).toEqual({
      word: {
        chapter: 1,
        verse: 1,
        position: 1,
        arabic: 'بِسْمِ',
        transliteration: null,
      },
      translation: {
        source: 'Quran Foundation',
        language: 'en',
        status: 'available',
        meaning: 'In the name',
      },
    })
  }
  expect(token).toHaveBeenCalledTimes(1)
  expect(readWord).toHaveBeenCalledTimes(2)
  expect(grammar).not.toHaveBeenCalled()
})

it.each([
  [
    'missing annotation',
    { ...direct, words: [{ ...first, translation: null }, end] },
    200,
  ],
  [
    'malformed annotation',
    { ...direct, words: [{ ...first, translation: { text: 4 } }, end] },
    502,
  ],
  ['mismatched verse', { ...direct, verse_key: '2:1' }, 404],
  [
    'invalid sequence',
    { ...direct, words: [first, { ...end, position: 1 }] },
    502,
  ],
])('distinguishes %s', async (_case, verse, status) => {
  const { get } = setup({}, verse)
  const response = await get(reference)
  expect(response.status).toBe(status)
  if (status === 200)
    expect(
      WordDetailsResponseSchema.parse(await response.json()).translation.status,
    ).toBe('missing')
})

it('rejects end markers, mismatched expected Arabic and invalid query selectors', async () => {
  const { get, readWord } = setup()
  for (const path of [
    `${reference}&include=grammar,grammar`,
    `${reference}&include=unknown`,
    `${reference}&laneLookup=0`,
    `${reference}&position=2`,
    'v2/verses?chapter=1&include=words,words',
    'verses?chapter=1&include=words',
  ])
    expect((await get(path)).status).toBe(400)
  expect(readWord).not.toHaveBeenCalled()
  expect(
    (await get(reference.replace('position=1', 'position=2'))).status,
  ).toBe(404)
  expect(
    (await get(`${reference}&arabic=${encodeURIComponent('رَحْمَة')}`)).status,
  ).toBe(404)
})

it('skips morphology for a words-only verse page', async () => {
  const grammar = vi.fn()
  const { get } = setup({ readMorphology: grammar })
  server.use(
    http.get(`${upstream}/verses/by_chapter/1`, () =>
      HttpResponse.json({
        verses: [
          {
            ...direct,
            text_uthmani: first.text_uthmani,
            translations: [{ resource_id: 85, text: 'In the name' }],
          },
        ],
        pagination: { next_page: null },
      }),
    ),
  )
  const response = await get('v2/verses?chapter=1&include=words')
  expect(response.status).toBe(200)
  expect((await response.json()).verses[0].words[0]).toMatchObject({
    meaning: 'In the name',
  })
  expect(grammar).not.toHaveBeenCalled()
})

it('isolates dictionary failure and shares one verified morphology lookup', async () => {
  const morphology = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  const readMorphology = vi.fn(async () => morphology)
  const lanePage = vi.fn(async () => {
    throw new Error('Lane unavailable')
  })
  const mufradatPage = vi.fn(async () => ({
    entries: [],
    total: 0,
    nextCursor: null,
    match: undefined,
    revision: 'a'.repeat(64),
  }))
  const { get } = setup({
    readMorphology,
    lane: {
      page: lanePage,
      legacy: vi.fn(),
      loadIndex: vi.fn(),
      loadCoverageIndex: vi.fn(),
    },
    mufradat: {
      page: mufradatPage,
      all: vi.fn(),
      legacy: vi.fn(),
      loadIndex: vi.fn(),
      loadCoverageIndex: vi.fn(),
    },
  })
  const response = await get(`${reference}&include=grammar,lane,mufradat`)
  expect(response.status).toBe(200)
  expect(WordDetailsResponseSchema.parse(await response.json())).toMatchObject({
    translation: { status: 'available' },
    grammar: { result: { status: 'available' } },
    lane: { status: 'temporarily_unavailable' },
    mufradat: { status: 'missing' },
  })
  expect(readMorphology).toHaveBeenCalledTimes(1)
  expect(lanePage).toHaveBeenCalledTimes(1)
  expect(mufradatPage).toHaveBeenCalledTimes(1)
})

it.each([1, 64, 128])(
  'looks up position %i directly in a long verse',
  async (position) => {
    const { get } = setup()
    const words = Array.from({ length: 128 }, (_, index) => ({
      ...first,
      position: index + 1,
      translation: { text: `Gloss ${index + 1}`, language_name: 'english' },
    }))
    server.use(
      http.get(`${upstream}/verses/by_key/2:282`, () =>
        HttpResponse.json({
          verse: { verse_key: '2:282', verse_number: 282, words },
        }),
      ),
    )
    const response = await get(
      `v2/word-details?chapter=2&verse=282&position=${position}`,
    )
    expect(response.status).toBe(200)
    expect(
      WordDetailsResponseSchema.parse(await response.json()),
    ).toMatchObject({
      word: { chapter: 2, verse: 282, position },
      translation: { meaning: `Gloss ${position}` },
    })
  },
)

it('propagates the required-content deadline to the provider', async () => {
  const { get } = setup({ timeoutMs: 200 })
  const { promise: cancelled, resolve } = Promise.withResolvers<void>()
  server.use(
    http.get(`${upstream}/verses/by_key/1:1`, async ({ request }) => {
      if (request.signal.aborted) resolve()
      else
        request.signal.addEventListener('abort', () => resolve(), {
          once: true,
        })
      await cancelled
      return HttpResponse.json({ verse: direct })
    }),
  )
  expect((await get(reference)).status).toBe(502)
  await cancelled
})

it('returns a valid word when an optional source stalls', async () => {
  const morphology = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  let dictionarySignal: AbortSignal | undefined
  const page = vi.fn((_query, signal: AbortSignal) => {
    dictionarySignal = signal
    return new Promise<never>(() => {})
  })
  const { get } = setup({
    readMorphology: async () => morphology,
    lane: {
      page,
      legacy: vi.fn(),
      loadIndex: vi.fn(),
      loadCoverageIndex: vi.fn(),
    },
  })
  const response = await get(`${reference}&include=lane`)
  expect(response.status).toBe(200)
  expect(dictionarySignal?.aborted).toBe(true)
  expect(WordDetailsResponseSchema.parse(await response.json())).toMatchObject({
    translation: { status: 'available' },
    lane: { status: 'temporarily_unavailable' },
  })
})
