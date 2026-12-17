import { expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { createQuranHandler } from '../handler'
import { importCorpus } from '../../../../apps/prototype/scripts/quran-data/corpus.ts'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { createBundledMorphologyReader } from '../bundled-morphology.ts'
import {
  LanePageResponseSchema,
  VersesResponseSchema,
} from '../../../../packages/api-contracts/src/quran.ts'
import { createBundledLaneReader } from '../bundled-lane.ts'
import { createBundledMufradatReader } from '../bundled-mufradat.ts'

const origin = 'https://usmaanalii.github.io'
function buildBismiChapter() {
  const chapter = importCorpus(
    '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|M|GEN',
  ).chapters['1']
  if (!chapter) throw new Error('Expected the source example to import')
  return chapter
}
function buildChapterAssets() {
  const raw = Buffer.from(JSON.stringify(buildBismiChapter()))
  const compressed = gzipSync(raw)
  return {
    raw,
    compressed,
    manifest: {
      version: 1,
      compression: 'gzip',
      chapters: [
        {
          chapter: 1,
          sha256: createHash('sha256').update(raw).digest('hex'),
          compressedSha256: createHash('sha256')
            .update(compressed)
            .digest('hex'),
          decodedBytes: raw.length,
          compressedBytes: compressed.length,
        },
      ],
    },
  }
}
async function withChapterAssets(
  run: (
    directory: string,
    assets: ReturnType<typeof buildChapterAssets>,
  ) => Promise<void>,
) {
  const directory = await mkdtemp(join(tmpdir(), 'quran-grammar-'))
  try {
    const assets = buildChapterAssets()
    await mkdir(join(directory, 'morphology'))
    await writeFile(join(directory, 'morphology/1.json.gz'), assets.compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify(assets.manifest),
    )
    await run(directory, assets)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
function buildProviderWord({ position = 1 }: { position?: number } = {}) {
  return {
    position,
    text_uthmani: 'بِسْمِ',
    char_type_name: 'word',
    translation: { text: 'In (the) name', language_name: 'english' },
    transliteration: { text: "bis'mi", language_name: 'english' },
  }
}
function buildProviderVerseResponse(
  words: unknown = [
    buildProviderWord(),
    { position: 2, text_uthmani: '١', char_type_name: 'end' },
  ],
  { verse = 1 }: { verse?: number } = {},
) {
  return {
    verses: [
      {
        verse_number: verse,
        text_uthmani: 'بِسْمِ',
        translations: [{ resource_id: 85, text: 'In the name' }],
        words,
      },
    ],
    pagination: { next_page: null },
  }
}
function mockProviderRequests(payload: unknown, legacy = false) {
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'test-token', expires_in: 3600 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
      ({ request }) => {
        const params = new URL(request.url).searchParams
        if (!legacy) {
          expect(params.get('words')).toBe('true')
          expect(params.get('word_fields')).toBe('text_uthmani')
          expect(params.get('language')).toBe('en')
        }
        expect(params.get('translations')).toBe('85')
        return HttpResponse.json(payload)
      },
    ),
  )
}
async function mockProviderAndRequestVerses(
  payload: unknown,
  {
    legacy = false,
    readMorphology,
    overrides = {},
  }: {
    legacy?: boolean
    readMorphology?: (chapter: number, signal: AbortSignal) => Promise<unknown>
    overrides?: Partial<Parameters<typeof createQuranHandler>[0]>
  } = {},
) {
  mockProviderRequests(payload, legacy)
  const handler = createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    readMorphology,
    ...overrides,
  })
  return handler(
    new Request(
      `https://example.com/functions/v1/quran-reader/${legacy ? '' : 'v2/'}verses?chapter=1`,
      { headers: { Origin: origin } },
    ),
  )
}

function buildIndexAssetReader<T>(filename: string, data: T) {
  const index = Buffer.from(JSON.stringify(data))
  const manifest = Buffer.from(
    JSON.stringify({
      files: { [filename]: createHash('sha256').update(index).digest('hex') },
    }),
  )
  return vi.fn(async (path: URL) => {
    if (path.pathname.endsWith('/manifest.json')) return manifest
    if (path.pathname.endsWith(`/${filename}`)) return index
    throw new Error('Article assets are unavailable')
  })
}

it('reports dictionary index matches without loading articles', async () => {
  const laneAssets = buildIndexAssetReader('catalogue.json', {
    roots: { سمو: ['n1', 'n2'] },
    lemmas: { ٱسْم: ['n3'] },
    entryFiles: {},
  })
  const mufradatAssets = buildIndexAssetReader('index.json', {
    roots: { سمو: ['jk-l1', 'jk-l2'] },
    lemmas: { ٱسْم: ['jk-l3'] },
  })
  const lane = createBundledLaneReader(laneAssets)
  const mufradat = createBundledMufradatReader(mufradatAssets)
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    {
      readMorphology: async () => buildBismiChapter(),
      overrides: {
        lane,
        mufradat,
      },
    },
  )
  expect(response.status).toBe(200)
  expect(
    VersesResponseSchema.parse(await response.json()).verses[0]?.words?.[0]
      ?.availability,
  ).toEqual({ corpus: 'lexical', lane: 'indexed', mufradat: 'indexed' })
  expect(
    laneAssets.mock.calls.map(([path]) => path.pathname.split('/').at(-1)),
  ).toEqual(['manifest.json', 'catalogue.json'])
  expect(
    mufradatAssets.mock.calls.map(([path]) => path.pathname.split('/').at(-1)),
  ).toEqual(['manifest.json', 'index.json'])
})

it('returns Lane availability and matching entry IDs with one catalogue read', async () => {
  mockProviderRequests(buildProviderVerseResponse())
  const assets = buildIndexAssetReader('catalogue.json', {
    roots: {},
    lemmas: { ٱسْم: ['n1'] },
    entryFiles: {},
  })
  const lane = createBundledLaneReader(assets)
  const handler = createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    readMorphology: async () => buildBismiChapter(),
    lane,
  })
  const request = (path: string) =>
    new Request(`https://example.com/functions/v1/quran-reader/v2/${path}`, {
      headers: { Origin: origin },
    })
  const verses = await handler(request('verses?chapter=1'))
  expect(
    VersesResponseSchema.parse(await verses.json()).verses[0]?.words?.[0]
      ?.availability?.lane,
  ).toBe('indexed')

  const articles = await handler(
    request(`dictionary/entries?${new URLSearchParams({ lemma: 'ٱسْم' })}`),
  )
  expect(LanePageResponseSchema.parse(await articles.json()).entryIds).toEqual([
    'n1',
  ])
  expect(
    assets.mock.calls.map(([path]) => path.pathname.split('/').at(-1)),
  ).toEqual(['manifest.json', 'catalogue.json'])
})

it('reports multiple Lane matches and missing Mufradat coverage for an empty lemma mapping', async () => {
  const lane = createBundledLaneReader(
    buildIndexAssetReader('catalogue.json', {
      roots: { سمو: ['n1', 'n2'] },
      lemmas: {},
      entryFiles: {},
    }),
  )
  const mufradat = createBundledMufradatReader(
    buildIndexAssetReader('index.json', {
      roots: { سمو: ['jk-l1'] },
      lemmas: { ٱسْم: [] },
    }),
  )
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    {
      readMorphology: async () => buildBismiChapter(),
      overrides: {
        lane,
        mufradat,
      },
    },
  )
  expect(
    VersesResponseSchema.parse(await response.json()).verses[0]?.words?.[0]
      ?.availability,
  ).toEqual({ corpus: 'lexical', lane: 'multiple', mufradat: 'missing' })
})

it('reports one indexed entry when repeated stems select the same article', async () => {
  const chapter = importCorpus(
    '(1:1:1:1)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw\n(1:1:1:2)\tsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw',
  ).chapters['1']
  const lane = createBundledLaneReader(
    buildIndexAssetReader('catalogue.json', {
      roots: { سمو: ['n1'] },
      lemmas: {},
      entryFiles: {},
    }),
  )
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([
      { ...buildProviderWord(), text_uthmani: 'سْمِسْمِ' },
    ]),
    { readMorphology: async () => chapter, overrides: { lane } },
  )
  expect(
    VersesResponseSchema.parse(await response.json()).verses[0]?.words?.[0]
      ?.availability?.lane,
  ).toBe('indexed')
})

it('returns verses with Lane temporarily unavailable and restores Lane coverage on retry', async () => {
  const laneAssets = buildIndexAssetReader('catalogue.json', {
    roots: { سمو: ['n1'] },
    lemmas: {},
    entryFiles: {},
  })
  const readLane = vi
    .fn(laneAssets)
    .mockImplementationOnce(laneAssets)
    .mockResolvedValueOnce(Buffer.from('{}'))
  const lane = createBundledLaneReader(readLane)
  const mufradat = createBundledMufradatReader(
    buildIndexAssetReader('index.json', {
      roots: { سمو: ['jk-l1'] },
      lemmas: {},
    }),
  )
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    {
      readMorphology: async () => buildBismiChapter(),
      overrides: {
        lane,
        mufradat,
      },
    },
  )
  expect(response.status).toBe(200)
  expect(
    VersesResponseSchema.parse(await response.json()).verses[0]?.words?.[0],
  ).toMatchObject({
    meaning: 'In (the) name',
    grammar: { status: 'available' },
    availability: {
      corpus: 'lexical',
      lane: 'temporarily_unavailable',
      mufradat: 'indexed',
    },
  })
  const retry = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    {
      readMorphology: async () => buildBismiChapter(),
      overrides: {
        lane,
        mufradat,
      },
    },
  )
  expect(
    VersesResponseSchema.parse(await retry.json()).verses[0]?.words?.[0]
      ?.availability?.lane,
  ).toBe('indexed')
})

it('returns a verses page at the dictionary deadline even if an index read stalls', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const started = Promise.withResolvers<void>()
    const laneAssets = buildIndexAssetReader('catalogue.json', {
      roots: {},
      lemmas: {},
      entryFiles: {},
    })
    const stalledRead = () => {
      started.resolve()
      return new Promise<Uint8Array>(() => {})
    }
    const lane = createBundledLaneReader((path) =>
      path.pathname.endsWith('/catalogue.json')
        ? stalledRead()
        : laneAssets(path),
    )
    const mufradat = createBundledMufradatReader(
      buildIndexAssetReader('index.json', {
        roots: { سمو: ['jk-l1'] },
        lemmas: {},
      }),
    )
    const pending = mockProviderAndRequestVerses(buildProviderVerseResponse(), {
      readMorphology: async () => buildBismiChapter(),
      overrides: {
        lane,
        mufradat,
      },
    })
    await started.promise
    // Let the independent index finish its checksum before advancing the stalled read's deadline.
    await mufradat.loadIndex()
    await vi.advanceTimersByTimeAsync(200)
    const response = await Promise.race([pending, Promise.resolve(null)])
    expect(response).not.toBeNull()
    expect(
      VersesResponseSchema.parse(await response?.json()).verses[0]?.words?.[0]
        ?.availability,
    ).toEqual({
      corpus: 'lexical',
      lane: 'temporarily_unavailable',
      mufradat: 'indexed',
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns verses with available grammar and Lane temporarily unavailable at the total request deadline', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const totalBudgetMs = 120
    const grammarElapsedMs = 80
    const grammarStarted = Promise.withResolvers<void>()
    const grammarChapter =
      Promise.withResolvers<ReturnType<typeof buildBismiChapter>>()
    const laneStarted = Promise.withResolvers<void>()
    const lane = createBundledLaneReader(() => {
      laneStarted.resolve()
      return new Promise<Uint8Array>(() => {})
    })

    const pending = mockProviderAndRequestVerses(buildProviderVerseResponse(), {
      readMorphology: () => {
        grammarStarted.resolve()
        return grammarChapter.promise
      },
      overrides: { lane, timeoutMs: totalBudgetMs },
    })

    await grammarStarted.promise
    await vi.advanceTimersByTimeAsync(grammarElapsedMs)
    grammarChapter.resolve(buildBismiChapter())
    await laneStarted.promise
    await vi.advanceTimersByTimeAsync(totalBudgetMs - grammarElapsedMs - 1)

    expect(await Promise.race([pending, Promise.resolve(null)])).toBeNull()

    await vi.advanceTimersByTimeAsync(1)
    const response = await Promise.race([pending, Promise.resolve(null)])

    expect(response?.status).toBe(200)
    expect(
      VersesResponseSchema.parse(await response?.json()).verses[0]?.words?.[0],
    ).toMatchObject({
      meaning: 'In (the) name',
      grammar: { status: 'available' },
      availability: { corpus: 'lexical', lane: 'temporarily_unavailable' },
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns 502 for a cancelled verses request while another reader can finish loading the shared indexes', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const controller = new AbortController()
    const laneStarted = Promise.withResolvers<void>()
    const mufradatStarted = Promise.withResolvers<void>()
    const catalogue = Promise.withResolvers<Uint8Array>()
    const laneAssets = buildIndexAssetReader('catalogue.json', {
      roots: { سمو: ['n1'] },
      lemmas: {},
      entryFiles: {},
    })

    const index = Promise.withResolvers<Uint8Array>()
    const mufradatAssets = buildIndexAssetReader('index.json', {
      roots: { سمو: ['jk-l1'] },
      lemmas: {},
    })

    const lane = createBundledLaneReader((path) => {
      if (!path.pathname.endsWith('/catalogue.json')) return laneAssets(path)

      laneStarted.resolve()
      return catalogue.promise
    })

    const mufradat = createBundledMufradatReader((path) => {
      if (!path.pathname.endsWith('/index.json')) return mufradatAssets(path)

      mufradatStarted.resolve()
      return index.promise
    })

    mockProviderRequests(buildProviderVerseResponse())
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment: 'prelive',
      origins: [origin],
      readMorphology: async () => buildBismiChapter(),
      lane,
      mufradat,
    })

    const page = (signal?: AbortSignal) =>
      handler(
        new Request(
          'https://example.com/functions/v1/quran-reader/v2/verses?chapter=1',
          {
            headers: { Origin: origin },
            signal,
          },
        ),
      )

    const cancelled = page(controller.signal)
    await Promise.all([laneStarted.promise, mufradatStarted.promise])
    const remaining = page()
    controller.abort()
    await vi.advanceTimersByTimeAsync(0)

    expect(
      (await Promise.race([cancelled, Promise.resolve(null)]))?.status,
    ).toBe(502)

    catalogue.resolve(await laneAssets(new URL('file:///catalogue.json')))
    index.resolve(await mufradatAssets(new URL('file:///index.json')))
    const response = await remaining

    expect(
      VersesResponseSchema.parse(await response.json()).verses[0]?.words?.[0]
        ?.availability,
    ).toMatchObject({ lane: 'indexed', mufradat: 'indexed' })
  } finally {
    vi.useRealTimers()
  }
})

it('restores Lane coverage on the next verse request after a stalled catalogue read', async () => {
  const laneAssets = buildIndexAssetReader('catalogue.json', {
    roots: { سمو: ['n1'] },
    lemmas: {},
    entryFiles: {},
  })
  const readCatalogue = vi
    .fn((path: URL) => laneAssets(path))
    .mockReturnValueOnce(new Promise(() => {}))
  const lane = createBundledLaneReader((path) =>
    path.pathname.endsWith('/catalogue.json')
      ? readCatalogue(path)
      : laneAssets(path),
  )
  mockProviderRequests(buildProviderVerseResponse())
  const handler = createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    readMorphology: async () => buildBismiChapter(),
    lane,
  })
  const requestPage = () =>
    handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v2/verses?chapter=1',
        { headers: { Origin: origin } },
      ),
    )

  const first = await requestPage()
  expect(
    VersesResponseSchema.parse(await first.json()).verses[0]?.words?.[0]
      ?.availability?.lane,
  ).toBe('temporarily_unavailable')

  const retry = await requestPage()
  expect(
    VersesResponseSchema.parse(await retry.json()).verses[0]?.words?.[0]
      ?.availability?.lane,
  ).toBe('indexed')
})

it('returns 503 for the cancelled lookup and an empty page for the other lookup', async () => {
  const laneAssets = buildIndexAssetReader('catalogue.json', {
    roots: {},
    lemmas: {},
    entryFiles: {},
  })
  const started = Promise.withResolvers<void>()
  const catalogue = Promise.withResolvers<Uint8Array>()
  const lane = createBundledLaneReader((path) => {
    if (!path.pathname.endsWith('/catalogue.json')) return laneAssets(path)
    started.resolve()
    return catalogue.promise
  })
  const handler = createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    lane,
  })
  const controller = new AbortController()
  const requestDictionary = (signal?: AbortSignal) =>
    handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v2/dictionary/entries?root=سمو',
        { headers: { Origin: origin }, signal },
      ),
    )

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const cancelled = requestDictionary(controller.signal)
    await started.promise
    const remaining = requestDictionary()
    controller.abort()
    await vi.advanceTimersByTimeAsync(0)
    expect(
      (await Promise.race([cancelled, Promise.resolve(null)]))?.status,
    ).toBe(503)

    catalogue.resolve(await laneAssets(new URL('file:///catalogue.json')))
    const response = await remaining
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      entries: [],
      nextCursor: null,
    })
  } finally {
    vi.useRealTimers()
  }
})

it('shares dictionary index loads between concurrent verse requests and reuses them for later requests', async () => {
  const laneAssets = buildIndexAssetReader('catalogue.json', {
    roots: { سمو: ['n1'] },
    lemmas: {},
    entryFiles: {},
  })
  const mufradatAssets = buildIndexAssetReader('index.json', {
    roots: { سمو: ['jk-l1'] },
    lemmas: {},
  })
  const releaseAssets = Promise.withResolvers<void>()
  const lane = createBundledLaneReader(async (path) => {
    await releaseAssets.promise
    return laneAssets(path)
  })
  const mufradat = createBundledMufradatReader(async (path) => {
    await releaseAssets.promise
    return mufradatAssets(path)
  })
  function trackIndexRequests(loadIndex: typeof lane.loadIndex) {
    const bothRequested = Promise.withResolvers<void>()
    const load = vi.fn(loadIndex)
    return {
      bothRequested: bothRequested.promise,
      loadIndex() {
        const lookup = load()
        if (load.mock.calls.length === 2) bothRequested.resolve()
        return lookup
      },
    }
  }
  const laneRequests = trackIndexRequests(lane.loadIndex)
  const mufradatRequests = trackIndexRequests(mufradat.loadIndex)
  const requestPage = () =>
    mockProviderAndRequestVerses(buildProviderVerseResponse(), {
      readMorphology: async () => buildBismiChapter(),
      overrides: {
        lane: laneRequests,
        mufradat: mufradatRequests,
      },
    })
  const concurrent = Promise.all([requestPage(), requestPage()])
  await Promise.all([
    laneRequests.bothRequested,
    mufradatRequests.bothRequested,
  ])
  releaseAssets.resolve()

  async function expectIndexedWords(response: Response) {
    expect(response.status).toBe(200)
    expect(
      VersesResponseSchema.parse(await response.json()).verses[0]?.words?.[0]
        ?.availability,
    ).toEqual({ corpus: 'lexical', lane: 'indexed', mufradat: 'indexed' })
  }
  await Promise.all((await concurrent).map(expectIndexedWords))
  expect(
    laneAssets.mock.calls.map(([path]) => path.pathname.split('/').at(-1)),
  ).toEqual(['manifest.json', 'catalogue.json'])
  expect(
    mufradatAssets.mock.calls.map(([path]) => path.pathname.split('/').at(-1)),
  ).toEqual(['manifest.json', 'index.json'])

  await expectIndexedWords(await requestPage())
  expect(laneAssets).toHaveBeenCalledTimes(2)
  expect(mufradatAssets).toHaveBeenCalledTimes(2)
})

it('returns corpus, Lane and Mufradat availability through the registered function', async () => {
  await withChapterAssets(async (directory) => {
    mockProviderRequests(buildProviderVerseResponse())
    const laneAssets = buildIndexAssetReader('catalogue.json', {
      roots: {},
      lemmas: { ٱسْم: ['n1'] },
      entryFiles: {},
    })
    const mufradatAssets = buildIndexAssetReader('index.json', {
      roots: {},
      lemmas: { ٱسْم: ['jk-l1'] },
    })
    const registered =
      Promise.withResolvers<(request: Request) => Promise<Response>>()
    const config = new Map([
      ['QF_CLIENT_ID', 'test-client'],
      ['QF_CLIENT_SECRET', 'test-secret'],
    ])
    vi.stubGlobal('Deno', {
      env: { get: (key: string) => config.get(key) },
      serve: (handler: (request: Request) => Promise<Response>) =>
        registered.resolve(handler),
      readFile: (path: URL) => {
        if (path.pathname.includes('/lane-data/')) return laneAssets(path)
        if (path.pathname.includes('/mufradat-data/'))
          return mufradatAssets(path)
        return readFile(join(directory, path.pathname.split('/data/')[1]))
      },
    })
    try {
      vi.resetModules()
      await import('../index.ts')
      const response = await (await registered.promise)(
        new Request(
          'https://example.com/functions/v1/quran-reader/v2/verses?chapter=1',
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      expect(
        VersesResponseSchema.parse(await response.json()).verses[0]?.words?.[0]
          ?.availability,
      ).toEqual({ corpus: 'lexical', lane: 'indexed', mufradat: 'indexed' })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

it('publishes validated words with occurrence identity and excludes verse-end markers', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
  )
  expect(response.status).toBe(200)
  const body = await response.json()
  expect(body).toMatchObject({
    verses: [
      {
        number: 1,
        words: [
          {
            chapter: 1,
            verse: 1,
            position: 1,
            arabic: 'بِسْمِ',
            meaning: 'In (the) name',
            transliteration: "bis'mi",
          },
        ],
      },
    ],
  })
  expect(body.verses[0].words).toHaveLength(1)
})

it.each([
  { reason: 'word data is null', words: null },
  { reason: 'the word list is empty', words: [] },
  {
    reason: 'a word position is zero',
    words: [{ ...buildProviderWord(), position: 0 }],
  },
  {
    reason: 'word positions are duplicated',
    words: [buildProviderWord(), buildProviderWord()],
  },
  {
    reason: 'word positions do not start at one',
    words: [buildProviderWord({ position: 2 })],
  },
  {
    reason: 'the Arabic word is empty',
    words: [{ ...buildProviderWord(), text_uthmani: '' }],
  },
  {
    reason: 'the word has an unknown character type',
    words: [{ ...buildProviderWord(), char_type_name: 'unknown' }],
  },
])(
  'returns the verse without selectable words when $reason',
  async ({ words }) => {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(words),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      verses: [{ number: 1, arabic: 'بِسْمِ', translationHtml: 'In the name' }],
      translationName: 'M.A.S. Abdel Haleem',
      nextPage: null,
    })
  },
)

it('retains a word with a non-English gloss and returns null for meaning and transliteration', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([
      {
        ...buildProviderWord(),
        translation: { text: 'اسم', language_name: 'arabic' },
        transliteration: null,
      },
    ]),
  )
  expect(await response.json()).toMatchObject({
    verses: [{ words: [{ meaning: null, transliteration: null }] }],
  })
})

it('preserves the legacy provider response including its original word fields', async () => {
  const payload = buildProviderVerseResponse()
  expect(
    await (
      await mockProviderAndRequestVerses(payload, { legacy: true })
    ).json(),
  ).toEqual(payload)
})

it('keeps repeated words as distinct occurrences ordered by provider position', async () => {
  const body = await (
    await mockProviderAndRequestVerses(
      buildProviderVerseResponse([
        buildProviderWord({ position: 2 }),
        buildProviderWord({ position: 1 }),
      ]),
    )
  ).json()
  expect(
    body.verses[0].words.map((item: { position: number }) => item.position),
  ).toEqual([1, 2])
})

it('attaches source grammar to a validated occurrence while retaining its meaning', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    { readMorphology: async () => buildBismiChapter() },
  )
  expect(response.status).toBe(200)
  const body = VersesResponseSchema.parse(await response.json())
  expect(body.verses[0]?.words?.[0]).toEqual({
    chapter: 1,
    verse: 1,
    position: 1,
    arabic: 'بِسْمِ',
    transliteration: "bis'mi",
    meaning: 'In (the) name',
    availability: { corpus: 'lexical', lane: 'unknown', mufradat: 'unknown' },
    grammar: {
      status: 'available',
      segments: [
        {
          kind: 'prefix',
          arabic: 'بِ',
          partOfSpeech: 'Preposition',
          root: null,
          lemma: null,
          features: ['Preposition prefix'],
        },
        {
          kind: 'stem',
          arabic: 'سْمِ',
          partOfSpeech: 'Noun',
          root: 'سمو',
          lemma: 'ٱسْم',
          features: ['Masculine', 'Genitive'],
        },
      ],
    },
  })
})

it('marks a missing occurrence unavailable without borrowing a repeated word’s analysis', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([
      buildProviderWord({ position: 1 }),
      buildProviderWord({ position: 2 }),
    ]),
    { readMorphology: async () => buildBismiChapter() },
  )
  const body = VersesResponseSchema.parse(await response.json())
  expect(body.verses[0]?.words).toMatchObject([
    { grammar: { status: 'available' }, availability: { corpus: 'lexical' } },
    {
      grammar: { status: 'unavailable' },
      availability: { corpus: 'missing', lane: 'unknown', mufradat: 'unknown' },
    },
  ])
})

it('reports corpus grammar and missing dictionary coverage for a grammar-only occurrence', async () => {
  const chapter = importCorpus('(1:1:1:1)\tbi\tP\tPREFIX|bi+').chapters['1']
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([{ ...buildProviderWord(), text_uthmani: 'بِ' }]),
    { readMorphology: async () => chapter },
  )
  expect(
    VersesResponseSchema.parse(await response.json()).verses[0]?.words,
  ).toMatchObject([
    {
      grammar: { status: 'available' },
      availability: {
        corpus: 'grammar_only',
        lane: 'missing',
        mufradat: 'missing',
      },
    },
  ])
})

it('preserves verses and meanings when grammar data cannot be read', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    {
      readMorphology: async () => {
        throw new Error('Missing packaged chapter')
      },
    },
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    verses: [
      {
        arabic: 'بِسْمِ',
        translationHtml: 'In the name',
        words: [
          {
            meaning: 'In (the) name',
            grammar: { status: 'temporarily_unavailable' },
            availability: {
              corpus: 'temporarily_unavailable',
              lane: 'unknown',
              mufradat: 'unknown',
            },
          },
        ],
      },
    ],
  })
})

it('returns 502 without waiting for a morphology read that starts as the reader cancels', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const controller = new AbortController()
    const started = Promise.withResolvers<void>()
    mockProviderRequests(buildProviderVerseResponse())
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment: 'prelive',
      origins: [origin],
      readMorphology: () => {
        controller.abort()
        started.resolve()
        return new Promise<unknown>(() => {})
      },
    })

    const pending = handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v2/verses?chapter=1',
        {
          headers: { Origin: origin },
          signal: controller.signal,
        },
      ),
    )
    await started.promise
    await vi.advanceTimersByTimeAsync(0)

    expect((await Promise.race([pending, Promise.resolve(null)]))?.status).toBe(
      502,
    )
  } finally {
    vi.useRealTimers()
  }
})

it('returns the required verses with grammar temporarily unavailable when the total deadline expires', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const totalBudgetMs = 120
    const providerElapsedMs = 80
    const providerStarted = Promise.withResolvers<void>()
    const releaseProvider = Promise.withResolvers<void>()
    const grammarStarted = Promise.withResolvers<void>()

    mockProviderRequests(buildProviderVerseResponse())
    server.use(
      http.get(
        'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
        async () => {
          providerStarted.resolve()
          await releaseProvider.promise
          return HttpResponse.json(buildProviderVerseResponse())
        },
      ),
    )
    const handler = createQuranHandler({
      clientId: 'test-client',
      clientSecret: 'test-secret',
      environment: 'prelive',
      origins: [origin],
      timeoutMs: totalBudgetMs,
      readMorphology: () => {
        grammarStarted.resolve()
        return new Promise<unknown>(() => {})
      },
    })

    const pending = handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v2/verses?chapter=1',
        {
          headers: { Origin: origin },
        },
      ),
    )
    await providerStarted.promise
    await vi.advanceTimersByTimeAsync(providerElapsedMs)
    releaseProvider.resolve()
    await grammarStarted.promise
    await vi.advanceTimersByTimeAsync(totalBudgetMs - providerElapsedMs)
    const response = await Promise.race([pending, Promise.resolve(null)])

    expect(response?.status).toBe(200)
    expect(
      VersesResponseSchema.parse(await response?.json()).verses[0]?.words?.[0],
    ).toMatchObject({
      meaning: 'In (the) name',
      grammar: { status: 'temporarily_unavailable' },
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns meanings at the 200 ms grammar deadline when data never arrives', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const started = Promise.withResolvers<void>()
    const pending = mockProviderAndRequestVerses(buildProviderVerseResponse(), {
      readMorphology: async () => {
        started.resolve()
        return new Promise<unknown>(() => {})
      },
    })
    await started.promise
    await vi.advanceTimersByTimeAsync(199)
    expect(
      await Promise.race([
        pending.then(() => 'returned'),
        Promise.resolve('waiting'),
      ]),
    ).toBe('waiting')
    await vi.advanceTimersByTimeAsync(1)
    const winner = await Promise.race([pending, Promise.resolve(null)])
    expect(winner).not.toBeNull()
    expect(await winner?.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('marks grammar temporarily unavailable when the clock reaches the deadline before the timer fires', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: async () => {
          vi.setSystemTime(Date.now() + 200)
          return buildBismiChapter()
        },
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns word meanings with grammar temporarily unavailable when validation exceeds its budget', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const chapter = buildBismiChapter()
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: async () => ({
          ...chapter,
          get words() {
            vi.setSystemTime(Date.now() + 201)
            return chapter.words
          },
        }),
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('does not read grammar when a verse page has no selectable words', async () => {
  const readMorphology = vi.fn(async () => buildBismiChapter())
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(null),
    { readMorphology: readMorphology },
  )
  expect(await response.json()).toEqual({
    verses: [{ number: 1, arabic: 'بِسْمِ', translationHtml: 'In the name' }],
    translationName: 'M.A.S. Abdel Haleem',
    nextPage: null,
  })
  expect(readMorphology).not.toHaveBeenCalled()
})

it('retains available analysis completed just before the grammar deadline', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: async () => {
          vi.setSystemTime(Date.now() + 199)
          return buildBismiChapter()
        },
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [{ words: [{ grammar: { status: 'available' } }] }],
    })
  } finally {
    vi.useRealTimers()
  }
})

it('returns available grammar with null roots for the particle and its prefix', async () => {
  const chapter = importCorpus(
    '(1:7:8:1)\twa\tCONJ\tPREFIX|w:CONJ+\n(1:7:8:2)\tlaA\tNEG\tSTEM|POS:NEG|LEM:laA',
  ).chapters['1']
  const words = [
    ...Array.from({ length: 7 }, (_, index) =>
      buildProviderWord({ position: index + 1 }),
    ),
    { ...buildProviderWord({ position: 8 }), text_uthmani: 'وَلَا' },
  ]
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(words, { verse: 7 }),
    { readMorphology: async () => chapter },
  )
  const body = await response.json()
  expect(body.verses[0].words[7].grammar).toMatchObject({
    status: 'available',
    segments: [
      { kind: 'prefix', root: null },
      { kind: 'stem', root: null, lemma: 'لَا' },
    ],
  })
})

it('withholds grammar when the authoritative word spelling differs from the corpus', async () => {
  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse([
      { ...buildProviderWord(), text_uthmani: 'بسم' },
    ]),
    { readMorphology: async () => buildBismiChapter() },
  )
  expect(await response.json()).toMatchObject({
    verses: [
      { words: [{ arabic: 'بسم', grammar: { status: 'unavailable' } }] },
    ],
  })
})

it('returns available grammar from the compressed chapter asset', async () => {
  await withChapterAssets(async (directory) => {
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            { meaning: 'In (the) name', grammar: { status: 'available' } },
          ],
        },
      ],
    })
  })
})

it('returns word meanings with grammar temporarily unavailable for an altered compressed asset', async () => {
  await withChapterAssets(async (directory, assets) => {
    const compressed = gzipSync(
      Buffer.from(assets.raw.toString().replace('سمو', 'جعل')),
    )
    await writeFile(join(directory, 'morphology/1.json.gz'), compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          compressedBytes: compressed.length,
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('reports grammar temporarily unavailable when the decoded chapter checksum differs', async () => {
  await withChapterAssets(async (directory, assets) => {
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          sha256: '0'.repeat(64),
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('keeps meanings when decoded chapter content exceeds its declared size', async () => {
  await withChapterAssets(async (directory, assets) => {
    const raw = Buffer.from(
      JSON.stringify({ ...buildBismiChapter(), padding: 'x'.repeat(1000) }),
    )
    const compressed = gzipSync(raw)
    await writeFile(join(directory, 'morphology/1.json.gz'), compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          compressedBytes: compressed.length,
          compressedSha256: createHash('sha256')
            .update(compressed)
            .digest('hex'),
          sha256: createHash('sha256').update(raw).digest('hex'),
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('reports grammar temporarily unavailable when the declared decoded size is too large', async () => {
  await withChapterAssets(async (directory, assets) => {
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          decodedBytes: chapter.decodedBytes + 1,
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('reports grammar temporarily unavailable when the declared compressed size differs', async () => {
  await withChapterAssets(async (directory, assets) => {
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: assets.manifest.chapters.map((chapter) => ({
          ...chapter,
          compressedBytes: chapter.compressedBytes + 1,
        })),
      }),
    )
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      {
        readMorphology: createBundledMorphologyReader(
          readFile,
          pathToFileURL(`${directory}/`),
        ),
      },
    )
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  })
})

it('rejects manifest metadata for a decoded chapter larger than 3 MB', async () => {
  await withChapterAssets(async (directory, assets) => {
    const raw = Buffer.concat([
      assets.raw,
      Buffer.alloc(3_000_001 - assets.raw.length, 32),
    ])
    const compressed = gzipSync(raw)
    await writeFile(join(directory, 'morphology/1.json.gz'), compressed)
    await writeFile(
      join(directory, 'manifest.json'),
      JSON.stringify({
        ...assets.manifest,
        chapters: [
          {
            chapter: 1,
            decodedBytes: raw.length,
            compressedBytes: compressed.length,
            sha256: createHash('sha256').update(raw).digest('hex'),
            compressedSha256: createHash('sha256')
              .update(compressed)
              .digest('hex'),
          },
        ],
      }),
    )
    const load = createBundledMorphologyReader(
      readFile,
      pathToFileURL(`${directory}/`),
    )
    await expect(load(1, new AbortController().signal)).rejects.toMatchObject({
      name: 'ZodError',
      issues: [
        expect.objectContaining({
          code: 'too_big',
          path: ['chapters', 0, 'decodedBytes'],
          maximum: 3_000_000,
        }),
      ],
    })
  })
})

it('rejects the grammar read after cancellation during the manifest read', async () => {
  await withChapterAssets(async (directory) => {
    const controller = new AbortController()
    const files = vi.fn(async (path: URL) => {
      const bytes = await readFile(path)
      controller.abort()
      return bytes
    })
    const load = createBundledMorphologyReader(
      files,
      pathToFileURL(`${directory}/`),
    )
    await expect(load(1, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(files).toHaveBeenCalledTimes(1)
  })
})

it('rejects an already cancelled grammar request before reading assets', async () => {
  await withChapterAssets(async (directory) => {
    const controller = new AbortController()
    controller.abort()
    const files = vi.fn(readFile)
    const load = createBundledMorphologyReader(
      files,
      pathToFileURL(`${directory}/`),
    )
    await expect(load(1, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(files).not.toHaveBeenCalled()
  })
})

it('returns available bundled grammar through the registered function', async () => {
  await withChapterAssets(async (directory) => {
    const registered =
      Promise.withResolvers<(request: Request) => Promise<Response>>()
    const environment: Readonly<Record<string, string>> = {
      QF_CLIENT_ID: 'test-client',
      QF_CLIENT_SECRET: 'test-secret',
      QF_ENV: 'prelive',
      QF_ALLOWED_ORIGINS: origin,
    }
    const packagedRoot = new URL('../data/', import.meta.url)
    const fixtureRoot = pathToFileURL(`${directory}/`)
    mockProviderRequests(buildProviderVerseResponse())
    vi.stubGlobal('Deno', {
      env: { get: (name: string) => environment[name] },
      serve: (handler: (request: Request) => Promise<Response>) =>
        registered.resolve(handler),
      readFile: (path: URL) => {
        if (!path.href.startsWith(packagedRoot.href))
          throw new Error('Unexpected bundled file path')
        return readFile(
          new URL(path.href.slice(packagedRoot.href.length), fixtureRoot),
        )
      },
    })
    try {
      // The entry point reads its environment once during module evaluation.
      vi.resetModules()
      await import('../index.ts')
      const handler = await registered.promise
      const response = await handler(
        new Request(
          'https://example.com/functions/v1/quran-reader/v2/verses?chapter=1',
          { headers: { Origin: origin } },
        ),
      )
      expect(await response.json()).toMatchObject({
        verses: [
          {
            words: [
              { meaning: 'In (the) name', grammar: { status: 'available' } },
            ],
          },
        ],
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

it.each(['identity', 'segments', 'spelling'])(
  'returns word meanings with grammar temporarily unavailable for invalid corpus %s',
  async (corruption) => {
    const chapter = buildBismiChapter()
    const analysis = chapter.words['1:1:1']
    if (!analysis) throw new Error('Expected the imported occurrence')
    const altered = {
      ...chapter,
      words: {
        '1:1:1': {
          ...analysis,
          arabic: corruption === 'spelling' ? 'wrong text' : analysis.arabic,
          segments:
            corruption === 'segments'
              ? [...analysis.segments, ...analysis.segments]
              : analysis.segments.map((segment) => ({
                  ...segment,
                  id: corruption === 'identity' ? '1:1:2:1' : segment.id,
                })),
        },
      },
    }
    const response = await mockProviderAndRequestVerses(
      buildProviderVerseResponse(),
      { readMorphology: async () => altered },
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      verses: [
        {
          words: [
            {
              meaning: 'In (the) name',
              grammar: { status: 'temporarily_unavailable' },
            },
          ],
        },
      ],
    })
  },
)
