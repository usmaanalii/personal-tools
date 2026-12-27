import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { runMushafRefresh } from '../run.ts'
import { publishMushafEdition, publishPageOne } from '../publish.ts'
import {
  buildCompletedFeedResponse,
  buildMushafMutation,
  contentBase,
  credentials,
  mockAuth,
  mockSnapshots,
} from './test-utils/content-sync'
import {
  buildEditionFixture,
  buildRetainedFixture,
} from './test-utils/mushaf-snapshots'

it('sends all pages and the bootstrap checkpoint in one publication request', async () => {
  const checkpoint = 'edition-bootstrap'
  const url = 'https://database.example'
  const publishes: unknown[] = []

  mockAuth()
  mockSnapshots(buildEditionFixture())
  server.use(
    http.get(`${contentBase}/resources/sync`, () =>
      buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ]),
    ),
    http.get(`${url}/rest/v1/quran_mushaf_edition`, () =>
      HttpResponse.json({ revision: 0, checkpoint: null, unpublished: [] }),
    ),
    http.post(
      `${url}/rest/v1/rpc/quran_mushaf_publish_edition`,
      async ({ request }) => {
        publishes.push(await request.json())

        return new HttpResponse(null, { status: 204 })
      },
    ),
  )

  await publishMushafEdition(credentials, { url, serviceKey: 'service-key' })

  expect(publishes).toEqual([
    {
      expected_revision: 0,
      next_checkpoint: checkpoint,
      next_pages: Array.from({ length: 604 }, (_, index) =>
        expect.objectContaining({ number: index + 1 }),
      ),
      next_unpublished: [],
    },
  ])
})

it('sends the bootstrap page and checkpoint in one write from the scheduled worker', async () => {
  const fixture = buildRetainedFixture()
  const checkpoint = 'first-checkpoint'
  const environment = new Map([
    ['SUPABASE_PROJECT_REF', 'abcdefghijklmnopqrst'],
    ['MUSHAF_SUPABASE_SECRET_KEY', 'sb_secret_fixture'],
    ['QF_PRODUCTION_CLIENT_ID', credentials.clientId],
    ['QF_PRODUCTION_CLIENT_SECRET', credentials.clientSecret],
  ])
  const rowUrl = `https://${environment.get('SUPABASE_PROJECT_REF')}.supabase.co/rest/v1/quran_mushaf_page_one`
  const writes: unknown[] = []

  mockAuth()
  mockSnapshots(fixture)
  server.use(
    http.get(`${contentBase}/resources/sync`, () =>
      buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ]),
    ),
    http.get(rowUrl, ({ request }) => {
      expect(request.headers.get('apikey')).toBe(
        environment.get('MUSHAF_SUPABASE_SECRET_KEY'),
      )

      return HttpResponse.json({ revision: 0, retained: null })
    }),
    http.patch(rowUrl, async ({ request }) => {
      writes.push(await request.json())

      return HttpResponse.json({ revision: 1 })
    }),
  )

  await runMushafRefresh((name) => environment.get(name))

  expect(writes).toEqual([
    { revision: 1, retained: { checkpoint, page: fixture.previous.page } },
  ])
})

it('sends an edition checkpoint update with no replacement pages after an unchanged sync', async () => {
  const project = 'abcdefghijklmnopqrst'
  const rest = `https://${project}.supabase.co/rest/v1`
  const checkpoint = 'next-edition-checkpoint'
  const previous = 'earlier-edition-checkpoint'
  const environment = new Map([
    ['SUPABASE_PROJECT_REF', project],
    ['MUSHAF_SUPABASE_SECRET_KEY', 'sb_secret_fixture'],
    ['QF_PRODUCTION_CLIENT_ID', credentials.clientId],
    ['QF_PRODUCTION_CLIENT_SECRET', credentials.clientSecret],
    ['MUSHAF_SYNC_EDITION', 'full'],
  ])
  const writes: unknown[] = []

  mockAuth()
  server.use(
    http.get(`${rest}/quran_mushaf_edition`, () =>
      HttpResponse.json({ revision: 3, checkpoint: previous, unpublished: [] }),
    ),
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      expect(new URL(request.url).searchParams.get('sync_token')).toBe(previous)

      return buildCompletedFeedResponse(checkpoint, [])
    }),
    http.post(
      `${rest}/rpc/quran_mushaf_publish_edition`,
      async ({ request }) => {
        writes.push(await request.json())

        return new HttpResponse(null, { status: 204 })
      },
    ),
  )

  await runMushafRefresh((name) => environment.get(name))

  expect(writes).toEqual([
    {
      expected_revision: 3,
      next_checkpoint: checkpoint,
      next_pages: null,
      next_unpublished: [],
    },
  ])
})

it('requests a fresh bootstrap for an operator-initiated edition rebuild', async () => {
  const project = 'abcdefghijklmnopqrst'
  const rest = `https://${project}.supabase.co/rest/v1`
  const environment = new Map([
    ['SUPABASE_PROJECT_REF', project],
    ['MUSHAF_SUPABASE_SECRET_KEY', 'sb_secret_fixture'],
    ['QF_PRODUCTION_CLIENT_ID', credentials.clientId],
    ['QF_PRODUCTION_CLIENT_SECRET', credentials.clientSecret],
    ['MUSHAF_SYNC_EDITION', 'full'],
    ['MUSHAF_REBUILD_EDITION', 'true'],
  ])

  mockAuth()
  mockSnapshots(buildEditionFixture())
  server.use(
    http.get(`${rest}/quran_mushaf_edition`, () =>
      HttpResponse.json({
        revision: 4,
        checkpoint: 'active-edition',
        unpublished: [],
      }),
    ),
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      expect(new URL(request.url).searchParams.get('bootstrap')).toBe('true')

      return buildCompletedFeedResponse('rebuilt-edition', [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ])
    }),
    http.post(
      `${rest}/rpc/quran_mushaf_publish_edition`,
      async ({ request }) => {
        expect(await request.json()).toMatchObject({
          expected_revision: 4,
          next_checkpoint: 'rebuilt-edition',
        })

        return new HttpResponse(null, { status: 204 })
      },
    ),
  )

  await runMushafRefresh((name) => environment.get(name))
})

it('writes the previous page with a new checkpoint only when the retry succeeds', async () => {
  const { previous } = buildRetainedFixture()
  const checkpoint = 'recovered-checkpoint'
  const database = {
    url: 'https://test.supabase.co',
    serviceKey: 'server-only-key',
  }
  const rowUrl = `${database.url}/rest/v1/quran_mushaf_page_one`
  const writes: unknown[] = []

  mockAuth()
  server.use(
    http.get(rowUrl, () =>
      HttpResponse.json({ revision: 1, retained: previous }),
    ),
    http.patch(rowUrl, async ({ request }) => {
      writes.push(await request.json())

      return HttpResponse.json({ revision: 2 })
    }),
    http.get(
      `${contentBase}/resources/sync`,
      () => new HttpResponse(null, { status: 503 }),
      { once: true },
    ),
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      expect(params.get('sync_token')).toBe(previous.checkpoint)

      return buildCompletedFeedResponse(checkpoint, [])
    }),
  )

  await expect(publishPageOne(credentials, database)).rejects.toThrow(
    'Quran Foundation Content Sync returned 503',
  )
  expect(writes).toEqual([])

  await publishPageOne(credentials, database)

  expect(writes).toEqual([
    { revision: 2, retained: { checkpoint, page: previous.page } },
  ])
})

it('rejects publication when the database returns 406', async () => {
  const { previous } = buildRetainedFixture()
  const database = {
    url: 'https://test.supabase.co',
    serviceKey: 'server-only-key',
  }
  const rowUrl = `${database.url}/rest/v1/quran_mushaf_page_one`

  mockAuth()
  server.use(
    http.get(rowUrl, () =>
      HttpResponse.json({ revision: 4, retained: previous }),
    ),
    http.get(`${contentBase}/resources/sync`, () =>
      buildCompletedFeedResponse('racing-checkpoint', []),
    ),
    http.patch(rowUrl, ({ request }) => {
      const revision = new URL(request.url).searchParams.get('revision')

      return revision === 'eq.4'
        ? new HttpResponse(null, { status: 406 })
        : HttpResponse.json({ revision: 5 })
    }),
  )

  await expect(publishPageOne(credentials, database)).rejects.toThrow(
    'Could not publish the Mushaf sync state',
  )
})
