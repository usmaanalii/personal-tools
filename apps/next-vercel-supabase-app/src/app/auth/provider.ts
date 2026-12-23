import { AuthClient } from '@supabase/auth-js'
import type { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const storageKey = 'next-lab-auth'
const verifierKey = `${storageKey}-code-verifier`
const verifierCookie = 'next-lab-pkce'

function writeVerifier(
  response: NextResponse,
  origin: string,
  value: string,
  maxAgeSeconds: number,
) {
  response.cookies.set(verifierCookie, value, {
    httpOnly: true,
    secure: new URL(origin).protocol === 'https:',
    sameSite: 'lax',
    path: '/auth',
    maxAge: maxAgeSeconds,
  })
}

export function clearVerifier(response: NextResponse, origin: string) {
  writeVerifier(response, origin, '', 0)
}

const configuration = z.object({
  origin: z.url(),
  url: z.url(),
  key: z.string().startsWith('sb_publishable_'),
})

export function getAuthOrigin() {
  const { AUTH_ORIGIN: configuredOrigin } = process.env
  if (!configuredOrigin || !URL.canParse(configuredOrigin)) return undefined

  const url = new URL(configuredOrigin)
  const loopback = ['localhost', '127.0.0.1'].includes(url.hostname)

  if (url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) {
    return url.origin
  }

  return undefined
}

export type AuthCookies = Pick<NextRequest['cookies'], 'get'>

export function getAuthConfiguration() {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env

  return configuration.safeParse({ origin: getAuthOrigin(), url, key })
}

export function isAuthConfigured() {
  return getAuthConfiguration().success
}

export function createProvider(
  cookies: AuthCookies,
  response?: NextResponse,
  signal?: AbortSignal,
) {
  const settings = getAuthConfiguration()
  if (!settings.success) return undefined

  return new AuthClient({
    url: new URL('/auth/v1', settings.data.url).href,
    headers: { apikey: settings.data.key },
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        cache: 'no-store',
        ...(signal && {
          signal: init?.signal
            ? AbortSignal.any([init.signal, signal])
            : signal,
        }),
      }),
    storageKey,
    flowType: 'pkce',
    autoRefreshToken: false,
    detectSessionInUrl: false,
    skipAutoInitialize: true,
    storage: {
      // Exact callback allowlists use the SDK's default single verifier key.
      getItem: (name) =>
        name === verifierKey
          ? (cookies.get(verifierCookie)?.value ?? null)
          : null,
      setItem(name, value) {
        if (response && name === verifierKey) {
          writeVerifier(response, settings.data.origin, value, 600)
        }
      },
      removeItem(name) {
        if (response && name === verifierKey) {
          clearVerifier(response, settings.data.origin)
        }
      },
    },
  })
}
