import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../tests/server'
import { refreshPageOne } from '../refresh.ts'
import {
  buildPageSources,
  buildRetainedFixture,
  buildSnapshot,
} from './test-utils/mushaf-snapshots'
import {
  buildCompletedFeedResponse,
  buildMushafMutation,
  contentBase,
  credentials,
  mockAuth,
  mockSnapshots,
} from './test-utils/content-sync'

it('builds a retained page and checkpoint from an authorised Content Sync bootstrap', async () => {
  const fixture = buildRetainedFixture()
  const checkpoint = 'bootstrap-checkpoint'

  mockAuth()
  mockSnapshots(fixture)
  server.use(
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      expect(params.get('resources')).toBe('mushafs:1,5;quran_core:1')
      expect(params.get('bootstrap')).toBe('true')
      expect(request.headers.get('x-auth-token')).toBe('provider-token')

      return buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ])
    }),
  )

  const retained = await refreshPageOne(credentials, null)

  expect(retained).toEqual({ checkpoint, page: fixture.previous.page })
})

it.each([
  ['has no changes', []],
  [
    'reports only a freshness marker',
    [buildMushafMutation('RESOURCE_UPDATE', 1)],
  ],
])(
  'retains the page and advances its checkpoint when the provider %s',
  async (_, mutations) => {
    const { previous } = buildRetainedFixture()
    const checkpoint = 'new-checkpoint'

    mockAuth()
    server.use(
      http.get(`${contentBase}/resources/sync`, ({ request }) => {
        const params = new URL(request.url).searchParams

        expect(params.get('sync_token')).toBe(previous.checkpoint)
        expect(params.get('bootstrap')).toBeNull()

        return buildCompletedFeedResponse(checkpoint, mutations)
      }),
    )

    const retained = await refreshPageOne(credentials, previous)

    expect(retained).toEqual({ checkpoint, page: previous.page })
  },
)

it.each([
  ['updates a word', ['ROW_UPDATE']],
  ['invalidates a snapshot', ['RESOURCE_INVALIDATE']],
  ['reports a row creation and deletion', ['ROW_CREATE', 'ROW_DELETE']],
])(
  'returns an updated word and checkpoint when the provider %s',
  async (_, kinds) => {
    const fixture = buildRetainedFixture()
    const { hafs } = buildPageSources()
    const checkpoint = 'updated-checkpoint'
    const updatedArabic = 'كَلِمَةً'
    const updatedHafs = hafs.map((row) =>
      row.word_id === 1 ? { ...row, text: updatedArabic } : row,
    )

    mockAuth()
    mockSnapshots({
      ...fixture,
      hafsSnapshot: buildSnapshot(
        { resourceGroup: 'mushafs', resourceId: 5 },
        updatedHafs,
      ),
    })
    server.use(
      http.get(`${contentBase}/resources/sync`, () =>
        buildCompletedFeedResponse(
          checkpoint,
          kinds.map((kind) => buildMushafMutation(kind)),
        ),
      ),
    )

    const retained = await refreshPageOne(credentials, fixture.previous)

    expect(retained.checkpoint).toBe(checkpoint)
    expect(retained.page?.lines[0]?.tokens[0]).toMatchObject({
      kind: 'word',
      reference: '1:1:1',
      arabic: updatedArabic,
    })
  },
)

it('withdraws the retained page when a required provider resource is deleted', async () => {
  const { previous } = buildRetainedFixture()
  const checkpoint = 'withdrawn-checkpoint'

  mockAuth()
  server.use(
    http.get(`${contentBase}/resources/sync`, () =>
      buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_DELETE'),
      ]),
    ),
  )

  const retained = await refreshPageOne(credentials, previous)

  expect(retained).toEqual({
    checkpoint,
    page: null,
    unpublished: ['mushafs/5'],
  })
})

it('returns the page and a new bootstrap checkpoint when the previous checkpoint expires', async () => {
  const fixture = buildRetainedFixture()
  const checkpoint = 'bootstrap-after-expiration'

  mockAuth()
  mockSnapshots(fixture)
  server.use(
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (params.get('sync_token') === fixture.previous.checkpoint) {
        return new HttpResponse(null, { status: 410 })
      }

      expect(params.get('bootstrap')).toBe('true')

      return buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_CREATE', 1),
        buildMushafMutation('RESOURCE_CREATE'),
        {
          type: 'RESOURCE_CREATE',
          resource_group: 'quran_core',
          resource_id: 1,
        },
      ])
    }),
  )

  const retained = await refreshPageOne(credentials, fixture.previous)

  expect(retained).toEqual({ page: fixture.previous.page, checkpoint })
})

it('follows the provider cursor before accepting a completed refresh checkpoint', async () => {
  const { previous } = buildRetainedFixture()
  const checkpoint = 'final-checkpoint'
  const cursor = 'provider-cursor'

  mockAuth()
  server.use(
    http.get(`${contentBase}/resources/sync`, ({ request }) => {
      const params = new URL(request.url).searchParams

      if (params.get('sync_token') === previous.checkpoint) {
        return HttpResponse.json({
          sync: {
            has_more: true,
            next_page_url: `/api/v4/resources/sync?cursor=${cursor}`,
            next_sync_token: null,
            mutations: [],
          },
        })
      }

      expect(params.get('cursor')).toBe(cursor)

      return buildCompletedFeedResponse(checkpoint, [
        buildMushafMutation('RESOURCE_DELETE'),
      ])
    }),
  )

  const retained = await refreshPageOne(credentials, previous)

  expect(retained).toEqual({
    checkpoint,
    page: null,
    unpublished: ['mushafs/5'],
  })
})
