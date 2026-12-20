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
