import { readDocumentedJson } from '../../tests/openapi.ts'
import { expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { createBundledCoverageIndex } from '../bundled-coverage'
import { createQuranHandler } from '../handler'
import { createCoverageLookup, type CoverageIndex } from '../coverage'
import { CoveragePageResponseSchema } from '../../../../packages/api-contracts/src/quran-coverage'

const origin = 'https://usmaanalii.github.io'

function buildCoverageRequest(parameters: Record<string, string>) {
  const params = new URLSearchParams(parameters)
  return new Request(
    `https://example.test/functions/v1/quran-reader/v3/coverage?${params}`,
    { headers: { Origin: origin } },
  )
}

function buildCoverageFiles() {
  const index = gzipSync(JSON.stringify({ words: {}, roots: { كتب: 3 } }))
  const sha256 = createHash('sha256').update(index).digest('hex')
  const manifest = new TextEncoder().encode(JSON.stringify({ sha256 }))
  const stalled = Promise.withResolvers<Uint8Array>()
  const readFile = vi.fn(async (path: URL) =>
    path.pathname.endsWith('/manifest.json') ? manifest : index,
  )

  readFile.mockReturnValueOnce(stalled.promise)

  return {
    read: createBundledCoverageIndex(readFile),
    readFile,
    release: () => stalled.resolve(manifest),
  }
}

it('releases a cancelled coverage reader while another reader finishes the same index load', async ({
  onTestFinished,
}) => {
  const { read, readFile, release } = buildCoverageFiles()
  onTestFinished(release)

  const controller = new AbortController()
  const cancelled = read(controller.signal)
  const remaining = read(new AbortController().signal)

  controller.abort()

  await expect(
    Promise.race([
      cancelled,
      new Promise<void>((resolve) => setImmediate(resolve)),
    ]),
  ).rejects.toBe(controller.signal.reason)
  release()
  await expect(remaining).resolves.toMatchObject({ roots: { كتب: 3 } })
  expect(readFile).toHaveBeenCalledTimes(2)
})

it('loads a fresh coverage index after the shared read exceeds eight seconds', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  onTestFinished(() => vi.useRealTimers())

  const { read, release } = buildCoverageFiles()
  onTestFinished(release)
  const first = read(new AbortController().signal).catch(
    (error: unknown) => error,
  )

  await vi.advanceTimersByTimeAsync(8_000)

  expect(
    await Promise.race([first, Promise.resolve('pending')]),
  ).toBeInstanceOf(Error)
  await expect(read(new AbortController().signal)).resolves.toMatchObject({
    roots: { كتب: 3 },
  })
})

it('returns ordered word pages and rejects cursors for a different word or corpus revision', async () => {
  const words = Array.from({ length: 26 }, (_, index) => ({
    chapter: 2,
    verse: index + 1,
    position: 1,
    spelling: 'كَانَ',
    analyses: [],
  }))
  let index: CoverageIndex = {
    revision: 'fixture',
    words: {
      كان: words,
      كاتب: words.map((word) => ({ ...word, spelling: 'كَاتِب' })),
    },
    roots: {},
  }
  const dictionary = async () => ({ roots: {}, lemmas: {} })
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: '',
    origins: [origin],
    lookupCoverage: createCoverageLookup(async () => index, {
      lane: dictionary,
      mufradat: dictionary,
    }),
  })
  const lookup = (query: string, cursor?: string) =>
    handler(
      buildCoverageRequest({ mode: 'word', query, ...(cursor && { cursor }) }),
    )

  const firstResponse = await lookup('كان')

  expect(firstResponse.status).toBe(200)
  const first = CoveragePageResponseSchema.parse(await firstResponse.json())
  if (first.mode !== 'word' || !first.nextCursor)
    throw new Error('Expected a word continuation')
  expect(first.total).toBe(26)
  expect(first.items).toEqual(words.slice(0, 25))

  const next = await lookup('كَانَ', first.nextCursor)

  expect(next.status).toBe(200)
  expect(await next.json()).toEqual({
    mode: 'word',
    total: 26,
    items: words.slice(25),
    nextCursor: null,
  })

  const differentWord = await lookup('كاتب', first.nextCursor)
  expect(differentWord.status).toBe(400)
  expect(await differentWord.json()).toMatchObject({
    code: 'INVALID_CURSOR',
  })

  index = { ...index, revision: 'updated' }
  const staleRequest = buildCoverageRequest({
    mode: 'word',
    query: 'كان',
    cursor: first.nextCursor,
  })
  const staleRevision = await handler(staleRequest)

  expect(staleRevision.status).toBe(400)
  expect(await readDocumentedJson(staleRequest, staleRevision)).toMatchObject({
    code: 'INVALID_CURSOR',
  })
})

it('returns word-level dictionary coverage without Quran Foundation credentials', async () => {
  const lookupCoverage = createCoverageLookup(
    async () => ({
      revision: 'fixture',
      words: {
        ٱلله: [
          {
            chapter: 1,
            verse: 1,
            position: 2,
            spelling: 'ٱللَّهِ',
            analyses: [{ segment: 1, root: 'اله', lemma: 'ٱللَّه' }],
          },
        ],
      },
      roots: { اله: 1 },
    }),
    {
      lane: async () => ({ roots: { اله: ['n1'] }, lemmas: { ٱللَّه: [] } }),
      mufradat: async () => ({ roots: {}, lemmas: { ٱللَّه: ['jk-l575'] } }),
    },
  )
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: '',
    origins: [origin],
    lookupCoverage,
  })
  const request = buildCoverageRequest({ mode: 'word', query: 'ٱللَّهِ' })
  const response = await handler(request)

  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    mode: 'word',
    total: 1,
    nextCursor: null,
    items: [
      {
        chapter: 1,
        verse: 1,
        position: 2,
        spelling: 'ٱللَّهِ',
        analyses: [
          {
            segment: 1,
            root: 'اله',
            lemma: 'ٱللَّه',
            lane: { status: 'missing' },
            mufradat: { status: 'indexed', count: 1, basis: 'lemma' },
          },
        ],
      },
    ],
  })
})

it('returns dictionary coverage for the exact root spelling using root matches', async () => {
  const lookup = createCoverageLookup(
    async () => ({ revision: 'fixture', words: {}, roots: { ظلم: 4 } }),
    {
      lane: async () => ({
        roots: { ظلم: ['n1'] },
        lemmas: { ظلم: ['n2', 'n3'] },
      }),
      mufradat: async () => ({ roots: {}, lemmas: { ظلم: ['jk-l1'] } }),
    },
  )
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: '',
    origins: [origin],
    lookupCoverage: lookup,
  })
  const request = buildCoverageRequest({ mode: 'root', query: 'ظلم' })

  const root = await handler(request)
  const marked = await handler(
    buildCoverageRequest({ mode: 'root', query: 'ظَلَم' }),
  )

  expect(root.status).toBe(200)
  expect(marked.status).toBe(200)
  expect(await readDocumentedJson(request, root)).toEqual({
    mode: 'root',
    root: 'ظلم',
    total: 4,
    lane: { status: 'indexed', count: 1, basis: 'root' },
    mufradat: { status: 'missing' },
  })
  expect(await marked.json()).toEqual({
    mode: 'root',
    root: 'ظَلَم',
    total: 0,
    lane: { status: 'missing' },
    mufradat: { status: 'missing' },
  })
})

it('returns v3 word coverage with canonical coordinates and source counts', async () => {
  const word = {
    chapter: 2,
    verse: 1,
    position: 1,
    spelling: 'كَانَ',
    analyses: [{ segment: 1, root: 'كون', lemma: null }],
  }
  const handler = createQuranHandler({
    clientId: '',
    clientSecret: '',
    environment: '',
    origins: [origin],
    lookupCoverage: createCoverageLookup(
      async () => ({ revision: 'fixture', words: { كان: [word] }, roots: {} }),
      {
        lane: async () => ({ roots: { كون: ['n1'] }, lemmas: {} }),
        mufradat: async () => ({ roots: {}, lemmas: {} }),
      },
    ),
  })

  const request = new Request(
    'https://example.test/functions/v1/quran-reader/v3/coverage?mode=word&query=كان',
    { headers: { Origin: origin } },
  )

  const response = await handler(request)

  expect(response.status).toBe(200)
  expect(await readDocumentedJson(request, response)).toEqual({
    mode: 'word',
    total: 1,
    items: [
      {
        ...word,
        analyses: [
          {
            ...word.analyses[0],
            lane: { status: 'indexed', count: 1, basis: 'root' },
            mufradat: { status: 'missing' },
          },
        ],
      },
    ],
    nextCursor: null,
  })
})
