import { expect } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../../tests/server'
import type { buildRetainedFixture } from './mushaf-snapshots'

export const contentBase = 'https://apis.quran.foundation/content/api/v4'

export const credentials = {
  clientId: 'test-client',
  clientSecret: 'test-secret',
}

export function mockAuth() {
  server.use(
    http.post(
      'https://oauth2.quran.foundation/oauth2/token',
      async ({ request }) => {
        const params = new URLSearchParams(await request.text())

        expect(params.get('scope')).toContain('content.sync.read')

        return HttpResponse.json({
          access_token: 'provider-token',
          expires_in: 3600,
        })
      },
    ),
  )
}

export function mockSnapshots({
  layoutSnapshot,
  hafsSnapshot,
  coreSnapshot,
}: Pick<
  ReturnType<typeof buildRetainedFixture>,
  'layoutSnapshot' | 'hafsSnapshot' | 'coreSnapshot'
>) {
  server.use(
    http.get(`${contentBase}/resources/snapshots/mushafs/1`, () =>
      HttpResponse.json(layoutSnapshot),
    ),
    http.get(`${contentBase}/resources/snapshots/mushafs/5`, () =>
      HttpResponse.json(hafsSnapshot),
    ),
    http.get(`${contentBase}/resources/snapshots/quran_core/1`, () =>
      HttpResponse.json(coreSnapshot),
    ),
  )
}

export function buildCompletedFeedResponse(
  checkpoint: string,
  mutations: unknown[],
) {
  return HttpResponse.json({
    sync: { has_more: false, next_sync_token: checkpoint, mutations },
  })
}

export function buildMushafMutation(type: string, resourceId = 5) {
  return { type, resource_group: 'mushafs', resource_id: resourceId }
}
