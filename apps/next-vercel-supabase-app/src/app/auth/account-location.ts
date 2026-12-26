import type { NextRequest, NextResponse } from 'next/server'

const returnCookie = 'next-lab-sign-in-return'

export function getAccountReturn(value: unknown) {
  if (value === '/profile' || value === '/') return value
  return undefined
}

export function getSignInHref(returnTo: ReturnType<typeof getAccountReturn>) {
  return returnTo === '/profile' ? '/sign-in?returnTo=%2Fprofile' : '/sign-in'
}

export function getSignInError(value: unknown) {
  if (value === 'denied' || value === 'failed' || value === 'link-expired')
    return value
  return undefined
}

function writeReturn(
  response: NextResponse,
  origin: string,
  destination: ReturnType<typeof getAccountReturn>,
) {
  response.cookies.set(returnCookie, destination ?? '', {
    httpOnly: true,
    secure: new URL(origin).protocol === 'https:',
    sameSite: 'lax',
    path: '/auth',
    maxAge: destination ? 600 : 0,
  })
}

export function rememberSignInReturn(
  request: NextRequest,
  response: NextResponse,
  origin: string,
) {
  const target = request.nextUrl.searchParams.get('returnTo')

  if (target === null && !request.cookies.has(returnCookie)) return

  const destination =
    target === null ? undefined : (getAccountReturn(target) ?? '/')

  writeReturn(response, origin, destination)
}

export function takeSignInReturn(
  request: NextRequest,
  response: NextResponse,
  origin: string,
) {
  const cookie = request.cookies.get(returnCookie)
  if (!cookie) return undefined

  writeReturn(response, origin, undefined)
  return getAccountReturn(cookie.value) ?? '/'
}
