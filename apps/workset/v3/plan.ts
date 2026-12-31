import { z } from 'zod'

const text = z.string().min(1)
const load = z.number().positive()
const count = z.int().positive()
const plan = z.strictObject({
  id: text,
  name: text,
  round: count,
  warmups: z.boolean(),
  remaining: z.array(
    z.strictObject({ slot: text, name: text, scheme: text, kg: load }),
  ),
  lift: z.strictObject({
    slot: text,
    prescription: text,
    name: text,
    setup: text,
    attachment: text,
    group: text,
    rule: z.strictObject({
      version: count,
      method: z.literal('Double progression'),
      scope: z.literal('Together'),
      step: load,
    }),
    min: count,
    max: count,
    targets: z
      .array(z.strictObject({ id: text, side: z.literal('both'), kg: load }))
      .length(3),
  }),
})

export const upper = plan.parse({
  id: 'base:r5:upper-a',
  name: 'Upper A',
  round: 5,
  warmups: false,
  remaining: [
    { slot: 'upper-a:press', name: 'Bench Press', scheme: '3 × 6–8', kg: 85 },
    { slot: 'upper-a:row', name: 'Cable Row', scheme: '3 × 10', kg: 45 },
  ],
  lift: {
    slot: 'upper-a:pull',
    prescription: 'pull-v1',
    name: 'Lat Pulldown',
    setup: 'Tower 2 · Wide neutral',
    attachment: 'Multi-grip bar',
    group: 'working',
    rule: {
      version: 1,
      method: 'Double progression',
      scope: 'Together',
      step: 2.5,
    },
    min: 6,
    max: 8,
    targets: ['pull-a', 'pull-b', 'pull-c'].map((id) => ({
      id,
      side: 'both',
      kg: 50,
    })),
  },
})

export function getScheme(lift: typeof upper.lift) {
  return `${lift.targets.length} × ${lift.min}–${lift.max} · ${lift.targets[0]?.kg} kg`
}

export function getRule(lift: typeof upper.lift) {
  const { method, scope, version } = lift.rule

  return `${method} · ${scope} · v${version}`
}

const resultSchema = z.strictObject({
  target: text,
  kg: load,
  reps: count,
  at: z.number(),
  rest: z.number().nonnegative().optional(),
  drops: z.array(z.strictObject({ kg: load, reps: count, at: z.number() })),
})
const draftSchema = z.strictObject({
  plan,
  started: z.number(),
  results: z.array(resultSchema),
})
export const sampleSchema = z.strictObject({ draft: draftSchema.nullable() })
export type Sample = z.infer<typeof sampleSchema>
export type Draft = z.infer<typeof draftSchema>

export const previous = {
  ...upper,
  id: 'base:r4:upper-a',
  round: 4,
  results: [
    { target: 'pull-a', kg: 50, reps: 8 },
    { target: 'pull-b', kg: 50, reps: 8 },
    { target: 'pull-c', kg: 50, reps: 7 },
  ],
}

export function getSummary(results: typeof previous.results) {
  const [first] = results

  if (!first) return 'No working sets'

  if (results.some((row) => row.kg !== first.kg))
    return results.map((row) => `${row.kg} kg × ${row.reps}`).join(' / ')

  return `${first.kg} kg × ${results.map((row) => row.reps).join(' / ')}`
}

export function startWorkout(plan: typeof upper): Draft {
  return { plan, started: Date.now(), results: [] }
}
