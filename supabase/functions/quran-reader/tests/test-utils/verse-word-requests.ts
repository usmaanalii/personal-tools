import { expect } from 'vitest'
import { http, HttpResponse, type JsonBodyType } from 'msw'
import { server } from '../../../tests/server'
import { createQuranHandler } from '../../handler'

export const origin = 'https://usmaanalii.github.io'

export function buildProviderWord({
  position = 1,
}: {
  position?: number
} = {}) {
  return {
    position,
    text_uthmani: 'بِسْمِ',
    char_type_name: 'word',
    translation: { text: 'In (the) name', language_name: 'english' },
    transliteration: { text: "bis'mi", language_name: 'english' },
  }
}

export function buildProviderVerseResponse(
  words: unknown = [
    buildProviderWord(),
    { position: 2, text_uthmani: '١', char_type_name: 'end' },
  ],
  { verse = 1 }: { verse?: number } = {},
) {
  return {
    verses: [
      {
        verse_number: verse,
        text_uthmani: 'بِسْمِ',
        translations: [{ resource_id: 85, text: 'In the name' }],
        words,
      },
    ],
    pagination: { next_page: null },
  }
}

export function mockProviderRequests(
  payload: JsonBodyType,
  { expectWordFields = true } = {},
) {
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'test-token', expires_in: 3600 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1',
      ({ request }) => {
        const params = new URL(request.url).searchParams
        if (expectWordFields) {
          expect(params.get('words')).toBe('true')
          expect(params.get('word_fields')).toBe('text_uthmani')
          expect(params.get('language')).toBe('en')
        }
        expect(params.get('translations')).toBe('85')
        return HttpResponse.json(payload)
      },
    ),
  )
}

export async function mockProviderAndRequestVerses(
  payload: JsonBodyType,
  {
    readMorphology,
    overrides = {},
  }: {
    readMorphology?: (chapter: number, signal: AbortSignal) => Promise<unknown>
    overrides?: Partial<Parameters<typeof createQuranHandler>[0]>
  } = {},
) {
  mockProviderRequests(payload)
  const handler = createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    readMorphology,
    ...overrides,
  })
  return handler(
    new Request(
      'https://example.com/functions/v1/quran-reader/v3/chapters/1/verses?include=words,grammar,lane,mufradat',
      { headers: { Origin: origin } },
    ),
  )
}
