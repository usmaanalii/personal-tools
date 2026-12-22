import { z } from 'zod'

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
