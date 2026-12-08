import { z } from 'zod'
import { measurePageFontSize } from './mushaf-fit'
import { surahNames } from './surah-names'

export const pageCount = 604
const maxCachedPages = 5

export function validPage(number: number) {
  return Number.isInteger(number) && number >= 1 && number <= pageCount
}

const wordReferenceSchema = z
  .templateLiteral([z.number(), ':', z.number(), ':', z.number()])
  .refine((reference) => /^[1-9]\d*:[1-9]\d*:[1-9]\d*$/.test(reference))

export type WordReference = z.infer<typeof wordReferenceSchema>

const tokenSchema = z.object({
  glyph: z.string().min(1),
  text: z.string().min(1),
  ref: wordReferenceSchema.nullable(),
})
const lineSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('surah_name'),
    centered: z.boolean(),
    surah: z.number().int().min(1).max(surahNames.length),
  }),
  z.object({
    type: z.literal('ayah'),
    centered: z.boolean(),
    tokens: z.array(tokenSchema).min(1),
  }),
  z.object({ type: z.literal('basmallah'), centered: z.literal(true) }),
])
const pageSchema = z.object({
  page: z.number().int().positive(),
  fontIntegrity: z.string().regex(/^sha256-[A-Za-z0-9+/]{43}=$/),
  lines: z.array(lineSchema).min(1),
})

export type Page = z.infer<typeof pageSchema>
type LoadedPage = { readonly page: Page; readonly font: FontFace }
export type FittedPage = LoadedPage & { readonly fontSize: number }

type CacheEntry = {
  readonly request: Promise<LoadedPage>
  readonly abort: AbortController
  users: number
  registeredFont?: FontFace | undefined
  fontSize?: number
}

const pageCaches = new WeakMap<FontFaceSet, Map<string, CacheEntry>>()
let fontId = 0

async function loadPage(
  number: number,
  directory: string,
  reload: boolean,
  signal: AbortSignal,
): Promise<LoadedPage> {
  if (!validPage(number)) throw new Error('Invalid Mushaf page number')

  const options: RequestInit = { signal, cache: reload ? 'reload' : 'default' }

  const [response, fontResponse] = await Promise.all([
    fetch(new URL(`p${number}.json`, directory), options),
    fetch(new URL(`p${number}.woff2`, directory), options),
  ])
  if (!response.ok) throw new Error('Mushaf page data unavailable')
  if (!fontResponse.ok) throw new Error('Mushaf page font unavailable')

  const page = pageSchema.parse(await response.json())
  if (page.page !== number)
    throw new Error('Mushaf page does not match its URL')

  const bytes = await fontResponse.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const integrity = btoa(String.fromCharCode(...new Uint8Array(digest)))
  if (page.fontIntegrity !== `sha256-${integrity}`)
    throw new Error('Mushaf page font does not match its data')

  fontId += 1
  const font = await new FontFace(`QulPage${number}-${fontId}`, bytes).load()
  return { page, font }
}

function trimCache(cache: Map<string, CacheEntry>) {
  for (const [key, entry] of cache) {
    if (cache.size <= maxCachedPages) break
    if (entry.users !== 0) continue

    cache.delete(key)
    entry.abort.abort()
  }
}

export function acquirePage(
  number: number,
  directory: string,
  reload: boolean,
) {
  const fonts = document.fonts
  const cache = pageCaches.get(fonts) ?? new Map<string, CacheEntry>()
  pageCaches.set(fonts, cache)

  const key = new URL(`p${number}.json`, directory).href
  const cached = cache.get(key)
  const abort = cached?.abort ?? new AbortController()
  const entry: CacheEntry = cached ?? {
    abort,
    users: 0,
    request: loadPage(number, directory, reload, abort.signal).catch(
      (error: unknown) => {
        if (cache.get(key) === entry) cache.delete(key)
        abort.abort()
        throw error
      },
    ),
  }

  entry.users += 1
  cache.delete(key)
  cache.set(key, entry)
  trimCache(cache)

  let released = false
  const ready = entry.request.then((loaded): FittedPage | undefined => {
    if (released) return undefined

    if (!entry.registeredFont) {
      fonts.add(loaded.font)
      entry.registeredFont = loaded.font
    }

    entry.fontSize ??= measurePageFontSize(loaded.page, loaded.font)
    return { ...loaded, fontSize: entry.fontSize }
  })

  return {
    ready,
    release() {
      released = true
      entry.users -= 1
      if (entry.users === 0 && entry.registeredFont) {
        fonts.delete(entry.registeredFont)
        entry.registeredFont = undefined
      }

      trimCache(cache)
    },
  }
}
