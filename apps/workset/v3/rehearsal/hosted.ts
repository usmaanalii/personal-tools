import { z } from 'zod'
import { getDigest } from '../digest.ts'
import { createStagingSync } from './site.ts'

z.config({ jitless: true })

type QaBindings = {
  WORKSET_QA_KEY?: string
  WORKSET_QA_VALIDATOR?: string
}

type SiteBindings = QaBindings & {
  WORKSET_QA_OWNER?: string
  WORKSET_QA_SITE_KEY?: string
}

export function syncQaPreview(
  request: Request,
  env: QaBindings & { VERCEL_ENV?: string; WORKSET_QA_TOKEN?: string },
) {
  if (env.VERCEL_ENV !== 'preview') return new Response(null, { status: 404 })

  const {
    WORKSET_QA_KEY: apikey,
    WORKSET_QA_VALIDATOR: validator,
    WORKSET_QA_TOKEN: token,
  } = env

  if (!apikey || !validator || !token)
    return new Response(null, { status: 503 })

  const headers = new Headers(request.headers)
  headers.set('Authorization', 'Bearer ' + token)

  return createStagingSync({ target: 'qa', apikey, validator })(
    new Request(request, { headers }),
  )
}

function siteSync(request: Request, owner: string, env: SiteBindings) {
  const {
    WORKSET_QA_KEY: apikey,
    WORKSET_QA_VALIDATOR: validator,
    WORKSET_QA_SITE_KEY: key,
  } = env

  if (!apikey || !validator || !key) return new Response(null, { status: 503 })

  return createStagingSync({
    target: 'qa',
    apikey,
    validator,
    site: { owner, key },
  })(request)
}

function contentType(path: string) {
  if (path.endsWith('.js')) return 'text/javascript'
  if (path.endsWith('.css')) return 'text/css'

  return 'text/html'
}

export function createQaSite(files: Readonly<Record<string, string>>) {
  return {
    async fetch(request: Request, env: SiteBindings) {
      const user = request.headers.get('oai-authenticated-user-id')?.trim()

      if (!user) return new Response(null, { status: 401 })
      const path = new URL(request.url).pathname
      const digest = await getDigest(user)

      if (path === '/workset/identity' && request.method === 'GET')
        return new Response(digest, {
          headers: { 'Cache-Control': 'private, no-store' },
        })

      if (digest !== env.WORKSET_QA_OWNER)
        return new Response(null, { status: 403 })

      if (path === '/api/rehearsal') return siteSync(request, user, env)

      const file = files[path]

      if (file === undefined) return new Response(null, { status: 404 })

      return new Response(file, {
        headers: {
          'Cache-Control': 'private, no-store',
          'Content-Type': contentType(path) + '; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    },
  }
}
