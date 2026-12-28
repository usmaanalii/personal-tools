import { z } from 'zod'

export const aayah = z.tuple([z.int().positive(), z.int().positive()])

export function parseReference(value: string) {
  if (!/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(value.trim())) return undefined

  return aayah.safeParse(value.trim().split(':').map(Number)).data
}
