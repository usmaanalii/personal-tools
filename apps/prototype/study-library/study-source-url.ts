import { z } from 'zod'

export const citationUrlSchema = z
  .url({ protocol: /^https?$/u, normalize: true })
  .max(2048)
  .refine((value) => {
    const url = URL.parse(value)

    return url && !url.username && !url.password
  })
