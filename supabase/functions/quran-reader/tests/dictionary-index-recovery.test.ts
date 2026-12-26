import { expect, it, vi } from 'vitest'
import { createBundledLaneReader } from '../bundled-lane.ts'
import { createBundledMufradatReader } from '../bundled-mufradat.ts'
import { buildIndexAssetReader } from './test-utils/dictionary-index-fixtures'

it('returns both dictionary pages from the same loads after verse and coverage hints time out', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    const release = Promise.withResolvers<void>()
    const laneAssets = buildIndexAssetReader('catalogue.json', {
      roots: {},
      lemmas: {},
      entryFiles: {},
    })

    const mufradatAssets = buildIndexAssetReader('index.json', {
      roots: {},
      lemmas: {},
    })

    const lane = createBundledLaneReader(async (path) => {
      await release.promise

      return laneAssets(path)
    })

    const mufradat = createBundledMufradatReader(async (path) => {
      await release.promise

      return mufradatAssets(path)
    })

    const signal = new AbortController().signal
    const query = { root: 'سمو' }
    const hints = Promise.all([
      lane.loadIndex(signal).catch((error: unknown) => error),
      mufradat.loadIndex(signal).catch((error: unknown) => error),
      lane.loadCoverageIndex(signal).catch((error: unknown) => error),
      mufradat.loadCoverageIndex(signal).catch((error: unknown) => error),
    ])

    const pages = Promise.all([
      lane.page(query, signal),
      mufradat.page(query, undefined, signal),
    ]).catch((error: unknown) => error)

    await vi.advanceTimersByTimeAsync(200)
    const outcomes = await Promise.race([hints, Promise.resolve(null)])
    release.resolve()

    expect(await pages).toMatchObject([{ entries: [] }, { entries: [] }])
    expect(outcomes).toEqual(Array.from({ length: 4 }, () => expect.any(Error)))
    expect(laneAssets).toHaveBeenCalledTimes(2)
    expect(mufradatAssets).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})

it('keeps the recovered dictionary revisions when timed-out manifests arrive late', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const late = Promise.withResolvers<Buffer>()
  const lane = createBundledLaneReader(
    buildIndexAssetReader('catalogue.json', {
      roots: {},
      lemmas: {},
      entryFiles: {},
    }).mockReturnValueOnce(late.promise),
  )

  const mufradat = createBundledMufradatReader(
    buildIndexAssetReader('index.json', {
      roots: {},
      lemmas: {},
    }).mockReturnValueOnce(late.promise),
  )

  const signal = new AbortController().signal
  const query = { root: 'سمو' }
  const pages = () =>
    Promise.all([
      lane.page(query, signal),
      mufradat.page(query, undefined, signal),
    ])

  const expired = pages().catch((error: unknown) => error)
  await vi.advanceTimersByTimeAsync(8_000)
  const recovered = await pages()

  const stale = '0'.repeat(64)
  late.resolve(
    Buffer.from(
      JSON.stringify({
        files: { 'catalogue.json': stale, 'index.json': stale },
      }),
    ),
  )
  await vi.advanceTimersByTimeAsync(0)

  expect(await expired).toBeInstanceOf(Error)
  expect(await pages()).toEqual(recovered)
})
