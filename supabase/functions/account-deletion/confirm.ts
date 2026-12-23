import type { AccountDeletionSession } from './handler.ts'

type Options = {
  readonly supabaseUrl: string
  readonly serviceRoleKey: string
  readonly claim: (
    session: AccountDeletionSession,
    intent: string,
    signal?: AbortSignal,
  ) => Promise<'claimed' | 'invalid_intent' | 'pending'>
  readonly reconcile: (
    session: AccountDeletionSession,
    intent: string,
    providerRejected: boolean,
  ) => Promise<'deleted' | 'invalid_intent' | 'pending'>
}

export function confirmAccountDeletion({
  supabaseUrl,
  serviceRoleKey,
  claim,
  reconcile,
}: Options) {
  return async (
    session: AccountDeletionSession,
    intent: string,
    signal?: AbortSignal,
  ) => {
    const result = await claim(session, intent, signal)
    if (result !== 'claimed') return result

    const response = await fetch(
      new URL(`/auth/v1/admin/users/${session.accountId}`, supabaseUrl),
      {
        method: 'DELETE',
        headers: {
          apikey: serviceRoleKey,
          authorization: `Bearer ${serviceRoleKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ should_soft_delete: false }),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      },
    ).catch(() => undefined)
    if (response?.status === 200 || response?.status === 204) return 'deleted'

    // Auth rejects these before dispatching the delete. All other failures may have committed.
    const providerRejected =
      response?.status === 401 || response?.status === 403
    return reconcile(session, intent, providerRejected).catch(
      (): 'pending' => 'pending',
    )
  }
}
