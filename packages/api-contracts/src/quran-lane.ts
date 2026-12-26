import * as z from 'zod'
import { ExactDictionaryRequestSchema } from './quran-dictionary-request.ts'

export const LaneEntryIdSchema = z.string().regex(/^n\d+$/)
export const LaneRequestSchema = ExactDictionaryRequestSchema
export type LaneRequest = z.infer<typeof LaneRequestSchema>

export const LaneEntrySchema = z.object({
  id: LaneEntryIdSchema,
  headword: z.string(),
  root: z.string(),
  file: z.string().regex(/^[A-Za-z0-9_$]+\.xml$/),
  sourceUrl: z
    .string()
    .regex(
      /^https:\/\/github\.com\/alpheios-project\/lan\/blob\/[a-f0-9]{40}\/db\/lexica\/ara\/lan\/[A-Za-z0-9_$]+\.xml$/,
    ),
  blocks: z.array(
    z.object({
      kind: z.enum(['text', 'form', 'sense']),
      label: z.string(),
      runs: z.array(
        z.object({
          text: z.string(),
          lang: z.string().nullable(),
          emphasis: z.boolean(),
        }),
      ),
    }),
  ),
})
export type LaneEntry = z.infer<typeof LaneEntrySchema>
export const LANE_PAGE_SIZE = 12
export const LaneMatchSchema = z.object({
  kind: z.enum(['lemma', 'root']),
  key: z.string().min(1).max(80),
})
export type LaneMatch = z.infer<typeof LaneMatchSchema>
export const LaneResponseSchema = z.object({
  entries: z
    .array(
      z.object({
        id: LaneEntryIdSchema,
        entry: LaneEntrySchema.nullable(),
        match: LaneMatchSchema.optional(),
      }),
    )
    .max(LANE_PAGE_SIZE)
    .refine(
      (entries) =>
        entries.every((item) => !item.entry || item.entry.id === item.id),
      'Entry identity mismatch',
    )
    .refine(
      (entries) =>
        new Set(entries.map((item) => item.id)).size === entries.length,
      'Duplicate entries',
    ),
})
export type LaneResponse = z.infer<typeof LaneResponseSchema>

const LaneCursorSchema = z
  .string()
  .max(200)
  .regex(/^[a-f0-9]{64}\.[1-9]\d*\.[a-f0-9]{64}$/)
export const LanePageRequestSchema = LaneRequestSchema.safeExtend({
  cursor: LaneCursorSchema.optional(),
})
export type LanePageRequest = z.infer<typeof LanePageRequestSchema>
export const LanePageResponseSchema = LaneResponseSchema.safeExtend({
  entryIds: z.array(LaneEntryIdSchema),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  nextCursor: LaneCursorSchema.nullable(),
})
export type LanePageResponse = z.infer<typeof LanePageResponseSchema>

export const LaneCollectionItemSchema = z.union([
  LaneEntrySchema.extend({ match: LaneMatchSchema.optional() }),
  z.object({
    id: LaneEntryIdSchema,
    status: z.literal('temporarily_unavailable'),
    match: LaneMatchSchema.optional(),
  }),
])
export const LaneCollectionSchema = z.object({
  status: z.enum([
    'available',
    'ambiguous',
    'missing',
    'temporarily_unavailable',
  ]),
  items: z.array(LaneCollectionItemSchema).max(LANE_PAGE_SIZE),
  entryIds: LanePageResponseSchema.shape.entryIds,
  revision: LanePageResponseSchema.shape.revision,
  total: z.number().int().nonnegative(),
  nextCursor: LanePageResponseSchema.shape.nextCursor,
})
