import { readFileSync } from 'node:fs'
import { http, HttpResponse } from 'msw'
import { vi } from 'vitest'
import {
  fontIntegrity,
  getQulAssetUrl,
  mockPageFontAndGetRegistry,
  buildFontResponse,
} from '@prototype/src/features/mushaf/mushaf.test-data'
import { server } from '@prototype/src/test-server'
import { questions } from './quran-questions-recall-testing'

export const editionPages = 'https://edition.example.test/pages'
export const editionFonts =
  'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2'

export function buildPageHandlers(path: string) {
  const base = import.meta.env.BASE_URL

  return [
    http.get(`${base}${path}.json`, () =>
      HttpResponse.text(readFileSync(`public/${path}.json`, 'utf8')),
    ),
    http.get(`${base}${path}.woff2`, () =>
      HttpResponse.arrayBuffer(
        new Uint8Array(readFileSync(`public/${path}.woff2`)).buffer,
      ),
    ),
  ]
}

export function serveStudyEditions() {
  mockPageFontAndGetRegistry()
  vi.stubEnv('VITE_MUSHAF_READER_HOSTED_URL', `${editionPages}/1`)
  const foundationFont = new Uint8Array(readFileSync('public/qul/p1.woff2'))
    .buffer
  server.use(
    http.get(getQulAssetUrl('p3.json'), () =>
      HttpResponse.json({
        page: 3,
        fontIntegrity,
        lines: [
          {
            type: 'ayah',
            centered: false,
            tokens: [
              { glyph: '', ref: '2:6:1', text: 'إِنَّ' },
              { glyph: '', ref: '2:6:2', text: 'ٱلَّذِينَ' },
            ],
          },
        ],
      }),
    ),
    http.get(getQulAssetUrl('p3.woff2'), buildFontResponse),
    http.get(`${editionPages}/:page`, ({ params }) => {
      const page = Number(params['page'])
      if (page !== 3 && page !== 4)
        return new HttpResponse(null, { status: 404 })

      return HttpResponse.json({
        number: page,
        fontSha256: 'OXTiLz6xtzuffE4RjZqRvcPGtei7xMUBuytA1xf/XGo=',
        lines: [
          {
            number: 3,
            tokens: [
              {
                kind: 'word',
                reference: page === 3 ? '2:5:1' : '2:6:1',
                arabic: 'إِنَّ',
                glyph: 'ﱁ',
              },
              ...(page === 4
                ? [
                    {
                      kind: 'word',
                      reference: '2:6:2',
                      arabic: 'ٱلَّذِينَ',
                      glyph: 'ﱂ',
                    },
                  ]
                : []),
            ],
          },
        ],
      })
    }),
    http.get(`${editionFonts}/:file`, () =>
      HttpResponse.arrayBuffer(foundationFont),
    ),
    http.get(questions, () =>
      HttpResponse.json([
        {
          id: '4ba125c7-28c4-4154-86e0-9a5294006557',
          question: 'What is the first word?',
          answer: null,
          edition: 'qul-1405h',
          page: 3,
          surah: 2,
          aayah: 6,
          word: '2:6:1',
        },
      ]),
    ),
  )
}
