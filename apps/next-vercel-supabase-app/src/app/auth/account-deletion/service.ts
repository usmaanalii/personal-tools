import {
  type AccountDeletionCommand,
  AccountDeletionIntentParamsSchema,
  buildAccountDeletionRequest,
} from '@scratch-pages/api-contracts/account-deletion'
import type { NextResponse } from 'next/server'
import { z } from 'zod'
import { type AuthCookies, getAuthConfiguration } from '../provider'
import { readSession } from '../session'
import { accessCookie, sessionCookieOptions } from '../session-cookies'

export const deletionIntent = AccountDeletionIntentParamsSchema.shape.id
const proofCookie = 'next-lab-deletion'
const proofState = z.object({
  intent: deletionIntent,
  accountId: z.string().min(1),
})

export const deletionCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('begin') }),
  z.strictObject({ action: z.literal('cancel'), intent: deletionIntent }),
  z.strictObject({ action: z.literal('confirm'), intent: deletionIntent }),
])

export function isDeletionEnabled() {
  const { ACCOUNT_DELETION_ENABLED: enabled } = process.env
  return enabled === 'true'
}

export async function authenticateDeletion(cookies: AuthCookies) {
  const config = getAuthConfiguration()
  const token = cookies.get(accessCookie)?.value
  if (!config.success || !token) return undefined

  const signal = AbortSignal.timeout(30_000)
  const session = await readSession(cookies, signal)
  if (session.status !== 'authenticated') return undefined

  return {
    accountId: session.identity.id,
    request(command: AccountDeletionCommand) {
      const { path, body } = buildAccountDeletionRequest(command)
      const headers = new Headers({
        apikey: config.data.key,
        authorization: `Bearer ${token}`,
      })
      if (body !== undefined) headers.set('content-type', 'application/json')

      return fetch(new URL(path, config.data.url), {
        method: 'POST',
        headers,
        ...(body === undefined ? {} : { body }),
        cache: 'no-store',
        signal,
        redirect: 'error',
      })
    },
  }
}

export function readDeletionProof(cookies: AuthCookies, accountId: string) {
  const cookie = cookies.get(proofCookie)?.value
  if (!cookie) return undefined

  try {
    const proof = proofState.safeParse(JSON.parse(cookie))
    if (proof.success && proof.data.accountId === accountId) {
      return proof.data.intent
    }
  } catch {
    return undefined
  }
  return undefined
}

export function writeDeletionProof(
  response: NextResponse,
  origin: string,
  proof: z.infer<typeof proofState>,
) {
  response.cookies.set(proofCookie, JSON.stringify(proof), {
    ...sessionCookieOptions(origin),
    maxAge: 600,
  })
}

export function clearDeletionProof(response: NextResponse, origin: string) {
  response.cookies.set(proofCookie, '', {
    ...sessionCookieOptions(origin),
    maxAge: 0,
  })
}
