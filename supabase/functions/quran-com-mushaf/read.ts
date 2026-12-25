import { z } from 'zod'
import { createReadSignal } from '../_shared/read-deadline.ts'
import { buildApiErrorResponse } from '../../../packages/api-contracts/src/error.ts'
import {
  mushafPageNumberSchema,
  mushafPageSchema,
} from '../../../packages/api-contracts/src/quran-com-mushaf.ts'

type Config = {
  readonly databaseUrl: string
  readonly serviceKey: string
  readonly origins: readonly string[]
  readonly timeoutMs?: number
}

const publication = z.object({
  page: mushafPageSchema,
  last_synced_at: z.iso.datetime({ offset: true }),
})
const freshnessWindowMs = 7 * 24 * 60 * 60 * 1000

export const mushafReadMethod = 'GET'
const numberedPagePrefix = '/pages/'
export const mushafReadPath = `${numberedPagePrefix}{page}`
const numberedPageRoute = new RegExp(`^${numberedPagePrefix}([1-9]\\d*)$`)

export function createMushafReadHandler(config: Config) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('Origin') ?? ''

    if (!config.origins.includes(origin)) {
      return new Response(null, { status: 403, headers: { Vary: 'Origin' } })
    }

    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }

    const { pathname } = new URL(request.url)
    const route =
      /^\/(?:functions\/v1\/)?(?:quran-mushaf|quran-com-mushaf)(\/.*)$/.exec(
        pathname,
      )?.[1]
    const requestedPage = numberedPageRoute.exec(route ?? '')?.[1]
    const number = mushafPageNumberSchema.safeParse(Number(requestedPage)).data

    if (number === undefined) {
      return buildApiErrorResponse('Mushaf page not found.', {
        status: 404,
        headers,
      })
    }

    if (request.method !== mushafReadMethod) {
      return buildApiErrorResponse('Method not allowed.', {
        status: 405,
        headers: { ...headers, Allow: mushafReadMethod },
      })
    }

    const target = new URL(
      '/rest/v1/rpc/quran_mushaf_read_page',
      config.databaseUrl,
    )
    target.searchParams.set('page_number', String(number))

    try {
      const response = await fetch(target, {
        signal: createReadSignal(request.signal, config.timeoutMs),
        headers: {
          apikey: config.serviceKey,
          Accept: 'application/json',
        },
        redirect: 'error',
      })

      if (!response.ok) {
        throw new Error('Could not read the Mushaf publication')
      }

      const result: unknown = await response.json()
      const saved = publication.parse(result)

      if (saved.page.number !== number) {
        throw new Error('Unexpected Mushaf page identity')
      }

      if (Date.now() - Date.parse(saved.last_synced_at) >= freshnessWindowMs) {
        throw new Error('Mushaf edition is overdue for sync')
      }

      return Response.json(saved.page, { headers })
    } catch {
      return buildApiErrorResponse(`Mushaf page ${number} is unavailable.`, {
        status: 503,
        headers,
      })
    }
  }
}
