import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { getSource } from '../src/features/qul/catalogue'
import { loadRecord } from '../src/features/qul/library'
import { server } from '../src/test-server'
import {
  buildQulPageResponse,
  getQulAssetUrl,
} from '../src/features/mushaf/mushaf.test-data'

it('shows code points when the selected glyph differs from the reader page', async () => {
  server.use(
    http.get(getQulAssetUrl('p1.json'), buildQulPageResponse),
    http.get('*/data/qul/downloads/library/238/1.json', () =>
      HttpResponse.json({}),
    ),
    http.get('*/data/qul/downloads/library/57/1.json', () =>
      HttpResponse.json({ '1:1:1': { text: 'ﭑ' } }),
    ),
  )

  const result = await loadRecord(
    getSource('qpc-v1-glyphs-word-by-word'),
    '1:1:1',
    new AbortController().signal,
  )

  expect(result?.text).toContain('U+FB51')
})

it('returns a standalone SVG for dependency diagrams with trailing styles', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><svg></svg></svg>'
  server.use(
    http.get('*/data/qul/downloads/library/563/2.json', () =>
      HttpResponse.json({
        '2:120': { text: `${svg}\n<style>text { direction: rtl }</style>` },
      }),
    ),
  )

  const result = await loadRecord(
    getSource('ayah-dependency-graphs'),
    '2:120:2',
    new AbortController().signal,
  )

  expect(result).toMatchObject({
    image: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  })
})

it('returns the QUL word image URL for an image script', async () => {
  const image = 'https://static-cdn.tarteel.ai/qul/images/w/qa-black/1/1/1.png'
  server.use(
    http.get('*/data/qul/downloads/library/49/1.json', () =>
      HttpResponse.json({ '1:1:1': { text: image } }),
    ),
  )

  const result = await loadRecord(
    getSource('black-images-word-by-word'),
    '1:1:1',
    new AbortController().signal,
  )

  expect(result).toMatchObject({ image })
})
