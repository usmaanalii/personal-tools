import * as z from 'zod'

export const ApiErrorSchema = z.object({ error: z.string().min(1) })
export type ApiError = z.infer<typeof ApiErrorSchema>

export const ProblemDetailsSchema = z.object({
  type: z.literal('about:blank'),
  title: z.string().min(1),
  status: z.number().int().min(400).max(599),
  code: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
  detail: z.string().min(1),
})

export function buildProblemResponse(
  problem: Pick<
    z.infer<typeof ProblemDetailsSchema>,
    'title' | 'status' | 'code' | 'detail'
  >,
  headers: HeadersInit,
) {
  const responseHeaders = new Headers(headers)
  responseHeaders.set('Content-Type', 'application/problem+json')

  return Response.json(
    ProblemDetailsSchema.parse({ ...problem, type: 'about:blank' }),
    { status: problem.status, headers: responseHeaders },
  )
}

export function buildApiErrorResponse(
  error: string,
  init: ResponseInit & { status: number },
): Response {
  return Response.json(ApiErrorSchema.parse({ error }), init)
}
