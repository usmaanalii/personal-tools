import { z } from 'zod'

const id = z.number().int().positive()
const tokenSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('word'),
    reference: z.string(),
    glyph: z.string().min(1),
    arabic: z.string().min(1),
  }),
  z.object({
    kind: z.literal('end'),
    glyph: z.string().min(1),
    verseNumber: id,
  }),
])

export const pageOneSchema = z.object({
  lines: z.array(
    z.object({
      number: id.max(15),
      tokens: z.array(tokenSchema),
    }),
  ),
})
