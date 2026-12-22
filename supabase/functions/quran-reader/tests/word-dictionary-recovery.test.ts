import { expect, it, vi } from 'vitest'
import { createQuranHandler } from '../handler'
import { VersePageSchema } from '../../../../packages/api-contracts/src/quran.ts'
import { createBundledLaneReader } from '../bundled-lane.ts'
import { createBundledMufradatReader } from '../bundled-mufradat.ts'
import { buildIndexAssetReader } from './test-utils/dictionary-index-fixtures'
import {
  buildProviderVerseResponse,
  mockProviderAndRequestVerses,
  mockProviderRequests,
  origin,
} from './test-utils/verse-word-requests'
import { buildBismiChapter } from './test-utils/morphology-fixtures'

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
    VersePageSchema.parse(await response.json()).items[0]?.words?.[0],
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
    VersePageSchema.parse(await retry.json()).items[0]?.words?.[0]?.availability
      ?.lane,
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
      VersePageSchema.parse(await response?.json()).items[0]?.words?.[0]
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
      VersePageSchema.parse(await response?.json()).items[0]?.words?.[0],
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
          'https://example.com/functions/v1/quran-reader/v3/chapters/1/verses?include=words,grammar,lane,mufradat',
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
      VersePageSchema.parse(await response.json()).items[0]?.words?.[0]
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
        'https://example.com/functions/v1/quran-reader/v3/chapters/1/verses?include=words,grammar,lane,mufradat',
        { headers: { Origin: origin } },
      ),
    )

  const first = await requestPage()
  expect(
    VersePageSchema.parse(await first.json()).items[0]?.words?.[0]?.availability
      ?.lane,
  ).toBe('temporarily_unavailable')

  const retry = await requestPage()
  expect(
    VersePageSchema.parse(await retry.json()).items[0]?.words?.[0]?.availability
      ?.lane,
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
        'https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?root=سمو',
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
      items: [],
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
      VersePageSchema.parse(await response.json()).items[0]?.words?.[0]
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
