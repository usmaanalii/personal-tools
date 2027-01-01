import type { ZodOpenApiPathsObject } from 'zod-openapi'
import { researchPath } from '../../supabase/functions/prototype-hifz-research/route.ts'
import { accountDeletionPaths } from './account-deletion.mts'
import { learnedWordPaths } from './vocabulary-learning.mts'

export const signedInPaths = {
  [`/functions/v1${researchPath}`]: {
    post: {
      operationId: 'hifzResearch',
      summary:
        'List pending words or submit an unchecked explanation through MCP',
      security: [{ researchBearer: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['jsonrpc', 'method'],
              properties: {
                jsonrpc: { const: '2.0' },
                method: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'MCP result or error',
          content: {
            'text/event-stream': { schema: { type: 'string' } },
            'application/json': { schema: { type: 'object' } },
          },
        },
        202: { description: 'Notification accepted' },
        401: { description: 'Invalid bearer' },
        403: { description: 'Disconnected or browser request' },
        503: { description: 'Queue unavailable' },
        default: { description: 'MCP protocol error' },
      },
    },
  },
  ...learnedWordPaths,
  ...accountDeletionPaths,
} satisfies ZodOpenApiPathsObject
