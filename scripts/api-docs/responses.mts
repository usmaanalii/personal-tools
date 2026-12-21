import type { z } from 'zod'
import { createSchema, type ZodOpenApiResponseObject } from 'zod-openapi'
import { ApiErrorSchema } from '../../packages/api-contracts/src/error.ts'

export function jsonResponse(
  description: string,
  schema: z.ZodType,
  example?: unknown,
): ZodOpenApiResponseObject {
  // Input mode preserves additive fields accepted by independent clients.
  const { schema: wireSchema } = createSchema(schema, {
    io: 'input',
    openapiVersion: '3.1.0',
  })

  return {
    description,
    content: { 'application/json': { schema: wireSchema, example } },
  }
}

export function apiError(description: string): ZodOpenApiResponseObject {
  return jsonResponse(description, ApiErrorSchema)
}
