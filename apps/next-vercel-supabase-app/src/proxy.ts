import { type NextRequest, NextResponse } from 'next/server'
import { createProvider, getAuthOrigin } from './app/auth/provider'
import {
  accessCookie,
  refreshCookie,
  writeSessionCookies,
} from './app/auth/session-cookies'

export async function proxy(request: NextRequest) {
  const response = NextResponse.next()
  response.headers.set('cache-control', 'private, no-store')

  const token = request.cookies.get(refreshCookie)?.value
  const origin = getAuthOrigin()
  if (!origin || !token || request.cookies.has(accessCookie)) return response

  const provider = createProvider(request.cookies)
  if (!provider) return response

  const { data, error } = await provider.refreshSession({
    refresh_token: token,
  })
  if (error || !writeSessionCookies(response, origin, data.session))
    return response

  const rotatedCookies = response.cookies.getAll()
  rotatedCookies.forEach((cookie) => {
    request.cookies.set(cookie.name, cookie.value)
  })
  const forwarded = NextResponse.next({ request: { headers: request.headers } })
  rotatedCookies.forEach((cookie) => {
    forwarded.cookies.set(cookie)
  })
  forwarded.headers.set('cache-control', 'private, no-store')
  return forwarded
}

export const config = {
  matcher: ['/', '/profile', '/sign-in', '/auth/account-deletion/callback'],
}
