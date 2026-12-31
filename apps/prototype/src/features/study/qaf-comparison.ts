import { z } from 'zod'
import { wordReferenceSchema } from '../mushaf/mushaf-source'

const text = z.string().regex(/\S/u)

function line(limit: number) {
  return text.max(limit).regex(/^[^\r\n\u2028\u2029]+$/u, 'Use one line.')
}

const reference = z
  .string()
  .regex(/^[1-9]\d{0,2}:[1-9]\d{0,2}$/u, 'Use a single aayah such as 2:58.')

function distinct(items: readonly unknown[]) {
  return (
    new Set(items.map((item) => JSON.stringify(item))).size === items.length
  )
}

const difference = z
  .strictObject({
    label: text,
    left: text.nullable(),
    right: text.nullable(),
  })
  .refine(
    (pair) => pair.left !== null || pair.right !== null,
    'Provide at least one excerpt.',
  )

const comparisonFields = z.strictObject({
  version: z.literal(2),
  type: z.literal('comparison', {
    error:
      'Use comparison, explanation, occurrences or sequence for a version 2 answer.',
  }),
  question: line(280),
  answer: line(140),
  recall: z.strictObject({ prompt: line(100), reveal: line(140) }),
  data: z
    .strictObject({
      left: reference,
      right: reference,
      differences: z
        .array(difference)
        .min(1)
        .refine(distinct, 'Remove duplicate differences.'),
    })
    .refine((data) => data.left !== data.right, {
      path: ['right'],
      message: 'Choose two different aayahs.',
    }),
  details: z.array(
    z.strictObject({
      title: text,
      text: text.max(600),
      sourceNumbers: z
        .array(z.int().positive())
        .refine(distinct, 'Remove duplicate numbers.'),
    }),
  ),
  sources: z
    .array(z.strictObject({ label: text, locator: text }))
    .refine(distinct, 'Remove duplicate citations.'),
  qafWorks: z.array(text).refine(distinct, 'Remove duplicate works.'),
})

function checkSources(
  {
    details,
    sources,
  }: Pick<z.infer<typeof comparisonFields>, 'details' | 'sources'>,
  context: z.RefinementCtx,
) {
  details.forEach(({ sourceNumbers }, index) => {
    sourceNumbers.forEach((number, position) => {
      if (number <= sources.length) return

      context.addIssue({
        code: 'custom',
        path: ['details', index, 'sourceNumbers', position],
        message: `Source ${number} is missing.`,
      })
    })
  })
}

export const comparisonSchema = comparisonFields.superRefine(checkSources)

export const explanationSchema = comparisonFields
  .extend({
    type: z.literal('explanation'),
    data: z.strictObject({
      ref: reference,
      phrase: text,
      basis: z.enum(['wording', 'commentary', 'mnemonic']),
    }),
  })
  .superRefine(checkSources)
  .refine(
    ({ data, details }) =>
      data.basis !== 'commentary' ||
      details.some((detail) => detail.sourceNumbers.length > 0),
    { path: ['details'], message: 'Cite a source in a commentary detail.' },
  )

export type Explanation = z.infer<typeof explanationSchema>

export type Comparison = z.infer<typeof comparisonSchema>

const excerpt = z
  .object({
    text,
    start: wordReferenceSchema,
    end: wordReferenceSchema,
    page: z.int().positive(),
  })
  .nullable()

export const savedComparisonSchema = z.object({
  original: z.string(),
  entry: comparisonSchema,
  matches: z.array(z.object({ left: excerpt, right: excerpt })),
})

export type SavedComparison = z.infer<typeof savedComparisonSchema>

export const savedExplanationSchema = z.object({
  original: z.string(),
  entry: explanationSchema,
  spans: z.array(excerpt.unwrap()).min(1),
})

export type SavedExplanation = z.infer<typeof savedExplanationSchema>

export const occurrencesSchema = comparisonFields
  .extend({
    type: z.literal('occurrences'),
    data: z
      .strictObject({
        query: z.string().regex(/\S/u, 'Enter Arabic words.').optional(),
        queries: z
          .array(z.string().regex(/\S/u, 'Enter Arabic words.'))
          .min(2, 'Provide at least two phrases or use query.')
          .optional(),
        from: reference,
        to: reference,
        coverage: z.enum(['complete', 'examples']),
        matches: z.array(z.strictObject({ ref: reference, context: text })),
      })
      .refine(
        ({ query, queries }) =>
          (query === undefined) !== (queries === undefined),
        'Provide either query or queries, never both.',
      ),
  })
  .superRefine(checkSources)

export type Occurrences = z.infer<typeof occurrencesSchema>

export const savedOccurrencesSchema = z.object({
  original: z.string(),
  entry: occurrencesSchema,
  hits: z.array(
    excerpt.unwrap().extend({ before: z.string(), after: z.string() }),
  ),
})

export type SavedOccurrences = z.infer<typeof savedOccurrencesSchema>

export const sequenceSchema = comparisonFields
  .extend({
    type: z.literal('sequence'),
    data: z.strictObject({
      steps: z
        .array(
          z.strictObject({
            from: reference,
            to: reference,
            ending: text,
            opening: text,
          }),
        )
        .min(1, 'Add at least one step.'),
    }),
  })
  .superRefine(checkSources)

export const savedSequenceSchema = z.object({
  original: z.string(),
  entry: sequenceSchema,
})

export type Sequence = z.infer<typeof sequenceSchema>
export type SavedAnswer =
  | SavedComparison
  | SavedExplanation
  | SavedOccurrences
  | z.infer<typeof savedSequenceSchema>
