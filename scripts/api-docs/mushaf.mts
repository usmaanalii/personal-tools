import { z } from 'zod'
import type { ZodOpenApiPathsObject } from 'zod-openapi'
import {
  mushafPageNumberSchema,
  mushafPageSchema,
  pageOneSchema,
} from '../../packages/api-contracts/src/quran-com-mushaf.ts'
import { apiError, jsonResponse } from './responses.mts'

const readAccess = {
  security: [],
  tags: ['Quran.com Mushaf'],
}
const errors = {
  403: { description: 'Origin rejected. Empty body.' },
  503: apiError('The retained page is unavailable.'),
}

export const mushafPaths = {
  '/functions/v1/quran-com-mushaf/pages/{page}': {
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
  '/functions/v1/quran-com-mushaf/page-1': {
    get: {
      ...readAccess,
      operationId: 'getMushafPageOneLegacy',
      summary: 'Read the retained first page',
      deprecated: true,
      description:
        'Requires an allowed Origin. Use /pages/1 for the numbered page contract.',
      responses: {
        200: jsonResponse('First page', pageOneSchema),
        ...errors,
      },
    },
  },
} satisfies ZodOpenApiPathsObject
