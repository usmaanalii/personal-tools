import { z } from 'zod'
import type { ZodOpenApiPathsObject } from 'zod-openapi'
import {
  mushafPageNumberSchema,
  mushafPageSchema,
} from '../../packages/api-contracts/src/quran-com-mushaf.ts'
import { apiError, jsonResponse } from './responses.mts'
import {
  mushafReadMethod,
  mushafReadPath,
} from '../../supabase/functions/quran-com-mushaf/read.ts'

const readAccess = {
  security: [],
  tags: ['Quran.com Mushaf'],
}
const errors = {
  403: { description: 'Origin rejected. Empty body.' },
  405: {
    ...apiError('Only GET is accepted. OPTIONS preflight is unsupported.'),
    headers: {
      Allow: {
        required: true,
        schema: { type: 'string', const: mushafReadMethod },
      },
    },
  },
  503: apiError('The retained page is unavailable.'),
}

export const mushafPaths = {
  [`/functions/v1/quran-com-mushaf${mushafReadPath}`]: {
    get: {
      ...readAccess,
      operationId: 'getMushafPage',
      summary: 'Read a numbered Mushaf page',
      description:
        'Requires an allowed Origin. Use a decimal page number without leading zeros. The response page number matches the request.',
      requestParams: { path: z.object({ page: mushafPageNumberSchema }) },
      responses: {
        200: jsonResponse('Mushaf page', mushafPageSchema),
        404: apiError('The requested page number is out of range or invalid.'),
        ...errors,
      },
    },
  },
} satisfies ZodOpenApiPathsObject
