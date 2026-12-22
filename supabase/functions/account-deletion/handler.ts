import { z } from 'zod'
import {
  AccountDeletionIntentParamsSchema,
  type AccountDeletionSentSchema,
  VerifyAccountDeletionSchema,
  BeginAccountDeletionSchema,
} from '../../../packages/api-contracts/src/account-deletion.ts'
import { buildApiErrorResponse } from '../../../packages/api-contracts/src/error.ts'
import {
  buildDeletionProblem,
  getDeletionPath,
  isLegacyDeletionPath,
  matchDeletionIntentRoute,
} from './http.ts'

export type AccountDeletionSession = {
  readonly accountId: string
  readonly sessionId: string
}

type Dependencies = {
  readonly authenticate: (
    token: string,
  ) => Promise<AccountDeletionSession | undefined>
  readonly confirm: (
    session: AccountDeletionSession,
    intent: string,
  ) => Promise<'deleted' | 'invalid_intent' | 'pending'>
  readonly begin?: (
    session: AccountDeletionSession,
    app: 'playground' | 'next',
  ) => Promise<
    | Readonly<z.infer<typeof AccountDeletionSentSchema>>
    | { readonly status: 'invalid_intent' | 'rate_limited' }
  >
  readonly verify?: (
    session: AccountDeletionSession,
    intent: string,
    code: string,
  ) => Promise<'verified' | 'invalid_intent' | 'rate_limited'>
  readonly cancel?: (
    session: AccountDeletionSession,
    intent: string,
  ) => Promise<'cancelled' | 'invalid_intent' | 'pending'>
}

export const accountDeletionMethod = 'POST'
const intentId = AccountDeletionIntentParamsSchema.shape.id

export const accountDeletionRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('confirm'), intent: intentId }),
  z.strictObject({
    action: z.literal('begin'),
    app: z
      .enum(['prototype', 'playground', 'next'])
      .transform((app) => (app === 'prototype' ? 'playground' : app)),
  }),
  z.strictObject({
    action: z.literal('verify'),
    intent: intentId,
    ...VerifyAccountDeletionSchema.shape,
  }),
  z.strictObject({ action: z.literal('cancel'), intent: intentId }),
])

async function parseDeletionCommand(
  request: Request,
  route: ReturnType<typeof matchDeletionIntentRoute>,
) {
  if (!route) {
    const body: unknown = await request.json().catch(() => undefined)

    return accountDeletionRequestSchema.safeParse(body).data
  }

  if (route.action === 'begin') {
    const body: unknown = await request.json().catch(() => undefined)
    const { data } = BeginAccountDeletionSchema.safeParse(body)
    if (!data) return undefined

    return {
      action: 'begin',
      app: data.app === 'prototype' ? 'playground' : 'next',
    } as const
  }

  const { action, id } = route
  const intent = AccountDeletionIntentParamsSchema.safeParse({ id }).data
  if (!intent) return undefined

  if (action === 'cancel' || action === 'confirm') {
    if ((await request.text().catch(() => undefined)) !== '') return undefined

    return { action, intent: intent.id } as const
  }

  const body: unknown = await request.json().catch(() => undefined)
  const verification = VerifyAccountDeletionSchema.safeParse(body).data
  if (!verification) return undefined

  return { action, intent: intent.id, code: verification.code } as const
}

export async function accountDeletionHandler(
  request: Request,
  dependencies: Dependencies,
): Promise<Response> {
  const path = getDeletionPath(request)
  const legacy = isLegacyDeletionPath(path)
  const route = matchDeletionIntentRoute(path)
  if (!legacy && !route) return buildDeletionProblem(404)

  const errorResponse = (
    error: string,
    init: {
      status: Parameters<typeof buildDeletionProblem>[0]
      headers?: HeadersInit
    },
  ) =>
    legacy
      ? buildApiErrorResponse(error, init)
      : buildDeletionProblem(init.status, init.headers)

  if (request.method !== accountDeletionMethod) {
    return errorResponse('method_not_allowed', {
      status: 405,
      headers: { allow: accountDeletionMethod },
    })
  }

  const token = request.headers
    .get('authorization')
    ?.match(/^Bearer (\S+)$/i)?.[1]
  const session = token
    ? await dependencies
        .authenticate(token)
        .catch((): 'unavailable' => 'unavailable')
    : undefined
  if (session === 'unavailable') {
    return errorResponse('verification_unavailable', { status: 503 })
  }
  if (!session) {
    return errorResponse('authentication_required', { status: 401 })
  }

  if (route && new URL(request.url).search) {
    return buildDeletionProblem(400)
  }

  const command = await parseDeletionCommand(request, route)
  if (!command) {
    return errorResponse('invalid_request', { status: 400 })
  }

  if (command.action === 'begin') {
    const result = await dependencies
      .begin?.(session, command.app)
      .catch(() => undefined)
    if (!result)
      return errorResponse('verification_unavailable', { status: 503 })
    if (result.status === 'sent') return Response.json(result, { status: 201 })
    return errorResponse(result.status, {
      status: result.status === 'rate_limited' ? 429 : 409,
    })
  }

  if (command.action === 'verify') {
    const result = await dependencies
      .verify?.(session, command.intent, command.code)
      .catch(() => undefined)
    if (!result)
      return errorResponse('verification_unavailable', { status: 503 })
    if (result === 'verified') return Response.json({ status: result })
    if (result === 'rate_limited' && route) return buildDeletionProblem(429)

    return errorResponse('invalid_intent', { status: 409 })
  }

  if (command.action === 'cancel') {
    const result = await dependencies
      .cancel?.(session, command.intent)
      .catch(() => undefined)
    if (!result)
      return errorResponse('confirmation_unavailable', { status: 503 })
    if (result === 'cancelled') return Response.json({ status: result })
    if (result === 'pending')
      return Response.json({ status: result }, { status: 202 })
    return errorResponse(result, { status: 409 })
  }

  const result = await dependencies
    .confirm(session, command.intent)
    .catch((): 'unavailable' => 'unavailable')
  if (result === 'unavailable') {
    return errorResponse('confirmation_unavailable', { status: 503 })
  }
  if (result === 'deleted') return new Response(null, { status: 204 })
  if (result === 'pending')
    return Response.json({ status: result }, { status: 202 })
  return errorResponse(result, { status: 409 })
}
