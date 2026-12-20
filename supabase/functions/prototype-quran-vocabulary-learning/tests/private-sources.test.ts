import { HttpResponse, http } from 'msw'
import { expect, test } from 'vitest'
import { server } from '../../tests/server.ts'
import { createPrivateVocabularySources } from '../private-sources.ts'

test('reads the translation from authenticated private storage', async () => {
  const supabaseUrl = 'https://vocabulary.example'
  const serviceRoleKey = 'test-service-key'
  const bucket = 'private-vocabulary'
  const fixture = { '1:1:1': 'In the name' }
  server.use(
    http.get(
      `${supabaseUrl}/storage/v1/object/authenticated/${bucket}/english-wbw-translation.json`,
      ({ request }) =>
        request.headers.get('authorization') === `Bearer ${serviceRoleKey}`
          ? HttpResponse.json(fixture)
          : new HttpResponse(null, { status: 401 }),
    ),
  )
  const sources = createPrivateVocabularySources({
    supabaseUrl,
    serviceRoleKey,
    bucket,
  })

  const meanings = await sources.loadMeanings()

  expect(meanings).toEqual(fixture)
})

test('reuses the validated index when two requests use one source instance', async () => {
  const supabaseUrl = 'https://vocabulary.example'
  const bucket = 'private-vocabulary'
  const prefix = `${supabaseUrl}/storage/v1/object/authenticated/${bucket}`
  const entries = Object.fromEntries(
    Array.from({ length: 77_432 }, (_, index) => [
      `${Math.floor(index / 999) + 1}:1:${(index % 999) + 1}`,
      'كِتَٰب',
    ]),
  )
  const document = JSON.stringify({ identityVersion: 1, entries })
  const indexSha256 = Buffer.from(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(document)),
  ).toString('hex')
  let reads = 0
  server.use(
    http.get(`${prefix}/manifest.json`, () =>
      HttpResponse.json({
        identityVersion: 1,
        publication: 'private',
        indexSha256,
        summary: { occurrences: 77432 },
      }),
    ),
    http.get(`${prefix}/index.json`, () => {
      reads += 1

      return reads === 1
        ? HttpResponse.text(document)
        : new HttpResponse(null, { status: 503 })
    }),
  )
  const sources = createPrivateVocabularySources({
    supabaseUrl,
    serviceRoleKey: 'test-service-key',
    bucket,
  })
  await sources.loadIndex()

  const index = await sources.loadIndex()

  expect(index.entries['1:1:1']).toBe('كِتَٰب')
})
