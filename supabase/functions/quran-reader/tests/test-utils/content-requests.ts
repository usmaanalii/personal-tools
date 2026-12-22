import { expect } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../../tests/server'
import { createQuranHandler } from '../../handler'
import { buildProviderChapter } from './search-chapters'

export const origin = 'https://usmaanalii.github.io'

export function buildQuranHandler(
  options: Partial<Parameters<typeof createQuranHandler>[0]> = {},
) {
  return createQuranHandler({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    environment: 'prelive',
    origins: [origin],
    ...options,
  })
}

export function buildQuranRequest(
  path = 'v2/chapters',
  {
    method = 'GET',
    requestOrigin = origin,
  }: {
    method?: string
    requestOrigin?: string
  } = {},
) {
  return new Request(`https://example.com/functions/v1/quran-reader/${path}`, {
    method,
    headers: { Origin: requestOrigin },
  })
}

export function mockUpstreamChapters() {
  server.use(
    http.post('https://prelive-oauth2.quran.foundation/oauth2/token', () =>
      HttpResponse.json({ access_token: 'private-token', expires_in: 3600 }),
    ),
    http.get(
      'https://apis-prelive.quran.foundation/content/api/v4/chapters',
      ({ request }) => {
        expect(request.headers.get('x-auth-token')).toBe('private-token')
        return HttpResponse.json({
          chapters: [buildProviderChapter(1, 'Al-Fatihah', { verseCount: 7 })],
        })
      },
    ),
  )
}
