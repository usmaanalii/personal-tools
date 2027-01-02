import { createSyncForwarder } from './validation.ts'

export function rehearse(
  request: Request,
  owner: string,
  forward: () => Promise<Response>,
) {
  const user = request.headers.get('oai-authenticated-user-id')
  const origin = request.headers.get('Origin')

  if (!owner || owner !== user || origin !== new URL(request.url).origin)
    return new Response(null, { status: 403 })

  return forward()
}

export function createStagingSync(config: {
  apikey: string
  validator: string
  scenario: string
  site?: { owner: string; key: string }
}) {
  const forward = createSyncForwarder()

  return async function sync(request: Request) {
    const { origin, pathname } = new URL(request.url)

    if (pathname !== '/api/rehearsal')
      return new Response(null, { status: 404 })
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    if (request.headers.get('Origin') !== origin)
      return new Response(null, { status: 403 })

    const type = request.headers.get('Content-Type')?.split(';')[0]?.trim()

    if (type?.toLowerCase() !== 'application/json')
      return new Response(null, { status: 415 })

    const authorization = request.headers.get('Authorization')

    if (!config.site && !authorization?.startsWith('Bearer '))
      return new Response(null, { status: 401 })

    const headers = new Headers({
      apikey: config.apikey,
      'Content-Type': 'application/json',
      'X-Workset-Rehearsal': config.scenario,
      'X-Workset-Validator': config.validator,
    })

    if (config.site) headers.set('X-Workset-Key', config.site.key)
    else if (authorization) headers.set('Authorization', authorization)

    const send = async () =>
      forward(await request.text(), (body) =>
        fetch('http://127.0.0.1:54321/rest/v1/rpc/workset_rehearse', {
          method: 'POST',
          headers,
          body,
          redirect: 'error',
        }).catch(() => new Response(null, { status: 503 })),
      )

    const response = await (config.site
      ? rehearse(request, config.site.owner, send)
      : send())

    return new Response(response.ok ? response.body : null, {
      status: response.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
      },
    })
  }
}
