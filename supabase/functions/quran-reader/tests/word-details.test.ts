import { readDocumentedJson } from '../../tests/openapi.ts'
import { createHash } from 'node:crypto'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { WordOccurrenceResponseSchema } from '../../../../packages/api-contracts/src/quran.ts'
import { importCorpus } from '../../../../apps/prototype/scripts/quran-data/corpus.ts'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import { createBundledMufradatReader } from '../bundled-mufradat'

const upstream = 'https://apis-prelive.quran.foundation/content/api/v4'
const origin = 'https://reader.example'
const firstProviderWord = {
  position: 1,
  char_type_name: 'word',
  text_uthmani: 'بِسْمِ',
  translation: { text: 'In the name', language_name: 'english' },
}
const endMarker = { position: 2, char_type_name: 'end', text_uthmani: '١' }
const providerVerse = {
  verse_key: '1:1',
  verse_number: 1,
  words: [firstProviderWord, endMarker],
}
function setupWordDetailsHandler({
  overrides = {},
  upstreamVerse = providerVerse,
}: {
  overrides?: Partial<Parameters<typeof createQuranHandler>[0]>
  upstreamVerse?: unknown
} = {}) {
  const tokenHandler = vi.fn(() =>
    HttpResponse.json({ access_token: 'test-token', expires_in: 3600 }),
  )
  const wordHandler = vi.fn(({ request }: { request: Request }) => {
    const url = new URL(request.url)
    expect(url.searchParams.get('words')).toBe('true')
    expect(url.searchParams.has('page')).toBe(false)
    return HttpResponse.json({ verse: upstreamVerse })
  })
  server.use(
    http.post(
      'https://prelive-oauth2.quran.foundation/oauth2/token',
      tokenHandler,
    ),
    http.get(`${upstream}/verses/by_key/1:1`, wordHandler),
  )
  const handle = createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    ...overrides,
  })
  const requestQuranReader = (path: string) => handle(buildWordRequest(path))
  return { requestQuranReader, tokenHandler, wordHandler }
}
function buildWordRequest(path: string) {
  return new Request(`https://edge.example/functions/v1/quran-reader/${path}`, {
    headers: { Origin: origin },
  })
}

const wordDetailsPath = 'v3/chapters/1/verses/1/words/1'

it('returns the requested word and translation', async () => {
  const readMorphology = vi.fn()
  const { requestQuranReader } = setupWordDetailsHandler({
    overrides: { readMorphology },
  })

  const response = await requestQuranReader(wordDetailsPath)

  expect(response.status).toBe(200)
  expect(WordOccurrenceResponseSchema.parse(await response.json())).toEqual({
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
  expect(readMorphology).not.toHaveBeenCalled()
})

it('reuses the token for concurrent word requests', async () => {
  const { requestQuranReader, tokenHandler, wordHandler } =
    setupWordDetailsHandler()

  const responses = await Promise.all([
    requestQuranReader(wordDetailsPath),
    requestQuranReader(wordDetailsPath),
  ])

  expect(responses.map((response) => response.status)).toEqual([200, 200])
  expect(tokenHandler).toHaveBeenCalledTimes(1)
  expect(wordHandler).toHaveBeenCalledTimes(2)
})

it('returns no-store for word details', async () => {
  const { requestQuranReader } = setupWordDetailsHandler()

  const response = await requestQuranReader(wordDetailsPath)

  expect(response.headers.get('cache-control')).toBe('no-store')
})

it.each([
  [
    'returns a missing translation when the annotation is absent',
    {
      ...providerVerse,
      words: [{ ...firstProviderWord, translation: null }, endMarker],
    },
    200,
  ],
  [
    'returns 502 for a malformed annotation',
    {
      ...providerVerse,
      words: [{ ...firstProviderWord, translation: { text: 4 } }, endMarker],
    },
    502,
  ],
  [
    'returns 404 for a mismatched verse',
    { ...providerVerse, verse_key: '2:1' },
    404,
  ],
  [
    'returns 502 for a nonsequential word list',
    {
      ...providerVerse,
      words: [firstProviderWord, { ...endMarker, position: 1 }],
    },
    502,
  ],
])('%s', async (_case, verse, status) => {
  const { requestQuranReader } = setupWordDetailsHandler({
    upstreamVerse: verse,
  })

  const response = await requestQuranReader(wordDetailsPath)

  expect(response.status).toBe(status)
  if (status === 200)
    expect(
      WordOccurrenceResponseSchema.parse(await response.json()).translation
        .status,
    ).toBe('missing')
})

it('returns 400 for invalid query parameters', async () => {
  const { requestQuranReader, wordHandler } = setupWordDetailsHandler()

  for (const path of [
    `${wordDetailsPath}?include=grammar,grammar`,
    `${wordDetailsPath}?include=unknown`,
    `${wordDetailsPath}?laneLookup=0`,
    `${wordDetailsPath}?position=2`,
    `${wordDetailsPath}?wordFields=grammar&include=grammar`,
    'v3/chapters/1/verses?include=words,words',
    'v3/chapters/1/verses?include=words&include=words',
    'verses?chapter=1&wordFields=words',
  ])
    expect((await requestQuranReader(path)).status).toBe(400)

  expect(wordHandler).not.toHaveBeenCalled()
})

it('returns 404 for an end marker', async () => {
  const { requestQuranReader } = setupWordDetailsHandler()

  expect(
    (await requestQuranReader('v3/chapters/1/verses/1/words/2')).status,
  ).toBe(404)
})

it('returns 404 when expected Arabic differs', async () => {
  const { requestQuranReader } = setupWordDetailsHandler()

  expect(
    (
      await requestQuranReader(
        `${wordDetailsPath}?arabic=${encodeURIComponent('رَحْمَة')}`,
      )
    ).status,
  ).toBe(404)
})

it('reports grammar temporarily unavailable when grammar is requested without its source', async () => {
  const { requestQuranReader } = setupWordDetailsHandler()

  const response = await requestQuranReader(
    `${wordDetailsPath}?include=grammar`,
  )

  expect(response.status).toBe(200)
  expect(
    WordOccurrenceResponseSchema.parse(await response.json()).grammar?.result
      .status,
  ).toBe('temporarily_unavailable')
})

it('reports dictionary availability as unknown when morphology has no matching word', async () => {
  const morphology = importCorpus(
    '(1:1:2:1)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  const { requestQuranReader } = setupWordDetailsHandler({
    overrides: { readMorphology: async () => morphology },
  })

  const response = await requestQuranReader(
    `${wordDetailsPath}?include=grammar,lane,mufradat`,
  )

  expect(response.status).toBe(200)
  expect(
    WordOccurrenceResponseSchema.parse(await response.json()),
  ).toMatchObject({
    grammar: { result: { status: 'unavailable' } },
    lane: { status: 'unknown' },
    mufradat: { status: 'unknown' },
  })
})

it('returns words without morphology for a words-only verse request', async () => {
  const readMorphology = vi.fn()
  const { requestQuranReader } = setupWordDetailsHandler({
    overrides: { readMorphology },
  })
  server.use(
    http.get(`${upstream}/verses/by_chapter/1`, () =>
      HttpResponse.json({
        verses: [
          {
            ...providerVerse,
            text_uthmani: firstProviderWord.text_uthmani,
            translations: [{ resource_id: 85, text: 'In the name' }],
          },
        ],
        pagination: { next_page: null },
      }),
    ),
  )

  const response = await requestQuranReader(
    'v3/chapters/1/verses?include=words',
  )

  expect(response.status).toBe(200)
  expect((await response.json()).items[0].words[0]).toMatchObject({
    meaning: 'In the name',
  })
  expect(readMorphology).not.toHaveBeenCalled()
})

function setupDictionarySources() {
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
  const { requestQuranReader } = setupWordDetailsHandler({
    overrides: {
      readMorphology,
      lane: {
        page: lanePage,
        loadIndex: vi.fn(),
        loadCoverageIndex: vi.fn(),
      },
      mufradat: {
        page: mufradatPage,
        loadIndex: vi.fn(),
        loadCoverageIndex: vi.fn(),
      },
    },
  })
  return { requestQuranReader, readMorphology, lanePage, mufradatPage }
}

it('returns other source results when Lane fails', async () => {
  const { requestQuranReader, lanePage, mufradatPage } =
    setupDictionarySources()

  const path = `${wordDetailsPath}?include=grammar,lane,mufradat`
  const request = buildWordRequest(path)

  const response = await requestQuranReader(path)

  expect(response.status).toBe(200)
  expect(
    WordOccurrenceResponseSchema.parse(
      await readDocumentedJson(request, response),
    ),
  ).toMatchObject({
    translation: { status: 'available' },
    grammar: { result: { status: 'available' } },
    lane: { status: 'temporarily_unavailable' },
    mufradat: { status: 'missing' },
  })
  expect(lanePage).toHaveBeenCalledTimes(1)
  expect(mufradatPage).toHaveBeenCalledTimes(1)
})

it('reads morphology once for multiple requested sources', async () => {
  const { requestQuranReader, readMorphology } = setupDictionarySources()

  const response = await requestQuranReader(
    `${wordDetailsPath}?include=grammar,lane,mufradat`,
  )

  expect(response.status).toBe(200)
  expect(readMorphology).toHaveBeenCalledTimes(1)
})

it.each([1, 64, 128])(
  'returns word %i and its translation from a long verse',
  async (position) => {
    const { requestQuranReader } = setupWordDetailsHandler()
    const words = Array.from({ length: 128 }, (_, index) => ({
      ...firstProviderWord,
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

    const response = await requestQuranReader(
      `v3/chapters/2/verses/282/words/${position}`,
    )

    expect(response.status).toBe(200)
    expect(
      WordOccurrenceResponseSchema.parse(await response.json()),
    ).toMatchObject({
      word: { chapter: 2, verse: 282, position },
      translation: { meaning: `Gloss ${position}` },
    })
  },
)

it('returns 502 and cancels the provider when required content times out', async () => {
  const { requestQuranReader } = setupWordDetailsHandler({
    overrides: { timeoutMs: 200 },
  })
  const { promise: cancelled, resolve } = Promise.withResolvers<void>()
  server.use(
    http.get(`${upstream}/verses/by_key/1:1`, async ({ request }) => {
      if (request.signal.aborted) resolve()
      else
        request.signal.addEventListener('abort', () => resolve(), {
          once: true,
        })
      await cancelled
      return HttpResponse.json({ verse: providerVerse })
    }),
  )

  expect((await requestQuranReader(wordDetailsPath)).status).toBe(502)
  await cancelled
})

it('returns the translation and a temporary Lane failure when Lane stalls', async () => {
  const morphology = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  let dictionarySignal: AbortSignal | undefined
  const readLanePage = vi.fn((_query, signal: AbortSignal) => {
    dictionarySignal = signal
    return new Promise<never>(() => {})
  })
  const { requestQuranReader } = setupWordDetailsHandler({
    overrides: {
      readMorphology: async () => morphology,
      lane: {
        page: readLanePage,
        loadIndex: vi.fn(),
        loadCoverageIndex: vi.fn(),
      },
    },
  })

  const response = await requestQuranReader(`${wordDetailsPath}?include=lane`)

  expect(response.status).toBe(200)
  expect(dictionarySignal?.aborted).toBe(true)
  expect(
    WordOccurrenceResponseSchema.parse(await response.json()),
  ).toMatchObject({
    translation: { status: 'available' },
    lane: { status: 'temporarily_unavailable' },
  })
})

function setupMufradatWordPages() {
  const morphology = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN\n(1:1:2:1)\tbi\tP\tPREFIX|bi+\n(1:1:2:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  const files = new Map<string, Uint8Array>()
  const ids = Array.from({ length: 5 }, (_, index) => `jk-l${index + 1}`)
  const addJsonFile = (path: string, value: unknown) => {
    files.set(path, Buffer.from(JSON.stringify(value)))
  }
  addJsonFile('index.json', { roots: { سمو: ids }, lemmas: {} })
  for (const [index, id] of ids.entries()) {
    addJsonFile(`entries/${id}.json`, {
      id,
      headword: 'سمو',
      startLine: index + 1,
      endLine: index + 1,
      sourceUrl: `https://github.com/OpenITI/0525AH/blob/${'a'.repeat(40)}/data/0502RaghibIsbahani/0502RaghibIsbahani.Mufradat/0502RaghibIsbahani.Mufradat.JK001150-ara1#L1-L1`,
      raw: 'سمو',
      pages: [],
      paragraphs: ['سمو'],
    })
  }
  addJsonFile('manifest.json', {
    files: Object.fromEntries(
      Array.from(files, ([path, bytes]) => [
        path,
        createHash('sha256').update(bytes).digest('hex'),
      ]),
    ),
  })
  const mufradat = createBundledMufradatReader(async (url) => {
    const bytes = files.get(url.pathname.slice(1))
    if (!bytes) throw new Error('Unexpected asset')
    return bytes
  }, new URL('file:///'))
  const { requestQuranReader } = setupWordDetailsHandler({
    overrides: { readMorphology: async () => morphology, mufradat },
    upstreamVerse: {
      ...providerVerse,
      words: [
        firstProviderWord,
        { ...firstProviderWord, position: 2 },
        { ...endMarker, position: 3 },
      ],
    },
  })

  return { requestQuranReader, ids }
}

it('returns successive Mufradat entries and rejects a stale cursor', async () => {
  const { requestQuranReader, ids } = setupMufradatWordPages()

  const firstResponse = await requestQuranReader(
    `${wordDetailsPath}?include=mufradat`,
  )
  const firstPage = WordOccurrenceResponseSchema.parse(
    await firstResponse.json(),
  ).mufradat

  expect(firstPage).toMatchObject({ status: 'ambiguous', total: 5 })

  if (!firstPage || !('nextCursor' in firstPage) || !firstPage.nextCursor)
    throw new Error('Expected a Mufradat continuation')

  const secondResponse = await requestQuranReader(
    `${wordDetailsPath}?include=mufradat&mufradatCursor=${firstPage.nextCursor}`,
  )
  const secondPage = WordOccurrenceResponseSchema.parse(
    await secondResponse.json(),
  ).mufradat

  expect(secondPage).toMatchObject({
    status: 'ambiguous',
    items: [{ id: ids[4] }],
    nextCursor: null,
  })

  const staleCursor = `${'b'.repeat(64)}${firstPage.nextCursor.slice(64)}`

  expect(
    (
      await requestQuranReader(
        `${wordDetailsPath}?include=mufradat&mufradatCursor=${staleCursor}`,
      )
    ).status,
  ).toBe(400)
})

it('returns v3 occurrence identity and the requested attributed grammar', async () => {
  const { requestQuranReader } = setupWordDetailsHandler()
  const response = await requestQuranReader(
    'v3/chapters/1/verses/1/words/1?include=grammar',
  )

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    word: {
      chapter: 1,
      verse: 1,
      position: 1,
      arabic: 'بِسْمِ',
      transliteration: null,
    },
    translation: {
      status: 'available',
      source: 'Quran Foundation',
      language: 'en',
      meaning: 'In the name',
    },
    grammar: {
      source: 'Quranic Arabic Corpus 0.4',
      result: { status: 'temporarily_unavailable' },
    },
  })
})

it('follows a v3 Mufradat continuation only for the same occurrence', async () => {
  const { requestQuranReader, ids } = setupMufradatWordPages()
  const path = 'v3/chapters/1/verses/1/words'

  const initial = await requestQuranReader(`${path}/1?include=mufradat`)
  const { mufradat } = await initial.json()
  const continuation = `?include=mufradat&mufradatCursor=${mufradat.nextCursor}`

  const next = await requestQuranReader(`${path}/1${continuation}`)
  const otherWord = await requestQuranReader(`${path}/2${continuation}`)

  expect(next.status).toBe(200)
  expect((await next.json()).mufradat).toMatchObject({
    items: [{ id: ids[4], paragraphs: ['سمو'] }],
    nextCursor: null,
  })
  expect(otherWord.status).toBe(400)
  expect(await otherWord.json()).toMatchObject({ code: 'INVALID_CURSOR' })
})
