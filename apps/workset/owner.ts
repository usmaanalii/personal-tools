import { AuthClient } from '@supabase/auth-js'
import { z } from 'zod'
import type { SyncRequest } from './sync.ts'

export type OwnerAccess = {
  id: string
  seed: string | null
  request: SyncRequest
  signOut: () => Promise<void>
}

const sources = z
  .array(z.object({ seed_gzip_base64: z.string().nullable() }))
  .max(1)

async function decompress(value: string) {
  const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0))
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

// Authorization is enforced by Supabase RLS for each request. Opening the
// protected source first also prevents showing a cached log to a different user.
export function createOwnerClient(url: string, key: string) {
  const origin = new URL(url).origin
  const auth = new AuthClient({
    url: new URL('/auth/v1', origin).href,
    headers: { apikey: key },
    storageKey: 'workset-auth:' + origin,
    detectSessionInUrl: false,
  })
  async function signOut() {
    const { error } = await auth.signOut({ scope: 'local' })
    if (error) throw error
  }

  async function open(): Promise<OwnerAccess | 'signed-out' | 'denied'> {
    const { data, error } = await auth.getSession()
    if (error) throw error
    if (!data.session) return 'signed-out'
    const id = data.session.user.id
    async function send(path: string, init: RequestInit) {
      const { data, error } = await auth.getSession()
      if (error || !data.session || data.session.user.id !== id)
        throw new Error('Please sign in again.')
      return fetch(new URL('/rest/v1/' + path, origin), {
        ...init,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          apikey: key,
          Authorization: 'Bearer ' + data.session.access_token,
          'Content-Type': 'application/json',
        },
      })
    }
    const response = await send(
      'prototype_workset__sync?select=seed_gzip_base64',
      {
        signal: AbortSignal.timeout(30000),
      },
    )
    if (response.status === 401) return 'signed-out'
    if (!response.ok) throw new Error('Could not check access.')
    const [row] = sources.parse(await response.json())
    if (!row) return 'denied'
    const seed = row.seed_gzip_base64
      ? await decompress(row.seed_gzip_base64)
      : null
    auth.onAuthStateChange((_event, session) => {
      if (session?.user.id !== id) location.reload()
    })
    return {
      id,
      seed,
      signOut,
      request(payload, signal) {
        const rpc = payload
          ? 'prototype_workset__save'
          : 'prototype_workset__read'
        return send('rpc/' + rpc, {
          method: 'POST',
          signal,
          body: JSON.stringify(
            payload
              ? {
                  expected_revision: payload.revision,
                  payload: payload.data,
                }
              : {},
          ),
        })
      },
    }
  }
  return {
    open,
    signOut,
    async signIn(email: string, password: string) {
      const result = await auth.signInWithPassword({ email, password })
      if (result.error || !result.data.session)
        throw new Error('Sign-in failed.')
    },
  }
}
