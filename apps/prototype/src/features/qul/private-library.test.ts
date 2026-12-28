import { http, HttpResponse } from 'msw'
import { it, expect } from 'vitest'
import { server } from '../../test-server'
import { createPrivateLibrary } from './private-library'
import { getSource } from './catalogue'
import { loadRecord } from './library'
import { vi, onTestFinished } from 'vitest'
import {
  buildQulPageResponse,
  getQulAssetUrl,
} from '../mushaf/mushaf.test-data'

it('renders private glyphs with the authenticated page font bytes', async () => {
  const font = new ArrayBuffer(4)
  class Face {
    constructor(
      readonly family: string,
      readonly bytes: ArrayBuffer,
    ) {}
    async load() {
      return this
    }
  }
  vi.stubGlobal('FontFace', Face)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  server.use(http.get(getQulAssetUrl('p1.json'), buildQulPageResponse))
  const files = async (path: string) => {
    if (path === 'library/238/1.woff2') return new Response(font)
    if (path === 'library/238/1.json')
      return Response.json({ '1': { font: '1.woff2', source: 'p1.woff2' } })
    return Response.json({ '1:1:1': { text: '' } })
  }

  const result = await loadRecord(
    getSource('qpc-v1-glyphs-word-by-word'),
    '1:1:1',
    new AbortController().signal,
    1,
    files,
  )

  expect(result).toMatchObject({ glyph: { face: { bytes: font } } })
})

it('extracts just the font if storage returns the complete part', async () => {
  const index = await compress({ 'library/238/1.woff2': [0, 2, 4] })
  server.use(
    http.get('*/v1/index.bin', () => HttpResponse.arrayBuffer(index)),
    http.get('*/v1/part-0.bin', () => HttpResponse.text('XXfontYY')),
  )
  const read = createPrivateLibrary('reader', async () => 'session')

  const response = await read(
    'library/238/1.woff2',
    new AbortController().signal,
  )

  expect(await response.text()).toBe('font')
})

async function compress(value: unknown) {
  const bytes = new Response(JSON.stringify(value)).body
  return new Response(
    bytes?.pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer()
}

it('reads only the requested chapter range with the current account token', async () => {
  const chapter = await compress({ '2:120': 'Arabic' })
  const index = await compress({
    'library/69/2.json': [2, 12, chapter.byteLength],
  })
  const base =
    'https://example.supabase.co/storage/v1/object/authenticated/qul-resource-browser-private/reader/v1'
  server.use(
    http.get(`${base}/index.bin`, ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer reader-session')
      return HttpResponse.arrayBuffer(index)
    }),
    http.get(`${base}/part-2.bin`, ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer reader-session')
      expect(request.headers.get('Range')).toBe(
        `bytes=12-${11 + chapter.byteLength}`,
      )
      return HttpResponse.arrayBuffer(chapter, { status: 206 })
    }),
  )
  const read = createPrivateLibrary('reader', async (id) => `${id}-session`)

  const response = await read('library/69/2.json', new AbortController().signal)

  expect(await response.json()).toEqual({ '2:120': 'Arabic' })
})
