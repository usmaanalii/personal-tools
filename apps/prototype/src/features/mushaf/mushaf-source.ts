import { VocabularyOccurrenceSchema } from '@scratch-pages/api-contracts/quran-vocabulary'
import { z } from 'zod'

export const readableArabic = /[\u0621-\u063a\u0641-\u064a\u0671]/u

export const wordReferenceSchema = z
  .templateLiteral([z.number(), ':', z.number(), ':', z.number()])
  .refine(
    (reference) => VocabularyOccurrenceSchema.safeParse(reference).success,
  )

export type WordReference = z.infer<typeof wordReferenceSchema>

export type MushafToken = {
  readonly glyph: string
  readonly text: string
  readonly ref: WordReference | null
}

export type MushafLine = {
  readonly number: number
  readonly centered: boolean
} & (
  | { readonly type: 'ayah'; readonly tokens: readonly MushafToken[] }
  | {
      readonly type: 'surah_name'
      readonly text: string
      readonly surah?: number
    }
  | { readonly type: 'basmallah' }
)

export type MushafPageAssets = {
  readonly number: number
  readonly lines: readonly MushafLine[]
  readonly font: FontFace
}

export const defaultQulEdition = 'qul-1405h'
export const editionSchema = z.enum([
  defaultQulEdition,
  'qul-1421h',
  'foundation-1441h',
])
export const qulEditionSchema = editionSchema.exclude(['foundation-1441h'])
export type QulEdition = z.infer<typeof qulEditionSchema>

export const editionLabels = {
  'qul-1405h': 'QUL 1405H',
  'qul-1421h': 'QUL 1421H',
  'foundation-1441h': 'Quran Foundation 1441H',
}

export type MushafSource = {
  /** Identity includes edition and the configured delivery location. */
  readonly id: string
  readonly edition: z.infer<typeof editionSchema>
  readonly pageCount: number
  readonly reuse: 'static' | 'in-flight'
  readonly load: (
    number: number,
    signal: AbortSignal,
    reload: boolean,
  ) => Promise<MushafPageAssets>
}

let fontId = 0

export async function loadVerifiedFont(
  identity: string,
  response: Response,
  expectedDigest: string,
  signal: AbortSignal,
) {
  const bytes = await response.arrayBuffer()
  const start = performance.now()
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const actualDigest = btoa(String.fromCharCode(...new Uint8Array(digest)))
  if (actualDigest !== expectedDigest)
    throw new Error('Mushaf page font does not match its data')

  signal.throwIfAborted()

  fontId += 1
  const font = await new FontFace(`${identity}-${fontId}`, bytes).load()

  signal.throwIfAborted()

  const measure = `Mushaf font ${identity}`

  performance.clearMeasures?.(measure)
  performance.measure?.(measure, { start })

  return font
}
