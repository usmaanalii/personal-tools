import type { z } from 'zod'
import {
  AccountDeletionIntentParamsSchema,
  type AccountDeletionSentSchema,
  VerifyAccountDeletionSchema,
  BeginAccountDeletionSchema,
  hasEmptyAccountDeletionBody,
  readAccountDeletionJson,
} from '../../../packages/api-contracts/src/account-deletion.ts'
import {
  buildDeletionProblem,
  getDeletionPath,
  matchDeletionIntentRoute,
} from './http.ts'

export type AccountDeletionSession = {
  readonly accountId: string
  readonly sessionId: string
}

export type AccountDeletionApp = z.infer<
  typeof BeginAccountDeletionSchema
>['app']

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
    app: AccountDeletionApp,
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
async function parseDeletionCommand(
  request: Request,
  route: NonNullable<ReturnType<typeof matchDeletionIntentRoute>>,
  signal?: AbortSignal,
) {
  if (route.action === 'begin') {
    const body: unknown = await readAccountDeletionJson(request, signal)
    const { data } = BeginAccountDeletionSchema.safeParse(body)
    if (!data) return undefined

    return {
      action: 'begin',
      app: data.app,
    } as const
  }

  const { action, id } = route
  const intent = AccountDeletionIntentParamsSchema.safeParse({ id }).data
  if (!intent) return undefined

  if (action === 'cancel' || action === 'confirm') {
    if (!(await hasEmptyAccountDeletionBody(request, signal))) return undefined

    return { action, intent: intent.id } as const
  }

  const body: unknown = await readAccountDeletionJson(request, signal)
  const verification = VerifyAccountDeletionSchema.safeParse(body).data
  if (!verification) return undefined

  return { action, intent: intent.id, code: verification.code } as const
}

export async function accountDeletionHandler(
  request: Request,
  dependencies: Dependencies,
  signal?: AbortSignal,
): Promise<Response> {
  const path = getDeletionPath(request)
  const route = matchDeletionIntentRoute(path)
  if (!route) return buildDeletionProblem(404)

  if (request.method !== accountDeletionMethod) {
    return buildDeletionProblem(405, { allow: accountDeletionMethod })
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
    return buildDeletionProblem(503)
  }
  if (!session) {
    return buildDeletionProblem(401)
  }

  if (new URL(request.url).search) {
    return buildDeletionProblem(400)
  }

  const command = await parseDeletionCommand(request, route, signal)
  if (!command) {
    return buildDeletionProblem(400)
  }

  if (command.action === 'begin') {
    const result = await dependencies
      .begin?.(session, command.app)
      .catch(() => undefined)
    if (!result) return buildDeletionProblem(503)
    if (result.status === 'sent') return Response.json(result, { status: 201 })
    return buildDeletionProblem(result.status === 'rate_limited' ? 429 : 409)
  }

  if (command.action === 'verify') {
    const result = await dependencies
      .verify?.(session, command.intent, command.code)
      .catch(() => undefined)
    if (!result) return buildDeletionProblem(503)
    if (result === 'verified') return Response.json({ status: result })
    return buildDeletionProblem(result === 'rate_limited' ? 429 : 409)
  }

  if (command.action === 'cancel') {
    const result = await dependencies
      .cancel?.(session, command.intent)
      .catch(() => undefined)
    if (!result) return buildDeletionProblem(503)
    if (result === 'cancelled') return Response.json({ status: result })
    if (result === 'pending')
      return Response.json({ status: result }, { status: 202 })
    return buildDeletionProblem(409)
  }

  const result = await dependencies
    .confirm(session, command.intent)
    .catch((): 'unavailable' => 'unavailable')
  if (result === 'unavailable') {
    return buildDeletionProblem(503)
  }
  if (result === 'deleted') return new Response(null, { status: 204 })
  if (result === 'pending')
    return Response.json({ status: result }, { status: 202 })
  return buildDeletionProblem(409)
}
