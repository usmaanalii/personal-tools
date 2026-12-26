import { z } from 'zod'
import { citationUrlSchema } from './study-source-url'

const text = z.string().trim().min(1).max(16_000)
const label = z.object({ label: text })
const image = label.extend({
  kind: z.literal('image'),
  reference: citationUrlSchema.optional(),
  description: text,
})
const blockSchemas = [
  label.extend({
    kind: z.literal('table'),
    columns: text.array().min(1),
    rows: z.string().max(16_000).array().array().min(1),
  }),
  label.extend({ kind: z.literal('diagram'), steps: text.array().min(1) }),
  label.extend({
    kind: z.literal('shape'),
    shape: z.enum(['circle', 'square', 'triangle']),
  }),
  label.extend({
    kind: z.literal('chart'),
    points: z
      .object({ label: text, value: z.number().finite() })
      .array()
      .min(1),
  }),
  z.object({ kind: z.literal('text'), text }),
] as const

export const imageDataSchema = z
  .string()
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/u)
  .max(349_554)

const suppliedVisualSchema = z
  .discriminatedUnion('kind', [...blockSchemas, image])
  .refine(
    (block) =>
      block.kind !== 'table' ||
      block.rows.every((row) => row.length === block.columns.length),
  )

export const attachedImageSchema = image.extend({ attachment: imageDataSchema })

export const visualBlockSchema = z.discriminatedUnion('kind', [
  ...blockSchemas,
  attachedImageSchema.partial({ attachment: true }),
])

export type VisualBlock = z.infer<typeof visualBlockSchema>
export type PreviewBlock =
  | VisualBlock
  | { readonly kind: 'unsupported'; readonly fallback: string }

const unsupportedBlockSchema = z.object({
  fallback: z.string().max(16_000).optional(),
})

export function prepareVisualBlocks(
  blocks: readonly unknown[],
): PreviewBlock[] {
  return blocks.map((raw) => {
    const parsed = suppliedVisualSchema.safeParse(raw)
    if (parsed.success) return parsed.data

    return {
      kind: 'unsupported',
      fallback: unsupportedBlockSchema.safeParse(raw).data?.fallback ?? '',
    }
  })
}
