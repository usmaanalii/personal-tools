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
