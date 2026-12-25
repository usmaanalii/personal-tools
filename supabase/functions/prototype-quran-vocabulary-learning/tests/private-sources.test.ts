import { delay, HttpResponse, http } from 'msw'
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

async function buildIndexFixture() {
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
  return {
    document,
    manifest: {
      identityVersion: 1,
      publication: 'private',
      indexSha256,
      summary: { occurrences: 77432 },
    },
  }
}

test('reuses the validated index when two requests use one source instance', async () => {
  const supabaseUrl = 'https://vocabulary.example'
  const bucket = 'private-vocabulary'
  const prefix = `${supabaseUrl}/storage/v1/object/authenticated/${bucket}`
  const { manifest, document } = await buildIndexFixture()
  let reads = 0

  server.use(
    http.get(`${prefix}/manifest.json`, () => HttpResponse.json(manifest)),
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

test('an expired shared index read releases the cache so the next call can load a fresh index', async () => {
  const supabaseUrl = 'https://vocabulary.example'
  const bucket = 'private-vocabulary'
  const prefix = `${supabaseUrl}/storage/v1/object/authenticated/${bucket}`
  const { manifest, document } = await buildIndexFixture()

  server.use(
    http.get(
      `${prefix}/manifest.json`,
      async () => {
        await delay(250)

        return HttpResponse.json(manifest)
      },
      { once: true },
    ),
    http.get(`${prefix}/manifest.json`, () => HttpResponse.json(manifest)),
    http.get(`${prefix}/index.json`, () => HttpResponse.text(document)),
  )

  const sources = createPrivateVocabularySources({
    supabaseUrl,
    serviceRoleKey: 'test-service-key',
    bucket,
    timeoutMs: 100,
  })

  await expect(sources.loadIndex()).rejects.toMatchObject({
    name: 'TimeoutError',
  })
  const fresh = await sources.loadIndex()

  expect(fresh.entries['1:1:1']).toBe('كِتَٰب')
})
