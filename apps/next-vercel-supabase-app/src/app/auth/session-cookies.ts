import type { NextResponse } from 'next/server'
import { z } from 'zod'

export const accessCookie = 'next-lab-access'
export const refreshCookie = 'next-lab-refresh'

const refreshMaxAgeSeconds = 30 * 24 * 60 * 60
const sessionTokens = z.object({
  access_token: z.string().regex(/^[\w.~-]{1,3800}$/),
  refresh_token: z.string().regex(/^[\w.~-]{1,3800}$/),
  expires_in: z.number().int().positive(),
})

export function sessionCookieOptions(origin: string) {
  return {
    httpOnly: true,
    secure: new URL(origin).protocol === 'https:',
    path: '/',
    sameSite: 'lax',
  } as const
}

export function writeSessionCookies(
  response: NextResponse,
  origin: string,
  session: unknown,
) {
  const result = sessionTokens.safeParse(session)
  if (!result.success) return false

  const options = sessionCookieOptions(origin)
  response.cookies.set(accessCookie, result.data.access_token, {
    ...options,
    maxAge: result.data.expires_in,
  })
  response.cookies.set(refreshCookie, result.data.refresh_token, {
    ...options,
    maxAge: refreshMaxAgeSeconds,
  })

  return true
}

export function clearSessionCookies(response: NextResponse, origin: string) {
  const options = { ...sessionCookieOptions(origin), maxAge: 0 }

  response.cookies.set(accessCookie, '', options)
  response.cookies.set(refreshCookie, '', options)
}
