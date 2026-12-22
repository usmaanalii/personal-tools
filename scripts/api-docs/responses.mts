import type { z } from 'zod'
import { createSchema, type ZodOpenApiResponseObject } from 'zod-openapi'
import {
  ApiErrorSchema,
  ProblemDetailsSchema,
} from '../../packages/api-contracts/src/error.ts'

export function jsonResponse(
  description: string,
  schema: z.ZodType,
  example?: unknown,
  mediaType = 'application/json',
): ZodOpenApiResponseObject {
  // Input mode preserves additive fields accepted by independent clients.
  const { schema: wireSchema } = createSchema(schema, {
    io: 'input',
    openapiVersion: '3.1.0',
  })

  return {
    description,
    content: { [mediaType]: { schema: wireSchema, example } },
  }
}

export function problemResponse(description: string): ZodOpenApiResponseObject {
  return jsonResponse(
    description,
    ProblemDetailsSchema,
    undefined,
    'application/problem+json',
  )
}

export function apiError(description: string): ZodOpenApiResponseObject {
  return jsonResponse(description, ApiErrorSchema)
}
