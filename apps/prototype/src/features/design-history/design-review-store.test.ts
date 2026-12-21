import { http, HttpResponse } from 'msw'
import { expect, onTestFinished, test } from 'vitest'
import { server } from '../../test-server'
import {
  createDesignReviewStore,
  type DecisionInput,
} from './design-review-store'

const config = {
  supabaseUrl: 'https://design-review.example',
  supabasePublishableKey: 'public-fixture',
}
const endpoint = `${config.supabaseUrl}/rest/v1/design_history__decisions`

test('publishes a decision with the existing owner session and reads the same receipt', async () => {
  const decision: DecisionInput = {
    id: '19500000-0000-4000-8000-000000000001',
    record_id: 'vocabulary-reading-and-learning',
    question_id: 'word-lookup',
    answer_id: 'bottom-sheet',
    answer_label: 'Use the word bottom panel',
    rationale: 'Keep the mushaf visible.',
    evidence_revisions: ['a'.repeat(40)],
  }
  const storageKey = 'playground-auth:https://design-review.example'
  localStorage.setItem(
    storageKey,
    JSON.stringify({
      access_token: 'owner-session-access-token',
      refresh_token: 'owner-session-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 600,
      user: {
        id: '19500000-0000-4000-8000-000000000002',
        app_metadata: { design_review_owner: true },
      },
    }),
  )
  onTestFinished(() => localStorage.removeItem(storageKey))

  server.use(
    http.post(endpoint, async ({ request }) => {
      if (
        request.headers.get('authorization') !==
        'Bearer owner-session-access-token'
      )
        return new HttpResponse(null, { status: 403 })

      expect(await request.json()).toEqual(decision)

      return new HttpResponse(null, { status: 201 })
    }),
    http.get(endpoint, ({ request }) => {
      const query = new URL(request.url).searchParams
      if (
        query.get('record_id') !== `eq.${decision.record_id}` ||
        query.get('id') !== `eq.${decision.id}`
      )
        return HttpResponse.json([])

      return HttpResponse.json([
        { ...decision, decided_at: '2026-12-21T20:00:00Z' },
      ])
    }),
  )

  const saved = await createDesignReviewStore(config).save(decision)

  expect(saved).toEqual({ ...decision, decided_at: '2026-12-21T20:00:00Z' })
})
