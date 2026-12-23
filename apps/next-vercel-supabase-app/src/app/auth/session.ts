import { createAuthenticatedSession, type Session } from '@scratch-pages/auth'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { z } from 'zod'
import { type AuthCookies, createProvider } from './provider'
import { accessCookie } from './session-cookies'

const identity = z.object({
  id: z.string().min(1),
  email: z.email().optional(),
  is_anonymous: z.literal(false).optional(),
})

export async function readSession(
  cookies: AuthCookies,
  signal?: AbortSignal,
): Promise<Session> {
  const token = cookies.get(accessCookie)?.value
  if (!token) return { status: 'guest' }

  const provider = createProvider(cookies, undefined, signal)
  if (!provider) return { status: 'guest' }

  const { data, error } = await provider.getUser(token)
  signal?.throwIfAborted()
  const verified = identity.safeParse(data.user)
  if (error || !verified.success) return { status: 'guest' }

  return createAuthenticatedSession(verified.data)
}

export const getPageSession = cache(async () => readSession(await cookies()))
