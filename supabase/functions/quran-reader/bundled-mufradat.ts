import { z } from 'zod'
import { MUFRADAT_WORD_PAGE_SIZE } from '../../../packages/api-contracts/src/quran-word-details.ts'

export class InvalidMufradatCursor extends Error {}

import {
  MufradatEntryIdSchema,
  MufradatEntrySchema,
  MufradatResponseSchema,
  MufradatCompleteResponseSchema,
  type MufradatEntry,
  type MufradatRequest,
} from '../../../packages/api-contracts/src/quran-mufradat.ts'
import { cacheIndex, selectEntries } from './dictionary-index.ts'
import { waitForSource } from './wait-for-source.ts'

const IndexSchema = z.object({
  roots: z.record(z.string(), z.array(MufradatEntryIdSchema)),
  lemmas: z.record(z.string(), z.array(MufradatEntryIdSchema)),
})
const ManifestSchema = z.object({
  files: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
})
const maxCachedMufradatEntries = 256

export function createBundledMufradatReader(
  readFile: (path: URL) => Promise<Uint8Array>,
  directory = new URL('./mufradat-data/', import.meta.url),
) {
  let cachedManifest: z.infer<typeof ManifestSchema> | null = null
  const entries = new Map<string, MufradatEntry>()
  async function loadManifest() {
    const manifest =
      cachedManifest ??
      ManifestSchema.parse(
        JSON.parse(
          new TextDecoder().decode(
            await readFile(new URL('manifest.json', directory)),
          ),
        ),
      )
    cachedManifest = manifest
    return manifest
  }

  async function read(path: string, signal?: AbortSignal): Promise<unknown> {
    signal?.throwIfAborted()
    const manifest = await loadManifest()
    const raw = await readFile(new URL(path, directory))
    const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(raw))
    const checksum = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
    if (checksum !== manifest.files[path])
      throw new Error('Mufradat asset checksum mismatch')
    signal?.throwIfAborted()
    return JSON.parse(new TextDecoder().decode(raw))
  }
  const loadIndex = cacheIndex(async () =>
    IndexSchema.parse(await read('index.json')),
  )
  function readEntries(ids: string[], signal: AbortSignal) {
    return Promise.all(
      ids.map(async (id) => {
        const entry =
          entries.get(id) ??
          MufradatEntrySchema.parse(
            await waitForSource(read(`entries/${id}.json`, signal), signal),
          )
        if (entry.id !== id) throw new Error('Mufradat entry identity mismatch')
        entries.set(id, entry)
        if (entries.size > maxCachedMufradatEntries) {
          const oldest = entries.keys().next()
          if (!oldest.done) entries.delete(oldest.value)
        }
        return entry
      }),
    )
  }
  const load = async (
    query: MufradatRequest,
    signal: AbortSignal,
    complete: boolean,
  ) => {
    signal.throwIfAborted()
    const index = await loadIndex(signal)
    signal.throwIfAborted()
    const { ids } = selectEntries(query, index)
    if (ids.length === 0)
      return MufradatResponseSchema.parse({ status: 'missing' })
    if (ids.length > 1 && !complete)
      return MufradatResponseSchema.parse({ status: 'ambiguous', ids })
    const matches = await readEntries(ids, signal)
    return MufradatCompleteResponseSchema.parse(
      matches.length === 1
        ? { status: 'matched', entry: matches[0] }
        : { status: 'multiple', entries: matches },
    )
  }
  return {
    legacy: async (query: MufradatRequest, signal: AbortSignal) =>
      MufradatResponseSchema.parse(await load(query, signal, false)),
    all: (query: MufradatRequest, signal: AbortSignal) =>
      load(query, signal, true),
    async page(
      query: MufradatRequest,
      cursor: string | undefined,
      signal: AbortSignal,
    ) {
      const { ids, match } = selectEntries(query, await loadIndex(signal))
      const revision = (await loadManifest()).files['index.json']
      if (!revision) throw new Error('Missing Mufradat index revision')
      const bytes = new TextEncoder().encode(
        JSON.stringify([query.root ?? null, query.lemma ?? null]),
      )
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      const binding = Array.from(hash, (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('')
      const offset = cursor ? Number(cursor.split('.')[1]) : 0
      if (
        cursor &&
        (cursor !== `${revision}.${offset}.${binding}` ||
          !Number.isSafeInteger(offset) ||
          offset <= 0 ||
          offset % MUFRADAT_WORD_PAGE_SIZE !== 0 ||
          offset >= ids.length)
      )
        throw new InvalidMufradatCursor()
      const next = offset + MUFRADAT_WORD_PAGE_SIZE
      return {
        revision,
        match,
        total: ids.length,
        entries: await readEntries(ids.slice(offset, next), signal),
        nextCursor: next < ids.length ? `${revision}.${next}.${binding}` : null,
      }
    },
    loadCoverageIndex: loadIndex,
    async loadIndex(signal?: AbortSignal) {
      const index = await loadIndex(signal)
      return (query: MufradatRequest) => selectEntries(query, index).ids
    },
  }
}
