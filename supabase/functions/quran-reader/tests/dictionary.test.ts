import { expect, it, vi } from 'vitest'
import { createQuranHandler } from '../handler.ts'
import {
  type LaneEntry,
  LaneResponseSchema,
  LanePageResponseSchema,
} from '../../../../packages/api-contracts/src/quran.ts'
import { createBundledLaneReader, LaneIndexSchema } from '../bundled-lane.ts'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

const origin = 'https://usmaanalii.github.io'
function buildLaneReaderWithLegacy(
  legacy: ReturnType<typeof createBundledLaneReader>['legacy'],
) {
  return {
    ...createBundledLaneReader(async () => {
      throw new Error('Unexpected bundled data read')
    }),
    legacy,
  }
}

function createHandler(
  overrides: Partial<Parameters<typeof createQuranHandler>[0]> = {},
) {
  return createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: 'prelive',
    origins: [origin],
    ...overrides,
  })
}
function buildLaneRequest(
  query = 'root=%D8%B3%D9%85%D9%88&lemma=%D9%B1%D8%B3%D9%92%D9%85',
) {
  return new Request(
    `https://example.com/functions/v1/quran-reader/v2/dictionary?${query}`,
    { headers: { Origin: origin } },
  )
}

async function withLaneData(
  run: (
    reader: ReturnType<typeof createBundledLaneReader>,
    directory: string,
  ) => Promise<void>,
  {
    expanded = false,
    lemmas,
  }: {
    expanded?: boolean
    lemmas?: Record<string, string[]>
  } = {},
) {
  const directory = await mkdtemp(join(tmpdir(), 'lane-backend-'))
  try {
    const mappingPath = join(directory, 'reviewed-mappings.json')
    if (lemmas) {
      const mappings = LaneIndexSchema.parse(
        JSON.parse(
          await readFile(
            new URL(
              '../../../../apps/prototype/data/lane/mappings.json',
              import.meta.url,
            ),
            'utf8',
          ),
        ),
      )
      await writeFile(
        mappingPath,
        JSON.stringify({
          ...mappings,
          lemmas: { ...mappings.lemmas, ...lemmas },
        }),
      )
    }
    if (expanded)
      execFileSync(
        'pnpm',
        [
          '--filter',
          'prototype',
          'lane:data',
          '--output',
          directory,
          ...(lemmas ? ['--mappings', mappingPath] : []),
        ],
        { stdio: 'pipe' },
      )
    else
      execFileSync('python3', [
        new URL(
          '../../../../apps/prototype/scripts/lane-data/import.py',
          import.meta.url,
        ).pathname,
        '--output',
        directory,
      ])
    await run(
      createBundledLaneReader(readFile, pathToFileURL(`${directory}/`)),
      directory,
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

const itWithLane = it
  .extend<{ laneDirectory: string }>({
    laneDirectory: [
      // biome-ignore lint/correctness/noEmptyPattern: Vitest requires fixture dependencies to be destructured.
      async ({}, use) => {
        await withLaneData((_reader, directory) => use(directory))
      },
      { scope: 'file' },
    ],
  })
  .extend('laneReader', ({ laneDirectory }) =>
    createBundledLaneReader(readFile, pathToFileURL(`${laneDirectory}/`)),
  )

const itWithExpandedLane = it
  .extend<{ expandedLaneDirectory: string }>({
    expandedLaneDirectory: [
      // biome-ignore lint/correctness/noEmptyPattern: Vitest requires fixture dependencies to be destructured.
      async ({}, use) => {
        await withLaneData((_reader, directory) => use(directory), {
          expanded: true,
        })
      },
      { scope: 'file' },
    ],
  })
  .extend('laneReader', ({ expandedLaneDirectory }) =>
    createBundledLaneReader(
      readFile,
      pathToFileURL(`${expandedLaneDirectory}/`),
    ),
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

it('returns the matching Lane entry with CORS and no-store headers', async () => {
  const handler = createHandler({
    lane: buildLaneReaderWithLegacy(async (query) => {
      expect(query).toEqual({ root: 'سمو', lemma: 'ٱسْم' })
      return {
        entries: [
          {
            id: 'n20831',
            entry: {
              id: 'n20831',
              headword: 'اِسْمٌ',
              root: 'سمو',
              file: 'us0.xml',
              sourceUrl:
                'https://github.com/alpheios-project/lan/blob/7dd04e1182c13a4b0883978867d2a3b04616542a/db/lexica/ara/lan/us0.xml',
              blocks: [
                {
                  kind: 'text',
                  label: '',
                  runs: [
                    {
                      text: 'The name of a thing.',
                      lang: null,
                      emphasis: false,
                    },
                  ],
                },
              ],
            },
          },
        ],
      }
    }),
  })
  const response = await handler(buildLaneRequest())
  expect(response.status).toBe(200)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(
    LaneResponseSchema.parse(await response.json()).entries[0]?.entry?.headword,
  ).toBe('اِسْمٌ')
})

it.each([
  {
    reason: 'the root has 15 characters',
    query: `root=${'ر'.repeat(15)}`,
    status: 200,
  },
  {
    reason: 'the root reaches its 16-character limit',
    query: `root=${'ر'.repeat(16)}`,
    status: 200,
  },
  {
    reason: 'the root exceeds 16 characters',
    query: `root=${'ر'.repeat(17)}`,
    status: 400,
  },
  {
    reason: 'the lemma has 79 characters',
    query: `lemma=${'ر'.repeat(79)}`,
    status: 200,
  },
  {
    reason: 'the lemma reaches its 80-character limit',
    query: `lemma=${'ر'.repeat(80)}`,
    status: 200,
  },
  {
    reason: 'the lemma exceeds 80 characters',
    query: `lemma=${'ر'.repeat(81)}`,
    status: 400,
  },
  { reason: 'no dictionary term is supplied', query: '', status: 400 },
  { reason: 'the root is empty', query: 'root=', status: 400 },
  { reason: 'the lemma is empty', query: 'lemma=', status: 400 },
  {
    reason: 'the root parameter is repeated',
    query: 'root=سمو&root=رحم',
    status: 400,
  },
  {
    reason: 'surface matching is requested',
    query: 'lemma=ٱسْم&surface=بسم',
    status: 400,
  },
  {
    reason: 'an external URL is supplied',
    query: 'url=https://untrusted.example',
    status: 400,
  },
])('returns HTTP $status when $reason', async ({ query, status }) => {
  const handler = createHandler({
    lane: buildLaneReaderWithLegacy(async () => ({ entries: [] })),
  })
  const response = await handler(buildLaneRequest(query))
  expect(response.status).toBe(status)
  expect(await response.json()).toEqual(
    status === 200 ? { entries: [] } : { error: expect.any(String) },
  )
})

it.each([
  {
    reason: 'the origin is untrusted',
    method: 'GET',
    requestOrigin: 'https://untrusted.example',
    status: 403,
  },
  {
    reason: 'the client sends POST to a read-only route',
    method: 'POST',
    requestOrigin: origin,
    status: 405,
  },
])(
  'returns HTTP $status for a dictionary request when $reason',
  async ({ method, requestOrigin, status }) => {
    const response = await createHandler()(
      new Request(buildLaneRequest().url, {
        method,
        headers: { Origin: requestOrigin },
      }),
    )

    expect(response.status).toBe(status)
  },
)

it('allows a dictionary preflight from a trusted origin', async () => {
  const response = await createHandler()(
    new Request(buildLaneRequest().url, {
      method: 'OPTIONS',
      headers: { Origin: origin },
    }),
  )

  expect(response.status).toBe(204)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  expect(response.headers.get('Access-Control-Allow-Methods')).toBe(
    'GET, OPTIONS',
  )
})

it('returns 503 with a generic error when Lane data cannot be read', async () => {
  const handler = createHandler({
    lane: createBundledLaneReader(async () => {
      throw new Error('Private server filename')
    }),
  })
  const response = await handler(buildLaneRequest())
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({
    error: 'Dictionary temporarily unavailable.',
  })
})

function createLaneFixture({ fillerCount = 0 } = {}) {
  const legacyId = 'n1'
  const paginatedId = 'n2'
  const extraId = 'n3'
  const packPath = 'packs/n1.json.gz'
  const fillerIds = Array.from({ length: fillerCount }, (_, i) => `n${i + 4}`)
  const ids = [legacyId, paginatedId, extraId, ...fillerIds]
  const entries = Object.fromEntries(
    ids.map((id) => [
      id,
      {
        id,
        headword: id,
        root: 'سمو',
        file: 'seen.xml',
        sourceUrl:
          'https://github.com/alpheios-project/lan/blob/0000000000000000000000000000000000000000/db/lexica/ara/lan/seen.xml',
        blocks: [],
      } satisfies LaneEntry,
    ]),
  )
  const index = { roots: {}, lemmas: { ٱسْم: [legacyId] } }
  const catalogue = {
    roots: { سمو: fillerIds, رحم: [extraId] },
    lemmas: { ...index.lemmas, ٱللَّه: [paginatedId] },
    entryFiles: Object.fromEntries(ids.map((id) => [id, packPath])),
  }
  const entryPath = `lane/${legacyId}.json`
  const assets = new Map([
    ['index.json', Buffer.from(JSON.stringify(index))],
    ['catalogue.json', Buffer.from(JSON.stringify(catalogue))],
    [entryPath, Buffer.from(JSON.stringify(entries[legacyId]))],
    [packPath, gzipSync(JSON.stringify(entries))],
  ])
  const files = Object.fromEntries(
    [...assets].map(([path, bytes]) => [
      path,
      createHash('sha256').update(bytes).digest('hex'),
    ]),
  )
  assets.set('manifest.json', Buffer.from(JSON.stringify({ files })))
  const readAsset = vi.fn(async (url: URL) => {
    const data = assets.get(url.pathname.slice(1))
    if (!data) throw new Error(`Missing Lane fixture asset ${url.pathname}`)

    return data
  })
  const directory = new URL('file:///')

  return { readAsset, directory, entryPath, packPath, legacyId }
}

it('returns 503 for a cancelled Lane page while its pack read is pending', async () => {
  const { readAsset, directory, packPath } = createLaneFixture()
  const packUrl = new URL(packPath, directory)
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const lane = createBundledLaneReader(async (url) => {
    if (url.href === packUrl.href) {
      started.resolve()
      await release.promise
    }

    return readAsset(url)
  }, directory)
  const controller = new AbortController()
  const query = new URLSearchParams({ lemma: 'ٱللَّه' })
  const request = new Request(
    `https://example.com/functions/v1/quran-reader/v2/dictionary/entries?${query}`,
    { headers: { Origin: origin }, signal: controller.signal },
  )

  const pending = createHandler({ lane })(request)
  await started.promise
  controller.abort()

  try {
    const response = await Promise.race([
      pending,
      new Promise<undefined>((resolve) => setImmediate(resolve)),
    ])

    expect(response?.status).toBe(503)
    expect(await response?.json()).toEqual({
      error: 'Dictionary temporarily unavailable.',
    })
  } finally {
    release.resolve()
    await pending
  }
})

it('rereads evicted Lane entries with identical legacy and paginated results', async () => {
  const { readAsset, directory, entryPath, packPath } = createLaneFixture({
    fillerCount: 254,
  })
  const reader = createBundledLaneReader(readAsset, directory)
  const { signal } = new AbortController()
  const legacyQuery = { lemma: 'ٱسْم' }
  const pageQuery = { lemma: 'ٱللَّه' }
  const legacy = await reader.legacy(legacyQuery, signal)
  const page = await reader.page(pageQuery, signal)

  const root = 'سمو'
  let filler = await reader.page({ root }, signal)
  while (filler.nextCursor) {
    filler = await reader.page({ root, cursor: filler.nextCursor }, signal)
  }
  readAsset.mockClear()
  expect(await reader.legacy(legacyQuery, signal)).toEqual(legacy)
  expect(readAsset).not.toHaveBeenCalled()

  await reader.page({ root: 'رحم' }, signal)
  readAsset.mockClear()

  expect(await reader.legacy(legacyQuery, signal)).toEqual(legacy)
  expect(await reader.page(pageQuery, signal)).toEqual(page)
  expect(readAsset.mock.calls).toEqual([
    [new URL(entryPath, directory)],
    [new URL(packPath, directory)],
  ])
})

it('returns both cold legacy Lane lookups with one index and article read', async () => {
  const { readAsset, directory, entryPath, legacyId } = createLaneFixture()
  const reader = createBundledLaneReader(readAsset, directory)
  const query = { lemma: 'ٱسْم' }

  const results = await Promise.all([
    reader.legacy(query, new AbortController().signal),
    reader.legacy(query, new AbortController().signal),
  ])

  expect(
    results.map(({ entries }) => entries.map(({ entry }) => entry?.id)),
  ).toEqual([[legacyId], [legacyId]])
  expect(readAsset.mock.calls.flat().map((url) => url.pathname)).toEqual([
    '/manifest.json',
    '/index.json',
    new URL(entryPath, directory).pathname,
  ])
})

it('rejects the cancelled legacy Lane lookup and returns the article to the other lookup', async () => {
  const { readAsset, directory, entryPath, legacyId } = createLaneFixture()
  const started = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const articleUrl = new URL(entryPath, directory)
  const read = vi.fn(async (url: URL) => {
    if (url.href === articleUrl.href) {
      started.resolve()
      await release.promise
    }

    return readAsset(url)
  })
  const reader = createBundledLaneReader(read, directory)
  const controller = new AbortController()
  const query = { lemma: 'ٱسْم' }
  const cancelled = reader.legacy(query, controller.signal)
  const active = reader.legacy(query, new AbortController().signal)

  await started.promise
  controller.abort()
  const outcome = await Promise.race([
    cancelled.catch((reason: unknown) => reason),
    new Promise<void>((resolve) => setImmediate(resolve)),
  ])
  release.resolve()
  const result = await active

  expect(outcome).toBe(controller.signal.reason)
  expect(result.entries.map(({ entry }) => entry?.id)).toEqual([legacyId])
  expect(
    read.mock.calls.filter(([url]) => url.href === articleUrl.href),
  ).toHaveLength(1)
})

it('returns the Lane article on a later lookup after a failed shared article read', async () => {
  const { readAsset, directory, entryPath, legacyId } = createLaneFixture()
  const articleUrl = new URL(entryPath, directory)
  const readArticle = vi
    .fn((url: URL) => readAsset(url))
    .mockRejectedValueOnce(new Error('Article unavailable'))
  const reader = createBundledLaneReader(
    (url) => (url.href === articleUrl.href ? readArticle(url) : readAsset(url)),
    directory,
  )
  const query = { lemma: 'ٱسْم' }
  const { signal } = new AbortController()

  const failed = await Promise.all([
    reader.legacy(query, signal),
    reader.legacy(query, signal),
  ])
  const recovered = await reader.legacy(query, signal)

  expect(failed).toEqual([
    { entries: [{ id: legacyId, entry: null }] },
    { entries: [{ id: legacyId, entry: null }] },
  ])
  expect(recovered.entries.map(({ entry }) => entry?.id)).toEqual([legacyId])
  expect(readArticle).toHaveBeenCalledTimes(2)
})

it('returns a legacy Lane match on a later lookup after a failed shared index read', async () => {
  const { readAsset, directory, legacyId } = createLaneFixture()
  const failure = new Error('Index unavailable')
  const indexUrl = new URL('index.json', directory)
  const readIndex = vi
    .fn((url: URL) => readAsset(url))
    .mockRejectedValueOnce(failure)
  const reader = createBundledLaneReader(
    (url) => (url.href === indexUrl.href ? readIndex(url) : readAsset(url)),
    directory,
  )
  const query = { lemma: 'ٱسْم' }
  const { signal } = new AbortController()

  const failed = await Promise.allSettled([
    reader.legacy(query, signal),
    reader.legacy(query, signal),
  ])

  expect(failed).toEqual([
    { status: 'rejected', reason: failure },
    { status: 'rejected', reason: failure },
  ])

  const recovered = await reader.legacy(query, signal)

  expect(recovered.entries.map(({ entry }) => entry?.id)).toEqual([legacyId])
  expect(readIndex).toHaveBeenCalledTimes(2)
})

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
