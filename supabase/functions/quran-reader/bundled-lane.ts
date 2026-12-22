import { z } from 'zod'
import {
  LANE_PAGE_SIZE,
  LaneEntryIdSchema,
  LaneEntrySchema,
  LaneResponseSchema,
  LanePageResponseSchema,
  type LanePageRequest,
  type LanePageResponse,
  type LaneEntry,
  type LaneMatch,
  type LaneRequest,
  type LaneResponse,
} from '../../../packages/api-contracts/src/quran-lane.ts'
import { cacheIndex, selectEntries } from './dictionary-index.ts'
import { waitForSource } from './wait-for-source.ts'

export class InvalidLaneCursor extends Error {}

export const LaneIndexSchema = z.object({
  roots: z.record(z.string(), z.array(LaneEntryIdSchema)),
  lemmas: z.record(z.string(), z.array(LaneEntryIdSchema)),
})
export const LaneCatalogueSchema = LaneIndexSchema.extend({
  entryFiles: z.record(
    LaneEntryIdSchema,
    z.string().regex(/^packs\/n\d+\.json\.gz$/),
  ),
})
const ManifestSchema = z.object({
  files: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
})
const maxCachedLaneEntries = 256

async function checksum(raw: Uint8Array) {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(raw))
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export function createBundledLaneReader(
  readFile: (path: URL) => Promise<Uint8Array>,
  directory = new URL('./lane-data/', import.meta.url),
) {
  let manifest: Promise<z.infer<typeof ManifestSchema>> | undefined
  let legacyIndex: Promise<z.infer<typeof LaneIndexSchema>> | undefined
  const cache = new Map<string, LaneEntry>()
  const pendingLegacyEntries = new Map<string, Promise<LaneEntry>>()

  function cacheEntry(id: string, entry: LaneEntry) {
    cache.set(id, entry)

    if (cache.size > maxCachedLaneEntries) {
      const oldest = cache.keys().next()

      if (!oldest.done) cache.delete(oldest.value)
    }
  }

  async function readManifest() {
    const raw = await readFile(new URL('manifest.json', directory))

    return ManifestSchema.parse(JSON.parse(new TextDecoder().decode(raw)))
  }

  function loadManifest() {
    manifest ??= readManifest().catch((error) => {
      manifest = undefined
      throw error
    })

    return manifest
  }

  async function read(
    path: string,
    signal?: AbortSignal,
    compressed = false,
  ): Promise<unknown> {
    signal?.throwIfAborted()
    const assets = await waitForSource(loadManifest(), signal)
    signal?.throwIfAborted()
    const raw = Uint8Array.from(
      await waitForSource(readFile(new URL(path, directory)), signal),
    )
    if ((await checksum(raw)) !== assets.files[path])
      throw new Error('Lane asset checksum mismatch')
    signal?.throwIfAborted()
    const text = compressed
      ? await new Response(
          new Blob([raw])
            .stream()
            .pipeThrough(new DecompressionStream('gzip'), { signal }),
        ).text()
      : new TextDecoder().decode(raw)
    return JSON.parse(text)
  }

  function loadLegacyIndex() {
    legacyIndex ??= read('index.json')
      .then((value) => LaneIndexSchema.parse(value))
      .catch((error) => {
        legacyIndex = undefined
        throw error
      })

    return legacyIndex
  }

  async function getLegacyEntry(id: string, signal: AbortSignal) {
    const cached = cache.get(id)
    if (cached) return cached

    const pending = pendingLegacyEntries.get(id)
    if (pending) return waitForSource(pending, signal)

    const load = read(`lane/${id}.json`)
      .then((value) => {
        const entry = LaneEntrySchema.parse(value)
        cacheEntry(id, entry)

        return entry
      })
      .finally(() => pendingLegacyEntries.delete(id))

    pendingLegacyEntries.set(id, load)

    return waitForSource(load, signal)
  }

  const legacy = async (
    query: LaneRequest,
    signal: AbortSignal,
  ): Promise<LaneResponse> => {
    signal.throwIfAborted()
    const lookup = await waitForSource(loadLegacyIndex(), signal)
    signal.throwIfAborted()
    const { ids } = selectEntries(query, lookup)
    const entries = await Promise.all(
      ids.map((id) =>
        getLegacyEntry(id, signal)
          .then((entry) => ({ id, entry }))
          .catch(() => ({ id, entry: null })),
      ),
    )
    signal.throwIfAborted()
    return LaneResponseSchema.parse({ entries })
  }
  const loadCatalogue = cacheIndex(async () =>
    LaneCatalogueSchema.parse(await read('catalogue.json')),
  )
  const page = async (
    query: LanePageRequest,
    signal: AbortSignal,
  ): Promise<LanePageResponse & { match?: LaneMatch }> => {
    signal.throwIfAborted()
    const lookup = await loadCatalogue(signal)
    signal.throwIfAborted()
    const { files } = await loadManifest()
    const revision = files['catalogue.json'] ?? ''
    const { ids, match } = selectEntries(query, lookup)
    const binding = await checksum(
      new TextEncoder().encode(
        JSON.stringify({
          root: query.root ?? null,
          lemma: query.lemma ?? null,
        }),
      ),
    )
    const offset = query.cursor ? Number(query.cursor.split('.')[1]) : 0
    if (
      query.cursor &&
      (query.cursor.split('.')[0] !== revision ||
        query.cursor.split('.')[2] !== binding ||
        !Number.isSafeInteger(offset) ||
        offset <= 0 ||
        offset >= ids.length ||
        offset % LANE_PAGE_SIZE !== 0)
    )
      throw new InvalidLaneCursor()
    const packs = new Map<string, Promise<Record<string, LaneEntry>>>()
    const entries = await Promise.all(
      ids.slice(offset, offset + LANE_PAGE_SIZE).map(async (id) => {
        try {
          const file = lookup.entryFiles[id]
          if (!file) throw new Error('Missing Lane pack')
          if (!cache.has(id) && !packs.has(file))
            packs.set(
              file,
              read(file, signal, true).then((value) =>
                z.record(LaneEntryIdSchema, LaneEntrySchema).parse(value),
              ),
            )
          const entry = cache.get(id) ?? (await packs.get(file))?.[id]
          if (!entry || entry.id !== id)
            throw new Error('Lane entry identity mismatch')
          cacheEntry(id, entry)
          return { id, entry, match }
        } catch {
          return { id, entry: null }
        }
      }),
    )
    signal.throwIfAborted()
    const result = LanePageResponseSchema.parse({
      entries,
      entryIds: ids,
      revision,
      nextCursor:
        offset + LANE_PAGE_SIZE < ids.length
          ? `${revision}.${offset + LANE_PAGE_SIZE}.${binding}`
          : null,
    })

    return { ...result, match }
  }
  return {
    legacy,
    page,
    loadCoverageIndex: loadCatalogue,
    async loadIndex(signal?: AbortSignal) {
      const lookup = await loadCatalogue(signal)
      return (query: LaneRequest) => selectEntries(query, lookup).ids
    },
  }
}
