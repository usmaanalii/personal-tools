import { expect, it, vi } from 'vitest'
import type { LaneEntry } from '../../../../packages/api-contracts/src/quran.ts'
import { createBundledLaneReader } from '../bundled-lane.ts'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { createHandler, origin } from './test-utils/lane-requests'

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

it('returns the failed Lane entry identity and match basis with a retryable v3 status', async () => {
  const { readAsset, directory, packPath } = createLaneFixture()
  const lane = createBundledLaneReader(async (url) => {
    if (url.pathname === `/${packPath}`)
      throw new Error('Lane pack unavailable')

    return readAsset(url)
  }, directory)
  const request = new Request(
    'https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?lemma=ٱللَّه',
    { headers: { Origin: origin } },
  )

  const response = await createHandler({ lane })(request)

  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    status: 'temporarily_unavailable',
    items: [
      {
        id: 'n2',
        status: 'temporarily_unavailable',
        match: { kind: 'lemma', key: 'ٱللَّه' },
      },
    ],
    entryIds: ['n2'],
    total: 1,
    nextCursor: null,
  })
})
