import { z } from 'zod'
import { surahNames } from './surah-names'

export const pageCount = 604
const maxCachedPages = 5

export function validPage(number: number) {
  return Number.isInteger(number) && number >= 1 && number <= pageCount
}

const tokenSchema = z.object({
  glyph: z.string().min(1),
  text: z.string().min(1),
  ref: z
    .string()
    .regex(/^[1-9]\d*:[1-9]\d*:[1-9]\d*$/)
    .nullable(),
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
export type LoadedPage = { readonly page: Page; readonly font: FontFace }

function asset(baseName: string) {
  return new URL(
    `${import.meta.env.BASE_URL}qul/${baseName}`,
    window.location.origin,
  )
}

async function loadPage(number: number, reload: boolean): Promise<LoadedPage> {
  const options: RequestInit | undefined = reload
    ? { cache: 'reload' }
    : undefined

  const [response, fontResponse] = await Promise.all([
    fetch(asset(`p${number}.json`), options),
    fetch(asset(`p${number}.woff2`), options),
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

  const font = await new FontFace(`QulPage${number}`, bytes).load()
  return { page, font }
}

export function createPageLoader() {
  const cache = new Map<number, Promise<LoadedPage>>()

  return (number: number, reload: boolean) => {
    const request =
      cache.get(number) ??
      loadPage(number, reload).catch((error: unknown) => {
        if (cache.get(number) === request) cache.delete(number)
        throw error
      })

    cache.delete(number)
    cache.set(number, request)

    const oldest = cache.keys().next().value
    if (cache.size > maxCachedPages && oldest !== undefined)
      cache.delete(oldest)

    return request
  }
}
