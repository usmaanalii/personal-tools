import {
  mushafPageNumberSchema,
  mushafPageSchema,
} from '@scratch-pages/api-contracts/quran-mushaf'
import { parsePageOne, parseRetainedPageOne } from './page-one'

const pageFontFamily = 'QuranFoundationQcfPageOne'
const pageFontDigest = 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo='
const fontDirectory =
  'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2'

export function hasHostedEdition() {
  return (
    import.meta.env.VITE_QURAN_COM_MUSHAF_HOSTED_URL?.endsWith('/pages/1') ??
    false
  )
}

export function initialPageNumber() {
  if (!hasHostedEdition()) return 1

  const requested = new URLSearchParams(window.location.search).get('page')

  return mushafPageNumberSchema.safeParse(Number(requested)).data ?? 1
}

function asset(file: string) {
  return new URL(
    `${import.meta.env.BASE_URL}quran-com-mushaf/${file}`,
    window.location.origin,
  )
}

function parseEditionPage(payload: unknown, number: number) {
  const page = mushafPageSchema.parse(payload)

  if (page.number !== number)
    throw new Error('Unexpected Quran Foundation page')
  if (number === 1)
    return { lines: parseRetainedPageOne(page), fontSha256: page.fontSha256 }

  const lines = page.lines.map((line) => ({
    number: line.number,
    tokens: line.tokens.map((token) =>
      token.kind === 'word'
        ? {
            position: token.reference,
            glyph: token.glyph,
            text: token.arabic,
            ref: token.reference,
          }
        : {
            position: `${token.verseNumber}:end`,
            glyph: token.glyph,
            text: '',
            ref: null,
          },
    ),
  }))

  return {
    lines: [...lines, ...(page.decorations ?? [])].sort(
      (a, b) => a.number - b.number,
    ),
    fontSha256: page.fontSha256,
  }
}

export async function loadMushafPage(number: number, options: RequestInit) {
  const hostedPage = import.meta.env.VITE_QURAN_COM_MUSHAF_HOSTED_URL
  const edition = hostedPage && hasHostedEdition()
  const pageUrl = edition
    ? new URL(String(number), hostedPage)
    : hostedPage || asset('page-1.json')
  const [pageResponse, fontResponse] = await Promise.all([
    fetch(pageUrl, options),
    fetch(
      hostedPage ? `${fontDirectory}/p${number}.woff2` : asset('page-1.woff2'),
      options,
    ),
  ])

  if (!pageResponse.ok || !fontResponse.ok) {
    throw new Error('Missing Quran Foundation page assets')
  }

  const parsePage = hostedPage ? parseRetainedPageOne : parsePageOne
  const payload: unknown = await pageResponse.json()
  const { lines, fontSha256 } = edition
    ? parseEditionPage(payload, number)
    : { lines: parsePage(payload), fontSha256: pageFontDigest }
  const bytes = await fontResponse.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', bytes)

  if (btoa(String.fromCharCode(...new Uint8Array(digest))) !== fontSha256) {
    throw new Error(`The font does not match QCF V2 page ${number}`)
  }

  const family =
    number === 1 ? pageFontFamily : `QuranFoundationQcfPage${number}`
  const font = await new FontFace(family, bytes).load()

  return { lines, font }
}
