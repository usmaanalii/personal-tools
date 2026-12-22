import { expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { opening } from '@/test/chapters'
import { server } from '@/test/server'
import { GET } from './route'

it('returns 503 when both Supabase settings are missing', async () => {
  vi.stubEnv('SUPABASE_URL', '')
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', '')

  const response = await GET()

  expect(response.status).toBe(503)
  await expect(response.json()).resolves.toEqual({
    error: 'Supabase is not configured.',
  })
})

it('returns 200 with chapters from the v3 Supabase catalogue', async () => {
  vi.stubEnv('SUPABASE_URL', 'https://demo.supabase.co')
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
  server.use(
    http.get(
      'https://demo.supabase.co/functions/v1/quran-reader/v3/chapters',
      ({ request }) => {
        expect(request.headers.get('apikey')).toBe('sb_publishable_test')
        expect(request.headers.get('origin')).toBeNull()
        return HttpResponse.json({ items: [opening] })
      },
    ),
  )

  const response = await GET()

  expect(response.status).toBe(200)
  await expect(response.json()).resolves.toEqual({
    chapters: [opening],
  })
})

it.each([
  [
    'a 500 response with a valid chapter catalogue',
    () => HttpResponse.json({ items: [opening] }, { status: 500 }),
  ],
  [
    'a 500 response with a plain-text body',
    () => new HttpResponse('internal details', { status: 500 }),
  ],
  [
    'a chapter with zero verses',
    () => HttpResponse.json({ items: [{ ...opening, verses: 0 }] }),
  ],
  ['an empty chapter catalogue', () => HttpResponse.json({ items: [] })],
  ['JSON without chapter items', () => HttpResponse.json({ message: 42 })],
  ['non-JSON content', () => new HttpResponse('not JSON')],
  ['a network failure', () => HttpResponse.error()],
])('returns a generic 502 for %s', async (_scenario, upstreamResponse) => {
  vi.stubEnv('SUPABASE_URL', 'https://demo.supabase.co')
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
  server.use(
    http.get(
      'https://demo.supabase.co/functions/v1/quran-reader/v3/chapters',
      upstreamResponse,
    ),
  )

  const response = await GET()

  expect(response.status).toBe(502)
  await expect(response.json()).resolves.toEqual({
    error: 'Could not reach Supabase. Please try again.',
  })
})

it.each([
  ['the public key is missing', 'https://demo.supabase.co', ''],
  ['the URL is missing', '', 'sb_publishable_test'],
  ['the URL is invalid', 'invalid-url', 'sb_publishable_test'],
])('returns 503 when %s', async (_scenario, url, key) => {
  vi.stubEnv('SUPABASE_URL', url)
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', key)

  const response = await GET()

  expect(response.status).toBe(503)
  await expect(response.json()).resolves.toEqual({
    error: 'Supabase is not configured.',
  })
})
