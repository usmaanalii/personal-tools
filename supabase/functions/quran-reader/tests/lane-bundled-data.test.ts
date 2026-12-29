import { expect, it, vi } from 'vitest'
import { LaneCollectionSchema } from '../../../../packages/api-contracts/src/quran-lane.ts'
import {
  createBundledLaneReader,
  LaneCatalogueSchema,
} from '../bundled-lane.ts'
import { access, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { itWithExpandedLane, withLaneData } from './test-utils/lane-bundle'
import { createHandler, origin } from './test-utils/lane-requests'
import { selectEntries } from '../dictionary-index.ts'

it('keeps root order when an unindexed lemma has an inherited property name', () => {
  const roots = { كتب: ['n2', 'n3'] }
  const query = { root: 'كتب', lemma: 'constructor' }

  const result = selectEntries(query, { roots, lemmas: {}, preferred: {} })

  expect(result.ids).toEqual(roots.كتب)
})

itWithExpandedLane.beforeAll(
  ({ expandedLaneDirectory }) =>
    access(join(expandedLaneDirectory, 'manifest.json')),
  60_000,
)

itWithExpandedLane(
  'includes the reading on the first page for رَسُول and retains every related entry once',
  async ({ laneReader }) => {
    const signal = new AbortController().signal
    const query = { root: 'رسل', lemma: 'رَسُول' }
    const original = await laneReader.page({ root: query.root }, signal)

    const page = await laneReader.page(query, signal)

    expect(page.entries.map((item) => item.id)).toContain('n15498')
    expect([...page.entryIds].sort()).toEqual([...original.entryIds].sort())
    expect(page.match).toEqual({ kind: 'root', key: query.root })
  },
  30_000,
)

itWithExpandedLane(
  'shows the article-prefixed heading الرَّحْمٰنُ on the first page of رحم',
  async ({ laneReader }) => {
    const query = { root: 'رحم', lemma: 'رَّحْمَٰن' }

    const page = await laneReader.page(query, new AbortController().signal)

    expect(page.entries.map((item) => item.id)).toContain('n15091')
    expect(page.match).toEqual({ kind: 'root', key: query.root })
  },
  30_000,
)

itWithExpandedLane.for([
  { root: 'سمو', lemma: 'ٱسْم', id: 'n20831' },
  { root: 'اله', lemma: 'ٱللَّه', id: 'n1123' },
])(
  'returns the reviewed Lane entry for $lemma as a lemma match',
  async ({ root, lemma, id }, { laneReader }) => {
    const handler = createHandler({ lane: laneReader })
    const response = await handler(
      new Request(
        `https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?${new URLSearchParams({ root, lemma })}`,
        { headers: { Origin: origin } },
      ),
    )
    expect(response.status).toBe(200)
    const result = LaneCollectionSchema.parse(await response.json())
    expect(result.items.map(({ id, match }) => ({ id, match }))).toEqual([
      { id, match: { kind: 'lemma', key: lemma } },
    ])
  },
  30_000,
)

it('returns empty entry pages for unreviewed roots and explicitly empty lemma mappings', async () => {
  await withLaneData(
    async (reader) => {
      const handler = createHandler({ lane: reader })
      const results = await Promise.all(
        [{ root: 'وقي' }, { root: 'سمو', lemma: 'ٱسْم' }].map(async (query) => {
          const response = await handler(
            new Request(
              `https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?${new URLSearchParams(query)}`,
              { headers: { Origin: origin } },
            ),
          )
          expect(response.status).toBe(200)
          return LaneCollectionSchema.parse(await response.json())
        }),
      )
      expect(
        results.map(({ items, entryIds, nextCursor }) => ({
          items,
          entryIds,
          nextCursor,
        })),
      ).toEqual([
        { items: [], entryIds: [], nextCursor: null },
        { items: [], entryIds: [], nextCursor: null },
      ])
    },
    { lemmas: { ٱسْم: [] } },
  )
}, 30_000)

itWithExpandedLane(
  'returns the expanded Lane entry for نفق through the registered function',
  async ({ expandedLaneDirectory }) => {
    const registered =
      Promise.withResolvers<(request: Request) => Promise<Response>>()
    const packaged = new URL('../lane-data/', import.meta.url)
    vi.stubGlobal('Deno', {
      env: { get: () => undefined },
      serve: (handler: (request: Request) => Promise<Response>) =>
        registered.resolve(handler),
      readFile: (path: URL) => {
        if (!path.href.startsWith(packaged.href))
          throw new Error('Unexpected asset path')
        return readFile(
          new URL(
            path.href.slice(packaged.href.length),
            pathToFileURL(`${expandedLaneDirectory}/`),
          ),
        )
      },
    })
    try {
      vi.resetModules()
      await import('../index.ts')
      const response = await (await registered.promise)(
        new Request(
          'https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?root=نفق',
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      expect(LaneCollectionSchema.parse(await response.json()).items).toEqual(
        expect.arrayContaining([expect.objectContaining({ root: 'نفق' })]),
      )
    } finally {
      vi.unstubAllGlobals()
    }
  },
  30_000,
)

itWithExpandedLane(
  'serves every entry in a large expanded root through bounded pages',
  async ({ laneReader }) => {
    const handler = createHandler({ lane: laneReader })
    const firstResponse = await handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?root=كتب&lemma=كِتَٰب',
        { headers: { Origin: origin } },
      ),
    )
    expect(firstResponse.status).toBe(200)
    const first = LaneCollectionSchema.parse(await firstResponse.json())
    expect(first.items).toHaveLength(12)
    expect(first.entryIds.length).toBeGreaterThan(12)
    expect(first.nextCursor).not.toBeNull()
    expect(first.items.map((item) => item.match)).toEqual(
      Array.from({ length: 12 }, () => ({ kind: 'root', key: 'كتب' })),
    )
    async function remaining(cursor: string | null): Promise<string[]> {
      if (!cursor) return []
      const response = await handler(
        new Request(
          `https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?${new URLSearchParams({ root: 'كتب', lemma: 'كِتَٰب', cursor })}`,
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      const page = LaneCollectionSchema.parse(await response.json())
      expect(page.revision).toBe(first.revision)
      expect(
        page.items.every(
          (item) => item.match?.kind === 'root' && item.match.key === 'كتب',
        ),
      ).toBe(true)
      return [
        ...page.items.map((item) => item.id),
        ...(await remaining(page.nextCursor)),
      ]
    }
    expect([
      ...first.items.map((item) => item.id),
      ...(await remaining(first.nextCursor)),
    ]).toEqual(first.entryIds)
    expect(
      first.items.every((item) => 'root' in item && item.root === 'كتب'),
    ).toBe(true)
  },
  30_000,
)

itWithExpandedLane(
  'returns 400 for malformed cursors and cursors from another lookup or dataset revision',
  async ({ laneReader }) => {
    const handler = createHandler({ lane: laneReader })
    const response = await handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?root=كتب',
        { headers: { Origin: origin } },
      ),
    )
    const first = LaneCollectionSchema.parse(await response.json())
    const cursor = first.nextCursor
    if (!cursor) throw new Error('The real root must require continuation')
    const responses = await Promise.all(
      [
        { root: 'علم', cursor },
        { root: 'كتب', cursor: cursor.replace(/^[^.]+/, '0'.repeat(64)) },
        { root: 'كتب', cursor: 'invalid' },
        { root: 'كتب', cursor: '' },
        { root: 'كتب', cursor: `${cursor}.extra` },
      ].map((query) =>
        handler(
          new Request(
            `https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?${new URLSearchParams(query)}`,
            { headers: { Origin: origin } },
          ),
        ),
      ),
    )
    expect(responses.map((result) => result.status)).toEqual([
      400, 400, 400, 400, 400,
    ])
  },
  30_000,
)

itWithExpandedLane(
  'returns both concurrent Lane matches with one manifest read',
  async ({ expandedLaneDirectory }) => {
    const readAsset = vi.fn((path: URL) => readFile(path))
    const reader = createBundledLaneReader(
      readAsset,
      pathToFileURL(`${expandedLaneDirectory}/`),
    )
    const query = { lemma: 'ٱسْم' }

    const [first, page] = await Promise.all([
      reader.page(query, new AbortController().signal),
      reader.page(query, new AbortController().signal),
    ])

    expect(first.entries.map(({ entry }) => entry?.id)).toEqual(['n20831'])
    expect(page.entries.map(({ entry }) => entry?.id)).toEqual(['n20831'])
    expect(
      readAsset.mock.calls.filter(([path]) =>
        path.pathname.endsWith('/manifest.json'),
      ),
    ).toHaveLength(1)
  },
  30_000,
)

itWithExpandedLane(
  'rejects the cancelled Lane lookup and returns a match to the other lookup',
  async ({ expandedLaneDirectory: directory }) => {
    const manifestReady = Promise.withResolvers<void>()
    const manifestPath = join(directory, 'manifest.json')
    const readManifest = vi.fn(async () => {
      await manifestReady.promise

      return readFile(manifestPath)
    })

    const reader = createBundledLaneReader(
      (path) =>
        path.pathname.endsWith('/manifest.json')
          ? readManifest()
          : readFile(path),
      pathToFileURL(`${directory}/`),
    )
    const controller = new AbortController()
    const query = { lemma: 'ٱسْم' }

    const cancelled = reader.page(query, controller.signal)
    const active = reader.page(query, new AbortController().signal)
    controller.abort()

    try {
      await expect(cancelled).rejects.toBe(controller.signal.reason)
    } finally {
      manifestReady.resolve()
      await active
    }

    expect((await active).entries.map(({ entry }) => entry?.id)).toEqual([
      'n20831',
    ])
    expect(readManifest).toHaveBeenCalledOnce()
  },
)

itWithExpandedLane(
  'returns a Lane match on the next lookup after a failed manifest read',
  async ({ expandedLaneDirectory: directory }) => {
    const readAsset = vi
      .fn((path: URL) => readFile(path))
      .mockRejectedValueOnce(new Error('Manifest unavailable'))

    const reader = createBundledLaneReader(
      readAsset,
      pathToFileURL(`${directory}/`),
    )
    const query = { lemma: 'ٱسْم' }

    await expect(
      reader.page(query, new AbortController().signal),
    ).rejects.toThrow('Manifest unavailable')
    const recovered = await reader.page(query, new AbortController().signal)

    expect(recovered.entries.map(({ entry }) => entry?.id)).toEqual(['n20831'])
  },
)

it('reuses a validated catalogue after its file changes and rejects it in a new reader', async () => {
  await withLaneData(async (reader, directory) => {
    const query = { lemma: 'ٱسْم' }
    const original = await reader.page(query, new AbortController().signal)
    await writeFile(join(directory, 'catalogue.json'), 'changed catalogue')
    expect(await reader.page(query, new AbortController().signal)).toEqual(
      original,
    )
    const fresh = createBundledLaneReader(
      readFile,
      pathToFileURL(`${directory}/`),
    )
    await expect(
      fresh.page(query, new AbortController().signal),
    ).rejects.toThrow('Lane asset checksum mismatch')
  })
}, 30_000)

it('returns the reviewed Lane entry after an altered source pack is restored', async () => {
  await withLaneData(async (reader, directory) => {
    const { entryFiles } = LaneCatalogueSchema.parse(
      JSON.parse(await readFile(join(directory, 'catalogue.json'), 'utf8')),
    )
    const id = 'n20831'
    const path = join(directory, entryFiles[id])
    const original = await readFile(path)
    const query = { lemma: 'ٱسْم' }
    const { signal } = new AbortController()
    await writeFile(path, 'changed source pack')

    const failed = await reader.page(query, signal)
    await writeFile(path, original)
    const recovered = await reader.page(query, signal)

    expect(failed.entries).toEqual([{ id, entry: null }])
    expect(recovered.entries).toMatchObject([
      { id, entry: { headword: 'اِسْمٌ' } },
    ])
  })
}, 30_000)

itWithExpandedLane(
  'returns the reviewed Lane name entry in source reading order',
  async ({ laneReader: reader }) => {
    const result = await reader.page(
      { root: 'سمو', lemma: 'ٱسْم' },
      new AbortController().signal,
    )
    expect(result.entries.map((item) => item.id)).toEqual(['n20831'])
    const entry = result.entries[0]?.entry
    expect(entry).toMatchObject({
      headword: 'اِسْمٌ',
      root: 'سمو',
      file: 'us0.xml',
      sourceUrl:
        'https://github.com/alpheios-project/lan/blob/7dd04e1182c13a4b0883978867d2a3b04616542a/db/lexica/ara/lan/us0.xml',
      blocks: expect.arrayContaining([
        expect.objectContaining({
          kind: 'form',
          runs: expect.arrayContaining([
            { text: 'اِسْمٌ', lang: 'ar', emphasis: false },
          ]),
        }),
        {
          kind: 'text',
          label: '',
          runs: [{ text: 'name', lang: null, emphasis: true }],
        },
        { kind: 'sense', label: '2', runs: [] },
        {
          kind: 'text',
          label: '',
          runs: [
            {
              text: ', (S, M, Msb, K,) with the conjunctive ',
              lang: null,
              emphasis: false,
            },
          ],
        },
      ]),
    })
    const readingOrder = entry?.blocks
      .filter(
        (block) =>
          block.kind === 'sense' ||
          (block.kind === 'form' &&
            block.runs.some((run) => run.text === 'اِسْمٌ')) ||
          block.runs.some((run) => run.text === 'name'),
      )
      .map(({ kind, label }) => ({ kind, label }))
    expect(readingOrder).toEqual([
      { kind: 'form', label: '' },
      { kind: 'text', label: '' },
      { kind: 'sense', label: '2' },
    ])
  },
)
