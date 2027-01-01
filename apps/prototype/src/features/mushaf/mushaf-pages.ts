import { z } from 'zod'
import {
  defaultQulEdition,
  loadVerifiedFont,
  type MushafPageAssets,
  type MushafSource,
  type QulEdition,
  readableArabic,
  wordReferenceSchema,
} from './mushaf-source'
import { surahNames } from './surah-names'

export const pageCount = 604

export function validPage(number: number) {
  return Number.isInteger(number) && number >= 1 && number <= pageCount
}

const tokenSchema = z
  .object({
    glyph: z.string().min(1),
    text: z.string().min(1),
    ref: wordReferenceSchema.nullable(),
  })
  .refine(({ ref, text }) => ref === null || readableArabic.test(text))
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
export const qulPageSchema = z.object({
  page: z.number().int().positive(),
  fontIntegrity: z.string().regex(/^sha256-[A-Za-z0-9+/]{43}=$/),
  lines: z.array(lineSchema).min(1),
})

async function loadPageData(
  number: number,
  directory: string,
  options: RequestInit,
) {
  if (!validPage(number)) throw new Error('Invalid Mushaf page number')

  const response = await fetch(new URL(`p${number}.json`, directory), options)
  if (!response.ok)
    throw new Error('Mushaf page data unavailable', { cause: 'missing-asset' })

  const page = qulPageSchema.parse(await response.json())
  if (page.page !== number)
    throw new RangeError('Mushaf page does not match its URL', {
      cause: 'wrong-identity',
    })

  const refs = page.lines.flatMap((line) =>
    line.type === 'ayah'
      ? line.tokens.flatMap(({ ref }) => (ref === null ? [] : [ref]))
      : [],
  )

  if (!refs.length) throw new RangeError('QUL page has no selectable words')

  if (new Set(refs).size !== refs.length)
    throw new RangeError('Duplicate word reference on QUL page')

  return page
}

async function loadPage(
  number: number,
  directory: string,
  reload: boolean,
  signal: AbortSignal,
): Promise<MushafPageAssets> {
  if (!validPage(number)) throw new Error('Invalid Mushaf page number')

  const options: RequestInit = { signal, cache: reload ? 'reload' : 'default' }
  const [page, fontResponse] = await Promise.all([
    loadPageData(number, directory, options),
    fetch(new URL(`p${number}.woff2`, directory), options),
  ])
  if (!fontResponse.ok) throw new Error('Mushaf page font unavailable')

  const font = await loadVerifiedFont(
    `QulPage${number}`,
    fontResponse,
    page.fontIntegrity.slice('sha256-'.length),
    signal,
  )
  return {
    number,
    font,
    lines: page.lines.map((line, index) => {
      const physicalLine = { number: index + 1, centered: line.centered }
      if (line.type === 'surah_name') {
        return {
          ...physicalLine,
          type: line.type,
          surah: line.surah,
          text: `سُورَةُ ${surahNames[line.surah - 1]}`,
        }
      }
      return { ...line, ...physicalLine }
    }),
  }
}

export function createQulSource(
  assetBaseUrl?: string,
  edition: QulEdition = defaultQulEdition,
) {
  const folder = edition === 'qul-1405h' ? edition : 'qul'
  const directory = assetBaseUrl
    ? new URL(assetBaseUrl, document.baseURI).href
    : new URL(`${import.meta.env.BASE_URL}${folder}/`, window.location.origin)
        .href

  return {
    id: `${edition}:${directory}`,
    edition,
    pageCount,
    reuse: 'static',
    load: (number, signal, reload) =>
      loadPage(number, directory, reload, signal),
    async loadLines(number, signal) {
      return (await loadPageData(number, directory, { signal })).lines
    },
    async loadWords(number, options) {
      const page = await loadPageData(number, directory, options)

      return page.lines.flatMap((line) =>
        line.type === 'ayah'
          ? line.tokens.filter((token) => token.ref !== null)
          : [],
      )
    },
  } satisfies MushafSource & {
    loadLines: (
      number: number,
      signal: AbortSignal,
    ) => Promise<z.infer<typeof qulPageSchema>['lines']>
    loadWords: (
      number: number,
      options: RequestInit,
    ) => Promise<readonly z.infer<typeof tokenSchema>[]>
  }
}
