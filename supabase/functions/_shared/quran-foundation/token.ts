import { z } from 'zod'

const ProviderTokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
})

export async function readProviderToken(response: Response) {
  const payload: unknown = await response.json()
  if (!response.ok) throw new Error('Token request failed.')

  const token = ProviderTokenSchema.parse(payload)

  return { value: token.access_token, expiresInSeconds: token.expires_in }
}
