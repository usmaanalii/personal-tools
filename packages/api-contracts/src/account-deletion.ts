import * as z from 'zod'

export const accountDeletionFunction = 'account-deletion'
export const accountDeletionIntentsPath = '/v1/intents'
const accountDeletionEndpointPath = `/functions/v1/${accountDeletionFunction}`

export const BeginAccountDeletionSchema = z.strictObject({
  app: z.enum(['prototype', 'next']),
})

export const AccountDeletionSentSchema = z.strictObject({
  status: z.literal('sent'),
  intent: z.uuid(),
})

export const AccountDeletionIntentParamsSchema = z.strictObject({
  id: z.uuid(),
})

export const VerifyAccountDeletionSchema = z.strictObject({
  code: z.string().min(1).max(512),
})

export const AccountDeletionVerifiedSchema = z.strictObject({
  status: z.literal('verified'),
})

export type DeletionVerificationFailure =
  | 'invalid'
  | 'rate-limited'
  | 'unavailable'

export async function readDeletionVerification(
  response: Response,
): Promise<'verified' | DeletionVerificationFailure> {
  if (response.status === 409) return 'invalid'
  if (response.status === 429) return 'rate-limited'
  if (response.status !== 200) return 'unavailable'

  const body: unknown = await response.json().catch(() => undefined)

  return AccountDeletionVerifiedSchema.safeParse(body).success
    ? 'verified'
    : 'unavailable'
}

export const AccountDeletionCancelledSchema = z.strictObject({
  status: z.literal('cancelled'),
})

export const AccountDeletionPendingSchema = z.strictObject({
  status: z.literal('pending'),
})

export type AccountDeletionCommand =
  | ({ readonly action: 'begin' } & z.infer<typeof BeginAccountDeletionSchema>)
  | ({ readonly action: 'verify'; readonly intent: string } & z.infer<
      typeof VerifyAccountDeletionSchema
    >)
  | { readonly action: 'cancel' | 'confirm'; readonly intent: string }

export function buildAccountDeletionRequest(command: AccountDeletionCommand) {
  if (command.action === 'begin') {
    return {
      path: accountDeletionEndpointPath + accountDeletionIntentsPath,
      body: JSON.stringify({ app: command.app }),
    }
  }

  const { id } = AccountDeletionIntentParamsSchema.parse({ id: command.intent })

  return {
    path: `${accountDeletionEndpointPath}${accountDeletionIntentsPath}/${id}/${command.action}`,
    body:
      command.action === 'verify'
        ? JSON.stringify({ code: command.code })
        : undefined,
  }
}

const maxBodyBytes = 4096
const bodyTimeoutMs = 8_000

async function readDeletionBody(
  request: Request,
  limit: number,
  budget: AbortSignal,
) {
  const signal = AbortSignal.any([request.signal, budget])
  const reader = request.body?.getReader()
  if (!reader) return ''

  const cancel = () => {
    void reader.cancel().catch(() => {})
  }
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''

  signal.addEventListener('abort', cancel, { once: true })
  try {
    while (true) {
      signal.throwIfAborted()
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      if (done) return text + decoder.decode()

      size += value.byteLength
      if (size > limit) {
        cancel()
        return undefined
      }

      text += decoder.decode(value, { stream: true })
    }
  } catch {
    cancel()
    return undefined
  } finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

export async function readAccountDeletionJson(
  request: Request,
  budget = AbortSignal.timeout(bodyTimeoutMs),
): Promise<unknown> {
  const text = await readDeletionBody(request, maxBodyBytes, budget)
  if (!text) return undefined

  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export async function hasEmptyAccountDeletionBody(
  request: Request,
  budget = AbortSignal.timeout(bodyTimeoutMs),
) {
  return (await readDeletionBody(request, 0, budget)) === ''
}
