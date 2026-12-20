import { expect, it, vi } from 'vitest'
import {
  LaneResponseSchema,
  LanePageResponseSchema,
} from '../../../../packages/api-contracts/src/quran.ts'
import { createBundledLaneReader } from '../bundled-lane.ts'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  itWithExpandedLane,
  itWithLane,
  withLaneData,
} from './test-utils/lane-bundle'
import {
  buildLaneRequest,
  createHandler,
  origin,
} from './test-utils/lane-requests'

itWithExpandedLane.for([
  { root: 'سمو', lemma: 'ٱسْم', id: 'n20831' },
  { root: 'اله', lemma: 'ٱللَّه', id: 'n1123' },
])(
  'returns the reviewed Lane entry for $lemma as a lemma match',
  async ({ root, lemma, id }, { laneReader }) => {
    const handler = createHandler({ lane: laneReader })
    const response = await handler(
      new Request(
        `https://example.com/functions/v1/quran-reader/v2/dictionary/entries?${new URLSearchParams({ root, lemma })}`,
        { headers: { Origin: origin } },
      ),
    )
    expect(response.status).toBe(200)
    const result = LanePageResponseSchema.parse(await response.json())
    expect(result.entries.map(({ id, match }) => ({ id, match }))).toEqual([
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
              `https://example.com/functions/v1/quran-reader/v2/dictionary/entries?${new URLSearchParams(query)}`,
              { headers: { Origin: origin } },
            ),
          )
          expect(response.status).toBe(200)
          return LanePageResponseSchema.parse(await response.json())
        }),
      )
      expect(
        results.map(({ entries, entryIds, nextCursor }) => ({
          entries,
          entryIds,
          nextCursor,
        })),
      ).toEqual([
        { entries: [], entryIds: [], nextCursor: null },
        { entries: [], entryIds: [], nextCursor: null },
      ])
    },
    { expanded: true, lemmas: { ٱسْم: [] } },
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
          'https://example.com/functions/v1/quran-reader/v2/dictionary/entries?root=نفق',
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      expect(
        LanePageResponseSchema.parse(await response.json()).entries,
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            entry: expect.objectContaining({ root: 'نفق' }),
          }),
        ]),
      )
    } finally {
      vi.unstubAllGlobals()
    }
  },
  30_000,
)

itWithExpandedLane(
  'serves every entry in a large expanded root through bounded pages while retaining the legacy response',
  async ({ laneReader }) => {
    const handler = createHandler({ lane: laneReader })
    const firstResponse = await handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v2/dictionary/entries?root=كتب&lemma=كِتَٰب',
        { headers: { Origin: origin } },
      ),
    )
    expect(firstResponse.status).toBe(200)
    const first = LanePageResponseSchema.parse(await firstResponse.json())
    expect(first.entries).toHaveLength(12)
    expect(first.entryIds.length).toBeGreaterThan(12)
    expect(first.nextCursor).not.toBeNull()
    expect(first.entries.map((item) => item.match)).toEqual(
      Array.from({ length: 12 }, () => ({ kind: 'root', key: 'كتب' })),
    )
    async function remaining(cursor: string | null): Promise<string[]> {
      if (!cursor) return []
      const response = await handler(
        new Request(
          `https://example.com/functions/v1/quran-reader/v2/dictionary/entries?${new URLSearchParams({ root: 'كتب', lemma: 'كِتَٰب', cursor })}`,
          { headers: { Origin: origin } },
        ),
      )
      expect(response.status).toBe(200)
      const page = LanePageResponseSchema.parse(await response.json())
      expect(page.revision).toBe(first.revision)
      expect(
        page.entries.every(
          (item) => item.match?.kind === 'root' && item.match.key === 'كتب',
        ),
      ).toBe(true)
      return [
        ...page.entries.map((item) => item.id),
        ...(await remaining(page.nextCursor)),
      ]
    }
    expect([
      ...first.entries.map((item) => item.id),
      ...(await remaining(first.nextCursor)),
    ]).toEqual(first.entryIds)
    expect(first.entries.every((item) => item.entry?.root === 'كتب')).toBe(true)
    const legacy = await handler(buildLaneRequest('root=رحم'))
    expect(
      LaneResponseSchema.parse(await legacy.json()).entries.map(
        (item) => item.id,
      ),
    ).toEqual(['n15076', 'n15091', 'n15096'])
  },
  30_000,
)

itWithExpandedLane(
  'returns 400 for malformed cursors and cursors from another lookup or dataset revision',
  async ({ laneReader }) => {
    const handler = createHandler({ lane: laneReader })
    const response = await handler(
      new Request(
        'https://example.com/functions/v1/quran-reader/v2/dictionary/entries?root=كتب',
        { headers: { Origin: origin } },
      ),
    )
    const first = LanePageResponseSchema.parse(await response.json())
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
            `https://example.com/functions/v1/quran-reader/v2/dictionary/entries?${new URLSearchParams(query)}`,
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
  'returns Lane matches from concurrent legacy and paginated lookups with one manifest read',
  async ({ expandedLaneDirectory }) => {
    const readAsset = vi.fn((path: URL) => readFile(path))
    const reader = createBundledLaneReader(
      readAsset,
      pathToFileURL(`${expandedLaneDirectory}/`),
    )
    const query = { lemma: 'ٱسْم' }

    const [legacy, page] = await Promise.all([
      reader.legacy(query, new AbortController().signal),
      reader.page(query, new AbortController().signal),
    ])

    expect(legacy.entries.map(({ entry }) => entry?.id)).toEqual(['n20831'])
    expect(page.entries.map(({ entry }) => entry?.id)).toEqual(['n20831'])
    expect(
      readAsset.mock.calls.filter(([path]) =>
        path.pathname.endsWith('/manifest.json'),
      ),
    ).toHaveLength(1)
  },
  30_000,
)

itWithLane(
  'rejects the cancelled Lane lookup and returns a match to the other lookup',
  async ({ laneDirectory: directory }) => {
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

    const cancelled = reader.legacy(query, controller.signal)
    const active = reader.legacy(query, new AbortController().signal)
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

itWithLane(
  'returns a Lane match on the next lookup after a failed manifest read',
  async ({ laneDirectory: directory }) => {
    const readAsset = vi
      .fn((path: URL) => readFile(path))
      .mockRejectedValueOnce(new Error('Manifest unavailable'))

    const reader = createBundledLaneReader(
      readAsset,
      pathToFileURL(`${directory}/`),
    )
    const query = { lemma: 'ٱسْم' }

    await expect(
      reader.legacy(query, new AbortController().signal),
    ).rejects.toThrow('Manifest unavailable')
    const recovered = await reader.legacy(query, new AbortController().signal)

    expect(recovered.entries.map(({ entry }) => entry?.id)).toEqual(['n20831'])
  },
)

it('reuses validated bundled data within a function instance and returns no match for unreviewed roots', async () => {
  await withLaneData(async (reader, directory) => {
    const query = { lemma: 'ٱسْم' }
    const original = await reader.legacy(query, new AbortController().signal)
    expect(
      await reader.legacy({ root: 'بسم' }, new AbortController().signal),
    ).toEqual({ entries: [] })
    await writeFile(join(directory, 'index.json'), 'changed index')
    await writeFile(join(directory, 'lane/n20831.json'), 'changed entry')
    expect(await reader.legacy(query, new AbortController().signal)).toEqual(
      original,
    )
    const fresh = createBundledLaneReader(
      readFile,
      pathToFileURL(`${directory}/`),
    )
    await expect(
      fresh.legacy(query, new AbortController().signal),
    ).rejects.toThrow('Lane asset checksum mismatch')
  })
})

it('returns a null article for the altered Lane match and headwords for the other matches', async () => {
  await withLaneData(async (reader, directory) => {
    const path = join(directory, 'lane/n15091.json')
    const source: unknown = JSON.parse(await readFile(path, 'utf8'))
    const parsed = LaneResponseSchema.parse({
      entries: [{ id: 'n15091', entry: source }],
    }).entries[0]?.entry
    await writeFile(
      path,
      JSON.stringify({ ...parsed, headword: 'Changed source text' }),
    )
    const result = await reader.legacy(
      { root: 'رحم' },
      new AbortController().signal,
    )
    expect(
      result.entries.map((item) => [item.id, item.entry?.headword ?? null]),
    ).toEqual([
      ['n15076', 'رَحِمَهُ'],
      ['n15091', null],
      ['n15096', 'رَحِيمُ'],
    ])
  })
})

itWithLane(
  'returns the reviewed Lane name entry in source reading order',
  async ({ laneReader: reader }) => {
    const result = LaneResponseSchema.parse(
      await reader.legacy(
        { root: 'سمو', lemma: 'ٱسْم' },
        new AbortController().signal,
      ),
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
