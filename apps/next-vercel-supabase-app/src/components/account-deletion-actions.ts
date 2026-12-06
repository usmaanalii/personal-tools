import type { AccountDeletion } from '@scratch-pages/ui'
import { z } from 'zod'

const sent = z.object({ status: z.literal('sent'), intent: z.uuid() })

function submit(action: 'begin' | 'confirm' | 'cancel', intent?: string) {
  return fetch('/auth/account-deletion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, intent }),
  })
}

export const accountDeletionActions: AccountDeletion = {
  async begin() {
    const response = await submit('begin')
    if (response.status === 429) return { status: 'rate-limited' }
    if (response.status !== 201) throw new Error('Could not send verification')
    return sent.parse(await response.json())
  },
  async confirm(intent) {
    const response = await submit('confirm', intent)
    if (response.status === 204) return 'deleted'
    if (response.status === 202) return 'pending'
    if (response.status === 409 || response.status === 401) return 'invalid'
    throw new Error('Could not confirm deletion')
  },
  async cancel(intent) {
    const response = await submit('cancel', intent)
    if (response.status === 200) return 'cancelled'
    if (response.status === 202) return 'pending'
    if (response.status === 409 || response.status === 401) return 'invalid'
    throw new Error('Could not cancel deletion')
  },
}
