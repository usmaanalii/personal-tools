import type { NextResponse } from 'next/server'
import { z } from 'zod'
import { type AuthCookies, getAuthConfiguration } from '../provider'
import { readSession } from '../session'
import { accessCookie, sessionCookieOptions } from '../session-cookies'

export const deletionIntent = z.uuid()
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

type Command =
  | Exclude<z.infer<typeof deletionCommand>, { action: 'begin' }>
  | { action: 'begin'; app: 'next' }
  | { action: 'verify'; intent: string; code: string }

export function isDeletionEnabled() {
  const { ACCOUNT_DELETION_ENABLED: enabled } = process.env
  return enabled === 'true'
}

export async function authenticateDeletion(cookies: AuthCookies) {
  const config = getAuthConfiguration()
  const token = cookies.get(accessCookie)?.value
  if (!config.success || !token) return undefined

  const session = await readSession(cookies)
  if (session.status !== 'authenticated') return undefined

  return {
    accountId: session.identity.id,
    request(command: Command) {
      return fetch(new URL('/functions/v1/account-deletion', config.data.url), {
        method: 'POST',
        headers: {
          apikey: config.data.key,
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(command),
        cache: 'no-store',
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
