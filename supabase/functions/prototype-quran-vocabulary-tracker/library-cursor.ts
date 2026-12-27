import { z } from 'zod'
import { VocabularyArabicKeySchema } from '../../../packages/api-contracts/src/quran-vocabulary.ts'

export async function encodeLibraryCursor(
  ownerId: string,
  limit: number,
  key: string,
) {
  const input = new TextEncoder().encode(
    JSON.stringify(['learned-words-v1', ownerId, limit, key]),
  )
  const binding = new Uint8Array(await crypto.subtle.digest('SHA-256', input))

  return `${encodeURIComponent(key)}.${Array.from(binding, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export async function decodeLibraryCursor(
  ownerId: string,
  limit: number,
  cursor: string,
) {
  const separator = cursor.indexOf('.')

  if (separator < 1) return undefined

  let key: string

  try {
    key = decodeURIComponent(cursor.slice(0, separator))
  } catch {
    return undefined
  }

  if (!VocabularyArabicKeySchema.safeParse(key).success) return undefined

  return cursor === (await encodeLibraryCursor(ownerId, limit, key))
    ? key
    : undefined
}

const searchBoundary = z.object({
  after: VocabularyArabicKeySchema,
  afterGroup: z.string().min(1).max(64).optional(),
  revision: z.string().min(1).max(128),
})
export type LibrarySearchBoundary = z.infer<typeof searchBoundary>

export function createLibrarySearchCursor(secret: string, binding: string) {
  const encoder = new TextEncoder()
  const algorithm = { name: 'HMAC', hash: 'SHA-256' }
  const key = () =>
    crypto.subtle.importKey('raw', encoder.encode(secret), algorithm, false, [
      'sign',
      'verify',
    ])
  const message = (payload: string) =>
    encoder.encode(JSON.stringify(['learned-word-search-v1', binding, payload]))

  return {
    async encode(boundary: LibrarySearchBoundary) {
      const payload = encodeURIComponent(JSON.stringify(boundary))
      const signature = new Uint8Array(
        await crypto.subtle.sign('HMAC', await key(), message(payload)),
      )
      const hex = Array.from(signature, (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('')

      return `${payload}.${hex}`
    },
    async decode(cursor: string) {
      const separator = cursor.lastIndexOf('.')
      const payload = cursor.slice(0, separator)
      const hex = cursor.slice(separator + 1)

      if (separator < 1 || !/^[0-9a-f]{64}$/.test(hex)) return undefined

      const signature = Uint8Array.from(hex.match(/../g) ?? [], (byte) =>
        Number.parseInt(byte, 16),
      )
      if (
        !(await crypto.subtle.verify(
          'HMAC',
          await key(),
          signature,
          message(payload),
        ))
      )
        return undefined

      try {
        return searchBoundary.safeParse(JSON.parse(decodeURIComponent(payload)))
          .data
      } catch {
        return undefined
      }
    },
  }
}
