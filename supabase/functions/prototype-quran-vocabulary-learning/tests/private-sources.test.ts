import { delay, HttpResponse, http } from 'msw'
import { expect, test, vi } from 'vitest'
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

function buildTranslationStore() {
  const supabaseUrl = 'https://vocabulary.example'
  const bucket = 'private-vocabulary'

  return {
    url: `${supabaseUrl}/storage/v1/object/authenticated/${bucket}/english-wbw-translation.json`,
    ...createPrivateVocabularySources({
      supabaseUrl,
      serviceRoleKey: 'test-service-key',
      bucket,
    }),
  }
}

test('reuses validated meanings when Storage confirms the requested translation version is unchanged', async () => {
  const { url, loadMeanings } = buildTranslationStore()
  const meanings = { '1:1:1': 'In the name' }
  const etag = '"edition-a"'
  const requestedVersion = vi.fn()

  server.use(
    http.get(url, ({ request }) => {
      const version = request.headers.get('if-none-match')
      requestedVersion(version)

      if (version === etag) return new HttpResponse(null, { status: 304 })

      return HttpResponse.json(meanings, { headers: { etag } })
    }),
  )

  await loadMeanings()
  const repeated = await loadMeanings()

  expect(requestedVersion.mock.calls).toEqual([[null], [etag]])
  expect(repeated).toEqual(meanings)
})

test('rejects a conflicting version on a 304 instead of returning an older translation', async () => {
  const { url, loadMeanings } = buildTranslationStore()

  server.use(
    http.get(url, ({ request }) => {
      if (request.headers.get('if-none-match') === '"first"')
        return new HttpResponse(null, {
          status: 304,
          headers: { etag: '"second"' },
        })

      return HttpResponse.json(
        { '1:1:1': 'In the name' },
        { headers: { etag: '"first"' } },
      )
    }),
  )

  await loadMeanings()

  await expect(loadMeanings()).rejects.toThrow('Vocabulary data is unavailable')
})

test('fetches new meanings without revalidating against a wildcard', async () => {
  const { url, loadMeanings } = buildTranslationStore()
  const updated = { '1:1:1': 'A revised meaning' }

  server.use(
    http.get(
      url,
      () =>
        HttpResponse.json(
          { '1:1:1': 'Before' },
          {
            headers: { etag: '*' },
          },
        ),
      { once: true },
    ),
    http.get(url, ({ request }) =>
      request.headers.has('if-none-match')
        ? new HttpResponse(null, { status: 304 })
        : HttpResponse.json(updated),
    ),
  )

  await loadMeanings()
  const result = await loadMeanings()

  expect(result).toEqual(updated)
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
