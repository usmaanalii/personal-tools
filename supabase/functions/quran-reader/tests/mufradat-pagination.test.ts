import { readDocumentedJson } from '../../tests/openapi.ts'
import { MufradatCollectionSchema } from '../../../../packages/api-contracts/src/quran-mufradat.ts'
import { createHandler, origin } from './test-utils/lane-requests'
import { createHash } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import {
  createBundledMufradatReader,
  InvalidMufradatCursor,
} from '../bundled-mufradat.ts'

function setupMufradatPaging() {
  const ids = Array.from({ length: 9 }, (_, index) => `jk-l${index + 1}`)
  const root = 'رحم'
  const files = new Map<string, Uint8Array>()
  const addJsonFile = (name: string, value: unknown) => {
    files.set(name, Buffer.from(JSON.stringify(value)))
  }
  addJsonFile('index.json', { roots: { [root]: ids, بعد: ids }, lemmas: {} })
  for (const [index, id] of ids.entries()) {
    addJsonFile(`entries/${id}.json`, {
      id,
      headword: root,
      startLine: index + 1,
      endLine: index + 1,
      sourceUrl: `https://github.com/OpenITI/0525AH/blob/${'a'.repeat(40)}/data/0502RaghibIsbahani/0502RaghibIsbahani.Mufradat/0502RaghibIsbahani.Mufradat.JK001150-ara1#L1-L1`,
      raw: root,
      pages: [],
      paragraphs: [root],
    })
  }
  addJsonFile('manifest.json', {
    files: Object.fromEntries(
      Array.from(files, ([name, bytes]) => [
        name,
        createHash('sha256').update(bytes).digest('hex'),
      ]),
    ),
  })
  const readFile = vi.fn(async (url: URL) => {
    const bytes = files.get(url.pathname.slice(1))
    if (!bytes) throw new Error('Unexpected test asset')
    return bytes
  })
  const reader = createBundledMufradatReader(readFile, new URL('file:///'))
  const signal = new AbortController().signal
  return { ids, root, readFile, reader, signal }
}

it('returns successive Mufradat entries for a root', async () => {
  const { ids, root, readFile, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  expect(firstPage.total).toBe(9)
  expect(firstPage.entries.map((entry) => entry.id)).toEqual(ids.slice(0, 4))
  expect(firstPage.nextCursor).not.toBeNull()
  expect(readFile).toHaveBeenCalledTimes(6)

  const secondPage = await reader.page(
    { root },
    firstPage.nextCursor ?? undefined,
    signal,
  )

  expect(secondPage.entries.map((entry) => entry.id)).toEqual(ids.slice(4, 8))

  const finalPage = await reader.page(
    { root },
    secondPage.nextCursor ?? undefined,
    signal,
  )

  expect(finalPage.entries.map((entry) => entry.id)).toEqual(ids.slice(8))
  expect(finalPage.nextCursor).toBeNull()
})

it('rejects a Mufradat cursor for a different root', async () => {
  const { root, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  await expect(
    reader.page({ root: 'بعد' }, firstPage.nextCursor ?? undefined, signal),
  ).rejects.toThrow(InvalidMufradatCursor)
})

it('rejects a Mufradat cursor with an invalid offset', async () => {
  const { root, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  await expect(
    reader.page(
      { root },
      firstPage.nextCursor?.replace(/\.4\./, '.5.'),
      signal,
    ),
  ).rejects.toThrow(InvalidMufradatCursor)
})

it('rejects a Mufradat cursor from another revision', async () => {
  const { root, reader, signal } = setupMufradatPaging()

  const firstPage = await reader.page({ root }, undefined, signal)

  const staleCursor = `${'b'.repeat(64)}${firstPage.nextCursor?.slice(64)}`

  await expect(reader.page({ root }, staleCursor, signal)).rejects.toThrow(
    InvalidMufradatCursor,
  )
})

it('returns four source-linked Mufradat articles per v3 page without raw source fields', async () => {
  const { ids, root, reader } = setupMufradatPaging()
  const handler = createHandler({ mufradat: reader })
  const buildRequest = (cursor?: string) =>
    new Request(
      `https://example.com/functions/v1/quran-reader/v3/dictionaries/mufradat/entries?${new URLSearchParams({ root, ...(cursor && { cursor }) })}`,
      { headers: { Origin: origin } },
    )
  const request = buildRequest()

  const response = await handler(request)

  expect(response.status).toBe(200)
  const first = MufradatCollectionSchema.parse(
    await readDocumentedJson(request, response),
  )
  expect(first).toEqual({
    status: 'ambiguous',
    items: ids.slice(0, 4).map((id) => ({
      id,
      headword: root,
      pages: [],
      paragraphs: [root],
      sourceUrl: expect.stringContaining('#L1-L1'),
    })),
    nextCursor: expect.any(String),
  })

  if (!first.nextCursor) throw new Error('Missing Mufradat continuation')
  const second = await handler(buildRequest(first.nextCursor))

  expect(second.status).toBe(200)
  expect(
    (await second.json()).items.map(({ id }: { id: string }) => id),
  ).toEqual(ids.slice(4, 8))
})

it('reports a temporary Mufradat source failure separately from a missing match', async () => {
  const { root, readFile } = setupMufradatPaging()
  const mufradat = createBundledMufradatReader(async (url) => {
    if (url.pathname.startsWith('/entries/'))
      throw new Error('Article unavailable')

    return readFile(url)
  }, new URL('file:///'))
  const handler = createHandler({ mufradat })
  const lookup = (root: string) =>
    handler(
      new Request(
        `https://example.com/functions/v1/quran-reader/v3/dictionaries/mufradat/entries?${new URLSearchParams({ root })}`,
        { headers: { Origin: origin } },
      ),
    )

  const absent = await lookup('قرب')
  const unavailable = await lookup(root)

  expect(absent.status).toBe(200)
  expect(await absent.json()).toEqual({
    status: 'missing',
    items: [],
    nextCursor: null,
  })
  expect(unavailable.status).toBe(200)
  expect(await unavailable.json()).toEqual({
    status: 'temporarily_unavailable',
    items: [],
    nextCursor: null,
  })
})
