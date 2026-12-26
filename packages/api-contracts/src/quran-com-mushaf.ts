import * as z from 'zod'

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

export const qcfV2PageCount = 604
export const mushafPageNumberSchema = id.max(qcfV2PageCount)
const decorationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('heading'),
    number: id.max(15),
    arabic: z.string().min(1),
  }),
  z.object({ kind: z.literal('basmallah'), number: id.max(15) }),
])
export const mushafPageSchema = pageOneSchema.extend({
  number: mushafPageNumberSchema,
  fontSha256: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
  decorations: z.array(decorationSchema).optional(),
})
