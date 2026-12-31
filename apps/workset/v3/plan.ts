import { z } from 'zod'

const text = z.string().min(1)
const load = z.number().positive()
const count = z.int().positive()
const plan = z.strictObject({
  id: text,
  name: text,
  round: count,
  warmups: z.boolean(),
  restSeconds: count.default(120),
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
  timer: z
    .strictObject({
      start: z.number(),
      seconds: count,
      ended: z.number().optional(),
    })
    .optional(),
  plan,
  started: z.number(),
  results: z.array(resultSchema),
})
const revisionSchema = draftSchema.extend({
  number: count,
  finished: z.number(),
  status: z.literal('partial'),
  operation: z.strictObject({
    id: text,
    base: z.int().nonnegative(),
    state: z.literal('local'),
  }),
  recommendation: z.strictObject({
    targets: plan.shape.lift.shape.targets,
    reason: text,
  }),
})
const adjustment = z.strictObject({
  slot: text,
  source: text,
  original: load,
  kg: load,
  policy: z.enum(['resume_unadjusted', 'recalculate_from_actual']),
})
export type Adjustment = z.infer<typeof adjustment>
export const squat = {
  slot: 'lower-a:squat',
  kg: 100,
  source: 'squat-v1',
  step: 2.5,
}
const snapshot = z.strictObject({
  version: z.int().nonnegative().default(0),
  choices: z.array(adjustment).default([]),
  draft: draftSchema.nullable(),
  revisions: z.array(revisionSchema).default([]),
})
export const sampleSchema = snapshot.extend({
  conflicts: z.array(snapshot.extend({ id: text })).default([]),
})
export type Revision = z.infer<typeof revisionSchema>
export type Sample = z.infer<typeof sampleSchema>
export type Draft = z.infer<typeof draftSchema>

function getHoldReason({ plan: { lift }, results }: Draft) {
  return lift.targets
    .map((target, index) => {
      const set = `Hold · Set ${index + 1}`
      const result = results.find((row) => row.target === target.id)

      if (!result) return `${set} was not logged.`

      if (result.kg < target.kg) return `${set} was below ${target.kg} kg.`

      if (result.reps < lift.max)
        return `${set} missed the target of ${lift.max} reps.`

      return undefined
    })
    .find((reason) => reason !== undefined)
}

export function buildRevision(draft: Draft, prior?: Revision): Revision {
  const { plan, results, started } = draft
  const { lift } = plan
  const number = (prior?.number ?? 0) + 1
  const hold = getHoldReason(draft)
  const increment = hold ? 0 : lift.rule.step
  const targets = lift.targets.map((target) => ({
    ...target,
    kg: target.kg + increment,
  }))
  const reason =
    hold ?? `All sets reached ${lift.max} reps at the prescribed load.`

  return {
    plan,
    results,
    started,
    number,
    finished: prior?.finished ?? Date.now(),
    status: 'partial',
    recommendation: { targets, reason },
    operation: { id: `${plan.id}:${number}`, base: number - 1, state: 'local' },
  }
}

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
