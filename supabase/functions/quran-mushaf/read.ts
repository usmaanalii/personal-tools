import { z } from 'zod'
import { buildApiErrorResponse } from '../../../packages/api-contracts/src/error.ts'
import { pageOneSchema } from '../../../packages/api-contracts/src/quran-mushaf.ts'

type Config = {
  readonly databaseUrl: string
  readonly serviceKey: string
  readonly origins: readonly string[]
}

const publication = z.object({
  page: pageOneSchema,
  last_synced_at: z.iso.datetime({ offset: true }),
})
const freshnessWindowMs = 7 * 24 * 60 * 60 * 1000

export function createMushafReadHandler(config: Config) {
  const store = new URL('/rest/v1/quran_mushaf_page_one', config.databaseUrl)
  store.searchParams.set('singleton', 'eq.true')
  store.searchParams.set('select', 'last_synced_at,page:retained->page')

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

    if (
      !/^(?:\/functions\/v1)?\/quran-mushaf\/page-1$/.test(
        new URL(request.url).pathname,
      )
    ) {
      return buildApiErrorResponse('Mushaf page not found.', {
        status: 404,
        headers,
      })
    }

    if (request.method !== 'GET') {
      return buildApiErrorResponse('Method not allowed.', {
        status: 405,
        headers: { ...headers, Allow: 'GET' },
      })
    }

    try {
      const response = await fetch(store, {
        headers: {
          apikey: config.serviceKey,
          Accept: 'application/vnd.pgrst.object+json',
        },
        redirect: 'error',
      })

      if (!response.ok) {
        throw new Error('Could not read the Mushaf page 1 publication')
      }

      const { page, last_synced_at } = publication.parse(await response.json())

      if (Date.now() - Date.parse(last_synced_at) >= freshnessWindowMs) {
        throw new Error('Mushaf page 1 is overdue for sync')
      }

      return Response.json(page, { headers })
    } catch {
      return buildApiErrorResponse('Mushaf page 1 is unavailable.', {
        status: 503,
        headers,
      })
    }
  }
}
