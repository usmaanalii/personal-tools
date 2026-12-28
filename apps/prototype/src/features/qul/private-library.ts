import { z } from 'zod'
import { getSupabaseConfig } from '../../app/supabase-config'
import type { ReaderAuth } from '../../app/reader-account'

const entry = z.tuple([
  z.number().int().nonnegative(),
  z.number().int().nonnegative(),
  z.number().int().positive(),
])

function inflate(response: Response) {
  if (!response.body) throw new Error('Missing QUL data')

  return new Response(
    response.body.pipeThrough(new DecompressionStream('gzip')),
  )
}

export function createPrivateLibrary(
  accountId: string,
  getToken: NonNullable<ReaderAuth['getAccountAccessToken']>,
) {
  const config = getSupabaseConfig()
  let index: Record<string, unknown> | undefined

  async function download(name: string, signal: AbortSignal, range?: string) {
    if (!config) throw new Error('Private library unavailable')

    const token = await getToken(accountId)
    const url = new URL(
      `/storage/v1/object/authenticated/qul-resource-browser-private/${encodeURIComponent(accountId)}/v1/${name}`,
      config.supabaseUrl,
    )
    const response = await fetch(url, {
      signal,
      cache: 'no-store',
      redirect: 'error',
      headers: {
        apikey: config.supabasePublishableKey,
        Authorization: `Bearer ${token}`,
        ...(range && { Range: range }),
      },
    })

    if (!response.ok) throw new Error('Private library unavailable')

    return response
  }

  return async function read(path: string, signal: AbortSignal) {
    if (!index) {
      const response = await download('index.bin', signal)
      index = z
        .record(z.string(), z.unknown())
        .parse(await inflate(response).json())
    }

    const [part, start, length] = entry.parse(index[path])
    const data = await download(
      `part-${part}.bin`,
      signal,
      `bytes=${start}-${start + length - 1}`,
    )

    const bytes = await data.arrayBuffer()
    const content =
      data.status === 206 ? bytes : bytes.slice(start, start + length)

    if (content.byteLength !== length) throw new Error('Incomplete QUL file')

    const response = new Response(content)

    return path.endsWith('.json') ? inflate(response) : response
  }
}

export type PrivateLibrary = ReturnType<typeof createPrivateLibrary>
