import { type NextRequest, NextResponse } from 'next/server'
import {
  type DeletionVerificationFailure,
  readDeletionVerification,
  VerifyAccountDeletionSchema,
} from '@scratch-pages/api-contracts/account-deletion'
import { getAuthOrigin } from '../../provider'
import {
  authenticateDeletion,
  deletionIntent,
  isDeletionEnabled,
  writeDeletionProof,
} from '../service'

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
}

export async function GET(request: NextRequest) {
  const origin = getAuthOrigin()
  if (!origin) return new NextResponse(null, { status: 503, headers })
  if (!isDeletionEnabled()) {
    return new NextResponse(null, { status: 404, headers })
  }

  const failed = (reason: DeletionVerificationFailure) =>
    NextResponse.redirect(new URL(`/?deletion=${reason}#account`, origin), {
      status: 303,
      headers,
    })

  const query = request.nextUrl.searchParams
  const intent = deletionIntent.safeParse(query.get('deletion_intent'))
  const code = VerifyAccountDeletionSchema.safeParse({
    code: query.get('code'),
  })
  if (query.has('error') || !intent.success || !code.success)
    return failed('invalid')

  try {
    const auth = await authenticateDeletion(request.cookies)
    if (!auth) return failed('unavailable')

    const upstream = await auth.request({
      action: 'verify',
      intent: intent.data,
      code: code.data.code,
    })
    const result = await readDeletionVerification(upstream)

    if (result !== 'verified') return failed(result)

    const response = NextResponse.redirect(new URL('/profile', origin), {
      status: 303,
      headers,
    })
    writeDeletionProof(response, origin, {
      intent: intent.data,
      accountId: auth.accountId,
    })
    return response
  } catch {
    return failed('unavailable')
  }
}
