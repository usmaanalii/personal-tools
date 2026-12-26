import { expect, it, vi } from 'vitest'
import type { LaneEntry } from '../../../../packages/api-contracts/src/quran.ts'
import { createBundledLaneReader } from '../bundled-lane.ts'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { createHandler, origin } from './test-utils/lane-requests'

function createLaneFixture({ fillerCount = 0 } = {}) {
  const firstId = 'n1'
  const paginatedId = 'n2'
  const extraId = 'n3'
  const packPath = 'packs/n1.json.gz'
  const fillerIds = Array.from({ length: fillerCount }, (_, i) => `n${i + 4}`)
  const ids = [firstId, paginatedId, extraId, ...fillerIds]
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
  const catalogue = {
    roots: { سمو: fillerIds, رحم: [extraId] },
    lemmas: { ٱسْم: [firstId], ٱللَّه: [paginatedId] },
    entryFiles: Object.fromEntries(ids.map((id) => [id, packPath])),
  }
  const assets = new Map([
    ['catalogue.json', Buffer.from(JSON.stringify(catalogue))],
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

  return { readAsset, directory, packPath, firstId }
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
    `https://example.com/functions/v1/quran-reader/v3/dictionaries/lane/entries?${query}`,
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
    expect(await response?.json()).toMatchObject({
      code: 'CONTENT_UNAVAILABLE',
    })
  } finally {
    release.resolve()
    await pending
  }
})

it('rereads evicted Lane entries with identical results', async () => {
  const { readAsset, directory, packPath } = createLaneFixture({
    fillerCount: 254,
  })
  const reader = createBundledLaneReader(readAsset, directory)
  const { signal } = new AbortController()
  const firstQuery = { lemma: 'ٱسْم' }
  const pageQuery = { lemma: 'ٱللَّه' }
  const first = await reader.page(firstQuery, signal)
  const page = await reader.page(pageQuery, signal)

  const root = 'سمو'
  let filler = await reader.page({ root }, signal)
  while (filler.nextCursor) {
    filler = await reader.page({ root, cursor: filler.nextCursor }, signal)
  }
  readAsset.mockClear()
  expect(await reader.page(firstQuery, signal)).toEqual(first)
  expect(readAsset).not.toHaveBeenCalled()

  await reader.page({ root: 'رحم' }, signal)
  readAsset.mockClear()

  expect(await reader.page(firstQuery, signal)).toEqual(first)
  expect(await reader.page(pageQuery, signal)).toEqual(page)
  expect(readAsset.mock.calls).toEqual([
    [new URL(packPath, directory)],
    [new URL(packPath, directory)],
  ])
})

it('returns a Lane entry on retry after the first manifest read times out', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const { readAsset, directory, firstId } = createLaneFixture()
  readAsset.mockReturnValueOnce(new Promise(() => {}))
  const reader = createBundledLaneReader(readAsset, directory)
  const query = { lemma: 'ٱسْم' }
  const signal = new AbortController().signal
  const first = reader.page(query, signal).catch((error: unknown) => error)

  await vi.advanceTimersByTimeAsync(8_000)
  const retry = await reader.page(query, signal)

  expect(await first).toBeInstanceOf(Error)
  expect(retry).toMatchObject({ entries: [{ entry: { id: firstId } }] })
})

it('returns a Lane match on a later lookup after a failed shared catalogue read', async () => {
  const { readAsset, directory, firstId } = createLaneFixture()
  const failure = new Error('Index unavailable')
  const indexUrl = new URL('catalogue.json', directory)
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
    reader.page(query, signal),
    reader.page(query, signal),
  ])

  expect(failed).toEqual([
    { status: 'rejected', reason: failure },
    { status: 'rejected', reason: failure },
  ])

  const recovered = await reader.page(query, signal)

  expect(recovered.entries.map(({ entry }) => entry?.id)).toEqual([firstId])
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
