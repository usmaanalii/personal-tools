import { expect, it, vi } from 'vitest'
import { createQuranHandler } from '../handler'
import { importCorpus } from '../../../../apps/prototype/scripts/quran-data/corpus.ts'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LaneCollectionSchema } from '../../../../packages/api-contracts/src/quran-lane.ts'
import { VersePageSchema } from '../../../../packages/api-contracts/src/quran.ts'
import { createBundledLaneReader } from '../bundled-lane.ts'
import { createBundledMufradatReader } from '../bundled-mufradat.ts'
import { buildIndexAssetReader } from './test-utils/dictionary-index-fixtures'
import {
  buildProviderVerseResponse,
  buildProviderWord,
  mockProviderAndRequestVerses,
  mockProviderRequests,
  origin,
} from './test-utils/verse-word-requests'
import {
  buildBismiChapter,
  withChapterAssets,
} from './test-utils/morphology-fixtures'

it('reports unknown Lane availability without fetching articles when only page reads are enabled', async () => {
  const page = vi.fn(async () => {
    throw new Error('Unexpected article read')
  })

  const response = await mockProviderAndRequestVerses(
    buildProviderVerseResponse(),
    {
      readMorphology: async () => buildBismiChapter(),
      overrides: { lane: { page } },
    },
  )
  const result = VersePageSchema.parse(await response.json())

  expect(result.items[0]?.words?.[0]?.availability).toMatchObject({
    corpus: 'lexical',
    lane: 'unknown',
  })
  expect(page).not.toHaveBeenCalled()
})

it('reports Lane and Mufradat matches with only their indexes configured', async () => {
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
        lane: { loadIndex: lane.loadIndex },
        mufradat: { loadIndex: mufradat.loadIndex },
      },
    },
  )

  expect(response.status).toBe(200)
  expect(
    VersePageSchema.parse(await response.json()).items[0]?.words?.[0]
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
    new Request(`https://example.com/functions/v1/quran-reader/v3/${path}`, {
      headers: { Origin: origin },
    })
  const verses = await handler(
    request('chapters/1/verses?include=words,grammar,lane'),
  )
  expect(
    VersePageSchema.parse(await verses.json()).items[0]?.words?.[0]
      ?.availability?.lane,
  ).toBe('indexed')

  const articles = await handler(
    request(
      `dictionaries/lane/entries?${new URLSearchParams({ lemma: 'ٱسْم' })}`,
    ),
  )
  expect(LaneCollectionSchema.parse(await articles.json()).entryIds).toEqual([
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
    VersePageSchema.parse(await response.json()).items[0]?.words?.[0]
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
    VersePageSchema.parse(await response.json()).items[0]?.words?.[0]
      ?.availability?.lane,
  ).toBe('indexed')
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
          'https://example.com/functions/v1/quran-reader/v3/chapters/1/verses?include=words,grammar,lane,mufradat',
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      expect(
        VersePageSchema.parse(await response.json()).items[0]?.words?.[0]
          ?.availability,
      ).toEqual({ corpus: 'lexical', lane: 'indexed', mufradat: 'indexed' })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
