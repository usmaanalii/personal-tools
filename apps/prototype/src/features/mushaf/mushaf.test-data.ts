import { http, HttpResponse } from 'msw'
import { vi } from 'vitest'
import { server } from '../../test-server'

export const fontIntegrity =
  'sha256-3z9hmASpL9tAVxktxD3XSOp3itxSvEmM6AUkwBS4ERk='

export const getQulAssetUrl = (file: string, directory = 'qul-1405h') =>
  new URL(
    `${import.meta.env.BASE_URL}${directory}/${file}`,
    window.location.origin,
  ).href

export function buildQulPageResponse() {
  return HttpResponse.json({
    page: 1,
    fontIntegrity,
    lines: [
      { type: 'surah_name', centered: true, surah: 1 },
      {
        type: 'ayah',
        centered: true,
        tokens: [
          { glyph: '', ref: '1:1:1', text: 'بِسۡمِ' },
          { glyph: '', ref: null, text: '١' },
        ],
      },
    ],
  })
}

export function buildFontResponse() {
  return HttpResponse.arrayBuffer(new ArrayBuffer(4))
}

export function mockPageFontAndGetRegistry() {
  server.use(http.get(getQulAssetUrl('p1.woff2'), buildFontResponse))
  vi.stubGlobal(
    'FontFace',
    class {
      constructor(readonly family: string) {}

      async load() {
        return this
      }
    },
  )
  const fonts = new Set<FontFace>()
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts })
  return fonts
}
