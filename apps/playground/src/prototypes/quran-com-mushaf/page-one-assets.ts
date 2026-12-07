import { parsePageOne } from './page-one'

const pageFontFamily = 'QuranFoundationQcfPageOne'
const pageFontDigest = 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo='

function asset(file: string) {
  return new URL(
    `${import.meta.env.BASE_URL}quran-com-mushaf/${file}`,
    window.location.origin,
  )
}

export async function loadPageOne(options: RequestInit) {
  const [pageResponse, fontResponse] = await Promise.all([
    fetch(asset('page-1.json'), options),
    fetch(asset('page-1.woff2'), options),
  ])

  if (!pageResponse.ok || !fontResponse.ok) {
    throw new Error('Missing Quran Foundation page 1 assets')
  }

  const lines = parsePageOne(await pageResponse.json())
  const bytes = await fontResponse.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', bytes)

  if (btoa(String.fromCharCode(...new Uint8Array(digest))) !== pageFontDigest) {
    throw new Error('The font does not match QCF V2 page 1')
  }

  const font = await new FontFace(pageFontFamily, bytes).load()

  return { lines, font }
}
