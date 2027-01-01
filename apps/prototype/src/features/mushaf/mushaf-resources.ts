import { measurePageFontSize } from './mushaf-fit'
import type { MushafPageAssets, MushafSource } from './mushaf-source'

export type FittedPage = MushafPageAssets & { readonly fontSize: number }

type Entry = {
  readonly request: Promise<MushafPageAssets>
  readonly abort: AbortController
  users: number
  registeredFont?: FontFace | undefined
  fontSize?: number
}

const maxCachedPages = 5
export const pageTimeoutMs = 10_000
const staticPages = new WeakMap<FontFaceSet, Map<string, Entry>>()
const pendingReads = new WeakMap<FontFaceSet, Map<string, Entry>>()

function loadPageWithTimeout(
  source: MushafSource,
  number: number,
  signal: AbortSignal,
  reload: boolean,
) {
  const request = source.load(number, signal, reload)

  return new Promise<MushafPageAssets>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new DOMException('Mushaf page timed out', 'TimeoutError'))
    }, pageTimeoutMs)

    void request.finally(() => window.clearTimeout(timer)).then(resolve, reject)
  })
}

function trimCache(cache: Map<string, Entry>) {
  for (const [key, entry] of cache) {
    if (cache.size <= maxCachedPages) break
    if (entry.users !== 0) continue

    cache.delete(key)
    entry.abort.abort()
  }
}

export function preloadAdjacentPages(number: number, source: MushafSource) {
  if (source.reuse !== 'static') return

  for (const adjacent of [number + 1, number - 1]) {
    if (adjacent < 1 || adjacent > source.pageCount) continue

    const lease = acquirePage(adjacent, source, false)

    // Keep the cached request without registering an offscreen font.
    lease.release()
    void lease.ready.catch(() => {})
  }
}

export function acquirePage(
  number: number,
  source: MushafSource,
  reload: boolean,
) {
  const fonts = document.fonts
  const caches = source.reuse === 'static' ? staticPages : pendingReads
  const cache = caches.get(fonts) ?? new Map<string, Entry>()
  caches.set(fonts, cache)

  const key = JSON.stringify([source.id, number])
  const cached = cache.get(key)
  const abort = cached?.abort ?? new AbortController()
  const remove = () => {
    if (cache.get(key) === entry) cache.delete(key)
  }
  const entry: Entry = cached ?? {
    abort,
    users: 0,
    request: Promise.resolve()
      .then(() => loadPageWithTimeout(source, number, abort.signal, reload))
      .then((page) => {
        if (source.reuse === 'in-flight') remove()
        return page
      })
      .catch((error: unknown) => {
        remove()
        abort.abort()
        throw error
      }),
  }

  entry.users += 1
  cache.delete(key)
  cache.set(key, entry)
  if (source.reuse === 'static') trimCache(cache)

  let released = false
  const ready = entry.request.then((loaded): FittedPage | undefined => {
    if (released) return undefined

    if (!entry.registeredFont) {
      fonts.add(loaded.font)
      entry.registeredFont = loaded.font
    }

    entry.fontSize ??= measurePageFontSize(loaded)
    return { ...loaded, fontSize: entry.fontSize }
  })

  return {
    ready,
    release() {
      if (released) return
      released = true
      entry.users -= 1

      if (entry.users === 0 && entry.registeredFont) {
        fonts.delete(entry.registeredFont)
        entry.registeredFont = undefined
      }

      if (entry.users === 0 && source.reuse === 'in-flight') {
        remove()
        abort.abort()
      }

      if (source.reuse === 'static') trimCache(cache)
    },
  }
}
