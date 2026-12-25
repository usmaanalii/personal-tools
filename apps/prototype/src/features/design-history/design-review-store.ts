import type { Session } from '@supabase/auth-js'
import { z } from 'zod'
import { createSupabaseSessionClient } from '../../app/supabase-auth'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const decisionSchema = z.object({
  id: z.uuid(),
  record_id: slug,
  question_id: slug,
  answer_id: slug,
  answer_label: z.string(),
  rationale: z.string(),
  evidence_revisions: z.array(z.string().regex(/^[a-f0-9]{40}$/)),
  decided_at: z.iso.datetime({ offset: true }),
})

export type SavedDecision = z.infer<typeof decisionSchema>
export type DecisionInput = Omit<SavedDecision, 'decided_at'>
export type ReviewAccess = 'guest' | 'owner' | 'reader'

export type DesignReviewStore = {
  readonly load: (
    recordId: string,
    signal: AbortSignal,
  ) => Promise<readonly SavedDecision[]>
  readonly watchAccess: (listener: (access: ReviewAccess) => void) => () => void
  readonly save: (decision: DecisionInput) => Promise<SavedDecision>
}

export function createDesignReviewStore(
  config: Parameters<typeof createSupabaseSessionClient>[0],
): DesignReviewStore {
  const auth = createSupabaseSessionClient(config)
  const endpoint = new URL(
    '/rest/v1/design_history__decisions',
    config.supabaseUrl,
  )
  const headers = { apikey: config.supabasePublishableKey }

  async function readHistory(
    recordId: string,
    { id, signal }: { readonly id?: string; readonly signal?: AbortSignal },
  ) {
    const url = new URL(endpoint)
    url.searchParams.set('record_id', `eq.${recordId}`)
    url.searchParams.set('order', 'decided_at.desc,id.desc')
    if (id) url.searchParams.set('id', `eq.${id}`)

    const response = await fetch(url, { headers, signal: signal ?? null })

    if (!response.ok) throw new Error('Decision history unavailable.')

    return decisionSchema.array().parse(await response.json())
  }

  return {
    load(recordId, signal) {
      return readHistory(recordId, { signal })
    },
    watchAccess(listener) {
      const {
        data: { subscription },
      } = auth.onAuthStateChange((_event, session) => {
        listener(getReviewAccess(session))
      })

      return () => subscription.unsubscribe()
    },
    async save(decision) {
      const { data, error } = await auth.getSession()

      if (error || !data.session || getReviewAccess(data.session) !== 'owner')
        throw new Error('An owner session is required.')

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          ...headers,
          authorization: `Bearer ${data.session.access_token}`,
          'content-type': 'application/json',
          prefer: 'resolution=ignore-duplicates,return=minimal',
        },
        body: JSON.stringify(decision),
      })

      if (!response.ok) throw new Error('The decision could not be published.')

      const [saved] = await readHistory(decision.record_id, { id: decision.id })

      if (
        !saved ||
        saved.question_id !== decision.question_id ||
        saved.answer_id !== decision.answer_id ||
        saved.rationale !== decision.rationale
      )
        throw new Error('The decision receipt could not be verified.')

      return saved
    },
  }
}

function getReviewAccess(session: Session | null): ReviewAccess {
  if (!session) return 'guest'

  return session.user.app_metadata?.['design_review_owner'] === true
    ? 'owner'
    : 'reader'
}
