import { type NextRequest, NextResponse } from 'next/server'
import { getSignInHref, takeSignInReturn } from '../account-location'
import { clearDeletionProof } from '../account-deletion/service'
import { clearVerifier, createProvider, getAuthOrigin } from '../provider'
import { writeSessionCookies } from '../session-cookies'

export async function GET(request: NextRequest) {
  const origin = getAuthOrigin()
  const headers = {
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
  }
  if (!origin) return new NextResponse(null, { status: 503, headers })

  const query = request.nextUrl.searchParams
  const denied = query.get('error') === 'access_denied'
  const expired = query.get('error_code') === 'otp_expired'
  const response = new NextResponse(null, { status: 303, headers })
  const returnTo = query.has('deletion_intent')
    ? undefined
    : takeSignInReturn(request, response, origin)
  const recovery = new URL(
    returnTo ? getSignInHref(returnTo) : '/#account',
    origin,
  )
  const failure = denied ? 'denied' : 'failed'
  recovery.searchParams.set('auth', expired ? 'link-expired' : failure)
  response.headers.set('location', recovery.href)
  if (query.has('deletion_intent')) return response
  if (query.has('error') || expired || !query.has('code')) {
    clearVerifier(response, origin)
    return response
  }
  const provider = createProvider(request.cookies, response)
  const code = query.get('code')
  if (!provider || !code) return response

  const { data, error } = await provider.exchangeCodeForSession(code)
  if (!error && writeSessionCookies(response, origin, data.session)) {
    clearDeletionProof(response, origin)
    response.headers.set(
      'location',
      new URL(returnTo ?? '/#account', origin).href,
    )
  }
  return response
}
