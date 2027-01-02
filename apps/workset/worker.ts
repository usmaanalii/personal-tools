import { z } from 'zod'
import { validateRecords } from './backup.ts'
import type { ArchiveRecords } from './model.ts'

type Credentials = {
  WORKSET_SUPABASE_URL: string
  WORKSET_SUPABASE_KEY: string
  WORKSET_SYNC_SECRET: string
}

function configured(env: Partial<Credentials>): env is Credentials {
  return Boolean(
    env.WORKSET_SUPABASE_URL &&
      env.WORKSET_SUPABASE_KEY &&
      env.WORKSET_SYNC_SECRET,
  )
}

// Cloudflare Workers disable runtime code generation.
z.config({ jitless: true })
const revisionNumber = z.number().int().nonnegative()
const resultSchema = z.object({
  revision: revisionNumber,
  data: z.unknown().optional(),
})
const saveSchema = z.object({
  revision: revisionNumber,
  // A sync save replaces whole collections. Requiring the complete snapshot
  // here keeps partial uploads from clearing another device's settings.
  data: z.looseObject({
    workouts: z.array(z.unknown()),
    planState: z.object({
      templates: z.array(z.unknown()),
      blocks: z.array(z.unknown()),
    }),
    gyms: z.array(z.unknown()),
    machines: z.array(z.unknown()),
    familyOverrides: z.unknown(),
    importedSetups: z.unknown(),
    variantProfiles: z.unknown(),
    lastGymId: z.string(),
    sync: z.never().optional(),
  }),
})

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
}

function reject(status: number) {
  return new Response(null, { status, headers: privateHeaders })
}

async function rpc(request: Request, env: Credentials) {
  const save = request.method === 'PUT'
  if (!save && request.method !== 'GET') return reject(405)
  let args: { expected_revision: number; payload: ArchiveRecords } | undefined
  if (save) {
    if (request.headers.get('Origin') !== new URL(request.url).origin)
      return reject(403)
    const type = request.headers.get('Content-Type')?.split(';')[0]?.trim()
    if (type?.toLowerCase() !== 'application/json') return reject(415)
    try {
      const { revision, data } = saveSchema.parse(await request.json())
      args = { expected_revision: revision, payload: validateRecords(data) }
    } catch {
      return reject(400)
    }
  }

  const procedure = save ? 'prototype_workset__save' : 'prototype_workset__read'
  try {
    const endpoint = new URL(
      `/rest/v1/rpc/${procedure}`,
      env.WORKSET_SUPABASE_URL,
    )
    if (endpoint.protocol !== 'https:') return reject(503)
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        apikey: env.WORKSET_SUPABASE_KEY,
        'X-Workset-Key': env.WORKSET_SYNC_SECRET,
      },
      body: JSON.stringify(args ?? {}),
    })
    if (save && response.status === 409) return reject(409)
    if (!response.ok) return reject(502)
    const result = resultSchema.safeParse(await response.json())
    // A rejected database key can produce a successful HTTP response with
    // a null row. Never treat that as an empty archive.
    if (!result.success) return reject(502)
    const { revision, data } = result.data
    return Response.json(save ? { revision } : { revision, data }, {
      headers: privateHeaders,
    })
  } catch {
    return reject(502)
  }
}

// Only deploy with the Site's owner-only access policy. Sites authenticates
// visitors and supplies the identity header. Database credentials stay here.
export function createWorker(html: string) {
  return {
    async fetch(request: Request, env: Partial<Credentials> = {}) {
      if (!request.headers.get('oai-authenticated-user-id')?.trim())
        return reject(401)
      const sync = configured(env)
      const { pathname } = new URL(request.url)
      if (pathname === '/api/workset') {
        if (!sync) return reject(503)
        return rpc(request, env)
      }
      if (pathname !== '/' && pathname !== '/index.html') return reject(404)
      if (request.method !== 'GET' && request.method !== 'HEAD')
        return reject(405)
      const page = sync
        ? html.replace(
            '</head>',
            '<meta name="workset-sync" content="enabled"></head>',
          )
        : html
      return new Response(request.method === 'HEAD' ? null : page, {
        headers: {
          ...privateHeaders,
          'Content-Type': 'text/html; charset=utf-8',
        },
      })
    },
  }
}
