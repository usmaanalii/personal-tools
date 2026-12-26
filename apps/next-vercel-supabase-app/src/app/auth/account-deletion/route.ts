import { type NextRequest, NextResponse } from 'next/server'
import {
  AccountDeletionCancelledSchema,
  AccountDeletionPendingSchema,
  AccountDeletionSentSchema,
  readAccountDeletionJson,
} from '@scratch-pages/api-contracts/account-deletion'
import { getAuthOrigin } from '../provider'
import { clearSessionCookies } from '../session-cookies'
import {
  authenticateDeletion,
  clearDeletionProof,
  deletionCommand,
  isDeletionEnabled,
} from './service'

const headers = { 'Cache-Control': 'private, no-store' }

function empty(status: number) {
  return new NextResponse(null, { status, headers })
}

export async function POST(request: NextRequest) {
  const origin = getAuthOrigin()
  if (!origin || request.headers.get('origin') !== origin) return empty(403)
  if (!isDeletionEnabled()) return empty(404)

  const command = deletionCommand.safeParse(
    await readAccountDeletionJson(request),
  )
  if (!command.success) return empty(400)

  try {
    const auth = await authenticateDeletion(request.cookies)
    if (!auth) return empty(401)

    const { data } = command
    const upstream = await auth.request(
      data.action === 'begin' ? { action: 'begin', app: 'next' } : data,
    )

    if (upstream.status === 401) return empty(401)
    if (upstream.status === 429 && data.action === 'begin') return empty(429)
    if (upstream.status === 409 && data.action === 'begin') return empty(409)

    if (upstream.status === 409) {
      const response = empty(409)
      clearDeletionProof(response, origin)

      return response
    }

    if (data.action === 'confirm' && upstream.status === 204) {
      const response = empty(204)
      clearSessionCookies(response, origin)
      clearDeletionProof(response, origin)
      return response
    }

    if (data.action !== 'begin' && upstream.status === 202) {
      const body = AccountDeletionPendingSchema.parse(await upstream.json())
      return NextResponse.json(body, { status: 202, headers })
    }

    if (data.action === 'cancel' && upstream.status === 200) {
      const body = AccountDeletionCancelledSchema.parse(await upstream.json())
      const response = NextResponse.json(body, { headers })
      clearDeletionProof(response, origin)
      return response
    }

    if (data.action === 'begin' && upstream.status === 201) {
      const body = AccountDeletionSentSchema.parse(await upstream.json())
      const response = NextResponse.json(body, { status: 201, headers })
      clearDeletionProof(response, origin)
      return response
    }

    return empty(502)
  } catch {
    return empty(502)
  }
}
