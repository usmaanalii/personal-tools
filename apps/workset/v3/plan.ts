import { z } from 'zod'
import {
  original,
  setupSchema,
  matches,
  profiles,
  getLabel,
  getAttachment,
  type Setup,
} from './equipment.ts'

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
    equipment: setupSchema.default(original),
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
    slot: original.role,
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
  equipment: setupSchema.default(original),
  target: text,
  kg: load,
  reps: count,
  at: z.number(),
  rest: z.number().nonnegative().optional(),
  drops: z.array(z.strictObject({ kg: load, reps: count, at: z.number() })),
})
const draftSchema = z.strictObject({
  activeEntry: text.nullable().default(null),
  extras: z
    .array(
      z.strictObject({
        id: text,
        targets: z.array(plan.shape.lift.shape.targets.element),
        reps: count,
        equipment: setupSchema,
        results: z.array(resultSchema),
      }),
    )
    .default([]),
  switches: z
    .array(
      z.strictObject({
        from: setupSchema,
        to: setupSchema,
        kg: load,
        scope: z.enum([
          'This set only',
          'All remaining sets',
          'Start a separate exercise',
        ]),
        targets: z.array(text),
      }),
    )
    .default([]),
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
  configured: z
    .array(
      z.strictObject({
        prescription: text,
        equipment: setupSchema,
        kg: load,
        after: text.optional(),
      }),
    )
    .default([]),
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
type Switch = Draft['switches'][number]
export type SwitchChoice = Pick<Switch, 'to' | 'kg'> &
  (
    | { scope: Exclude<Switch['scope'], 'Start a separate exercise'> }
    | { scope: 'Start a separate exercise'; sets: number; reps: number }
  )

export function buildSwitchedDraft(
  draft: Draft,
  pending: ReturnType<typeof getTargets>,
  choice: SwitchChoice,
): Draft {
  const [active] = pending

  if (!active) throw new Error('Switching requires a pending target')

  const { scope, to, kg } = choice
  const affected = scope === 'This set only' ? [active] : pending
  const change = { from: active.equipment, to, kg, scope }

  if (scope !== 'Start a separate exercise') {
    const targets = affected.map((target) => target.id)

    return { ...draft, switches: [...draft.switches, { ...change, targets }] }
  }

  const id = crypto.randomUUID()
  const targets = Array.from(
    { length: choice.sets },
    (_, index) => `${id}:${index}`,
  )
  const extra = {
    id,
    reps: choice.reps,
    equipment: to,
    results: [],
    targets: targets.map((target) => ({ id: target, kg, side: active.side })),
  }

  return {
    ...draft,
    activeEntry: id,
    extras: [...draft.extras, extra],
    switches: [...draft.switches, { ...change, targets }],
  }
}

export function getProfile(setup: Setup, sample?: Sample) {
  const current = sample?.revisions.at(-1)
  const configured = sample?.configured.findLast((item) =>
    matches(item.equipment, setup),
  )
  const prior = profiles.find((item) => matches(item.equipment, setup))

  if (
    current &&
    matches(current.plan.lift.equipment, setup) &&
    !hasOtherSetup(current)
  ) {
    return {
      kg:
        configured?.after === current.operation.id
          ? configured.kg
          : current.recommendation.targets[0]?.kg,
      last: getSummary(current.results),
    }
  }

  return {
    kg: configured?.kg ?? prior?.kg,
    last: prior && `${prior.kg} kg × ${prior.reps.join(' / ')}`,
  }
}

export function getPlanned(sample: Sample) {
  const saved = sample.configured.at(-1)

  if (!saved) return upper

  const { equipment, kg } = saved

  return {
    ...upper,
    lift: {
      ...upper.lift,
      prescription: saved.prescription,
      equipment,
      setup: getLabel(equipment),
      attachment: getAttachment(equipment),
      targets: upper.lift.targets.map((target) => ({ ...target, kg })),
    },
  }
}

export function getEntry(draft: Draft) {
  const entry = draft.extras.find((item) => item.id === draft.activeEntry)

  return (
    entry ?? {
      ...draft.plan.lift,
      results: draft.results,
      id: null,
      reps: undefined,
    }
  )
}

export function getTargets(draft: Draft) {
  const lift = getEntry(draft)

  return lift.targets.map((target) => {
    const change = draft.switches.findLast((item) =>
      item.targets.includes(target.id),
    )

    return {
      ...target,
      kg: change?.kg ?? target.kg,
      equipment: change?.to ?? lift.equipment,
    }
  })
}

export function hasOtherSetup({ plan: { lift }, results }: Draft) {
  return results.some((row) => !matches(row.equipment, lift.equipment))
}

function getHoldReason(draft: Draft) {
  const {
    plan: { lift },
    results,
  } = draft

  if (hasOtherSetup(draft))
    return 'Hold · Different setups used. Only planned setups qualify.'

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
    extras: draft.extras,
    activeEntry: draft.activeEntry,
    switches: draft.switches,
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
  return draftSchema.parse({ plan, started: Date.now(), results: [] })
}
