import { z } from 'zod'

export const ApiErrorSchema = z.object({ error: z.string().min(1) })
export type ApiError = z.infer<typeof ApiErrorSchema>

export function buildApiErrorResponse(
  error: string,
  init: ResponseInit & { status: number },
): Response {
  return Response.json(ApiErrorSchema.parse({ error }), init)
}
