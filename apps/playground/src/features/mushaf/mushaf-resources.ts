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
const staticPages = new WeakMap<FontFaceSet, Map<string, Entry>>()
const pendingReads = new WeakMap<FontFaceSet, Map<string, Entry>>()

function trimCache(cache: Map<string, Entry>) {
  for (const [key, entry] of cache) {
    if (cache.size <= maxCachedPages) break
    if (entry.users !== 0) continue

    cache.delete(key)
    entry.abort.abort()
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
      .then(() => source.load(number, abort.signal, reload))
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
      if (entry.users === 0) {
        if (entry.registeredFont) {
          fonts.delete(entry.registeredFont)
          entry.registeredFont = undefined
        }
        if (source.reuse === 'in-flight') {
          remove()
          abort.abort()
        }
      }

      if (source.reuse === 'static') trimCache(cache)
    },
  }
}
