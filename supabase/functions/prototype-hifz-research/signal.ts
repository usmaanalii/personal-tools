import { createHash } from 'node:crypto'
import { z } from 'zod'

export const deliverySettings = z.object({
  origin: z.url(),
  from: z.email(),
  to: z.email(),
  sender: z.string().min(1),
  anon: z.string().min(1),
})

export async function notify(
  request: Request,
  url: string,
  owner: string,
  settings: z.infer<typeof deliverySettings>,
) {
  const { origin, from, to, sender, anon } = settings

  if (request.headers.get('origin') !== origin)
    return new Response(null, { status: 403 })

  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST',
  }
  const respond = (status: number) => new Response(null, { status, headers })

  if (request.method === 'OPTIONS') return respond(204)
  if (request.method !== 'POST') return respond(405)

  try {
    const authorization = request.headers.get('authorization') ?? ''
    const options = {
      headers: { authorization, apikey: anon },
      signal: AbortSignal.timeout(8000),
      redirect: 'error' as const,
    }
    const account = await fetch(new URL('/auth/v1/user', url), options)
    const user = z.object({ id: z.literal(owner) })

    if (!account.ok || !user.safeParse(await account.json()).success)
      return respond(403)

    const target = new URL('/rest/v1/prototype_hifz__research', url)
    target.search = new URLSearchParams({
      select: 'job,prototype_hifz__workers!inner(user_id)',
      user_id: `eq.${owner}`,
      suggestion: 'is.null',
      deadline: `gt.${new Date().toISOString()}`,
      order: 'deadline.desc,job.desc',
      limit: '1',
    }).toString()
    const pending = await fetch(target, options)

    if (!pending.ok) return respond(503)

    const [latest] = z
      .array(z.object({ job: z.uuid() }))
      .parse(await pending.json())

    if (!latest) return respond(204)

    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      signal: options.signal,
      headers: {
        Authorization: `Bearer ${sender}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': createHash('sha256')
          .update(latest.job)
          .digest('hex'),
      },
      body: JSON.stringify({
        from,
        to,
        subject: 'Hifz research ready',
        text: 'Check the private queue.',
      }),
    })

    return respond(sent.ok ? 204 : 503)
  } catch {
    return respond(503)
  }
}
