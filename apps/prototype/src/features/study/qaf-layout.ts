import { z } from 'zod'
import { visualBlockSchema } from './study-visual-blocks'
import { citationUrlSchema } from './study-source-url'

const text = z.string().trim().min(1).max(16_000)
const content = z.union([
  z.object({
    kind: z.literal('quiz'),
    questions: z
      .object({
        prompt: text,
        choices: text.array().min(2),
        answer: text,
      })
      .refine(
        ({ choices, answer }) =>
          new Set(choices).size === choices.length && choices.includes(answer),
      )
      .array()
      .min(1),
  }),
  z.object({
    kind: z.literal('quote'),
    text,
    attribution: text.optional(),
    url: citationUrlSchema.nullable().catch(null).optional(),
  }),
  z
    .object({
      kind: z.literal('graph'),
      label: text,
      nodes: z.object({ id: text, label: text }).array().min(1),
      edges: z.object({ from: text, to: text, label: text }).array().min(1),
    })
    .refine(({ nodes, edges }) => {
      const ids = new Set(nodes.map((node) => node.id))

      return (
        ids.size === nodes.length &&
        edges.every((edge) => ids.has(edge.from) && ids.has(edge.to))
      )
    }),
  z.object({ kind: z.literal('heading'), text }),
  z.object({
    kind: z.literal('timeline'),
    label: text,
    steps: text.array().min(1),
  }),
  visualBlockSchema.refine(
    (block) =>
      block.kind !== 'table' ||
      block.rows.every((row) => row.length === block.columns.length),
  ),
])

const suppliedBlock = z.intersection(
  content,
  z.object({ origin: z.enum(['original', 'reconstructed', 'generated']) }),
)
const gap = z.object({ kind: z.literal('gap'), text })
const readable = z.object({
  fallback: text.optional(),
  text: text.optional(),
  description: text.optional(),
})

function parseBlock(raw: unknown, original: string, correction: boolean) {
  const parsed = suppliedBlock.safeParse(raw)

  if (correction && parsed.data?.origin === 'generated')
    return gap.parse({ kind: 'gap', text: original })

  if (parsed.success) return parsed.data

  const source = readable.safeParse(raw).data

  return gap.parse({
    kind: 'gap',
    text: source?.fallback ?? source?.text ?? source?.description ?? original,
  })
}

export function prepareLayoutBlocks(
  blocks: readonly unknown[] | undefined,
  original: string,
  correction: boolean,
) {
  const entries = blocks?.length ? blocks : [null]

  return entries.map((raw) => parseBlock(raw, original, correction))
}

export const qafLayoutSchema = z.object({
  original: z.string().min(1).max(16_000),
  conversationId: text,
  answerId: text,
  blocks: z.union([suppliedBlock, gap]).array().min(1),
})

export type QafLayout = z.infer<typeof qafLayoutSchema>
