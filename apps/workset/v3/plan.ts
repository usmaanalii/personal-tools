import { z } from 'zod'
import { selection, getEquipmentStep } from './weights.ts'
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
const once = z.strictObject({
  cancelled: z.boolean().optional(),
  previous: z.array(z.strictObject({ id: text, kg: load })).optional(),
  selection: selection.optional(),
  revision: count.optional(),
  reason: text.optional(),
  unit: z.literal('kg').optional(),
  affected: z.array(text).optional(),
  original: load,
  kg: load,
  slot: text,
  source: text,
  policy: z.enum(['resume_unadjusted', 'recalculate_from_actual']),
})
const ruleSchema = z.strictObject({
  increment: z.enum(['Fixed weight', 'Equipment step']).optional(),
  sides: z.enum(['Shared', 'Independent']).optional(),
  version: count,
  method: z.enum(['Double progression', 'Fixed', 'Linear']),
  threshold: z.int().nonnegative().optional(),
  scope: z.enum(['Together', 'Independently']),
  step: load,
})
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
    adjustment: once.optional(),
    suggestion: text.optional(),
    equipment: setupSchema.default(original),
    slot: text,
    prescription: text,
    name: text,
    setup: text,
    attachment: text,
    group: text,
    rule: ruleSchema,
    groups: z
      .array(
        z.strictObject({ id: text, rule: ruleSchema, min: count, max: count }),
      )
      .optional(),
    min: count,
    max: count,
    targets: z
      .array(
        z.strictObject({
          id: text,
          group: text.optional(),
          pair: text.optional(),
          side: z.enum(['both', 'left', 'right']),
          kg: load,
        }),
      )
      .min(1),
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
  return `${lift.targets.length} × ${lift.min}–${lift.max} · ${getLoads(lift.targets)}`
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
    evidence: z
      .strictObject({
        algorithm: count,
        source: text,
        inventory: count,
        rule: count,
        key: text,
      })
      .optional(),
    selections: z.array(selection).default([]),
    decisions: z
      .array(z.strictObject({ id: text, kg: load, reason: text }))
      .default([]),
    targets: plan.shape.lift.shape.targets,
    reason: text,
  }),
})
export type Adjustment = z.infer<typeof once>
export const squat = {
  slot: 'lower-a:squat',
  kg: 100,
  source: 'squat-v1',
  step: 2.5,
}
const snapshot = z.strictObject({
  rules: z
    .array(
      z.strictObject({
        slot: text,
        group: text,
        block: text.optional(),
        round: count,
        rule: plan.shape.lift.shape.rule,
      }),
    )
    .default([]),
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
  choices: z.array(once).default([]),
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

function getConfigured(sample: Sample) {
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

export function getPlanned(sample: Sample) {
  const base = getConfigured(sample)
  const { lift } = base
  const round = (sample.revisions.at(-1)?.plan.round ?? base.round - 1) + 1
  const applicable = sample.rules.filter(
    (row) =>
      row.slot === lift.slot && row.group === lift.group && row.round <= round,
  )
  const selected =
    applicable.findLast((row) => row.block === 'Base') ??
    applicable.findLast((row) => !row.block)

  const current = sample.revisions.at(-1)
  const useSuggestion =
    current &&
    matches(current.plan.lift.equipment, lift.equipment) &&
    sample.configured.at(-1)?.after !== current.operation.id
  const targets = useSuggestion ? current.recommendation.targets : lift.targets
  const suggestion = useSuggestion ? current.operation.id : undefined

  return {
    ...base,
    id: `base:r${round}:upper-a`,
    round,
    lift: { ...lift, suggestion, targets, rule: selected?.rule ?? lift.rule },
  }
}

export function getLoads(targets: typeof upper.lift.targets) {
  const weights = targets.map((row) => row.kg)

  return `${new Set(weights).size === 1 ? weights[0] : weights.join(' / ')} kg`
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

export function getThreshold(
  lift: Pick<typeof upper.lift, 'rule' | 'min' | 'max'>,
) {
  if (lift.rule.method === 'Linear') return lift.rule.threshold ?? lift.min

  return lift.max
}

function getHoldReason(draft: Draft) {
  const {
    plan: { lift },
    results,
  } = draft

  if (hasOtherSetup(draft))
    return 'Hold · Different setups used. Only planned setups qualify.'

  if (lift.rule.method === 'Fixed') return 'Hold · Fixed load.'

  const threshold = getThreshold(lift)

  return lift.targets
    .map((target, index) => {
      const set = `Hold · Set ${index + 1}`
      const result = results.find((row) => row.target === target.id)

      if (!result) return `${set} was not logged.`

      if (result.kg < target.kg) return `${set} was below ${target.kg} kg.`

      if (result.reps < threshold)
        return `${set} missed the target of ${threshold} reps.`

      return undefined
    })
    .find((reason) => reason !== undefined)
}

function getSplitReason(lift: typeof upper.lift, targets: typeof lift.targets) {
  const changes = lift.targets.map((row) =>
    targets.some((next) => row.id === next.id && next.kg > row.kg),
  )

  if (!changes.includes(true) || !changes.includes(false)) return undefined

  function getSetAction(increase: boolean) {
    const numbers = changes.flatMap((changed, index) =>
      changed === increase ? [index + 1] : [],
    )

    return `${increase ? 'Increase' : 'Hold'} ${numbers.length === 1 ? 'set' : 'sets'} ${numbers.join(', ')}.`
  }

  return `${getSetAction(true)} ${getSetAction(false)}`
}

export function buildRevision(draft: Draft, prior?: Revision): Revision {
  const { plan, results, started } = draft
  const { lift } = plan
  const number = (prior?.number ?? 0) + 1
  const hold = getHoldReason(draft)
  const complete = lift.targets.every((target) =>
    results.some((row) => row.target === target.id),
  )
  const eligible = complete && !hasOtherSetup(draft)
  const resume =
    lift.adjustment?.policy === 'resume_unadjusted'
      ? lift.adjustment.original
      : undefined
  const targets = lift.targets.map((target) => {
    if (resume)
      return {
        ...target,
        kg:
          lift.adjustment?.previous?.find((item) => item.id === target.id)
            ?.kg ?? resume,
      }

    const group = lift.groups?.find((item) => item.id === target.group) ?? lift
    const { rule } = group
    const peers = lift.targets.filter(
      (row) =>
        row.group === target.group &&
        (rule.sides !== 'Independent' || row.side === target.side) &&
        (rule.scope === 'Together' ||
          (row.pair ?? row.id) === (target.pair ?? target.id)),
    )
    const earned =
      eligible &&
      rule.method !== 'Fixed' &&
      peers.every((peer) =>
        results.some(
          (row) =>
            row.target === peer.id &&
            row.kg >= peer.kg &&
            row.reps >= getThreshold(group),
        ),
      )

    if (!earned) return target

    const kg =
      rule.increment === 'Equipment step'
        ? getEquipmentStep(lift.equipment, target.kg)
        : Number((target.kg + rule.step).toFixed(6))

    return { ...target, kg }
  })
  const threshold = getThreshold(lift)
  const success = threshold
    ? `All sets reached ${threshold} reps at the prescribed load.`
    : 'All sets completed at the prescribed load. No rep minimum.'
  const outcome = getSplitReason(lift, targets) ?? hold ?? success
  const prefix = lift.adjustment
    ? `Recalculated from ${lift.adjustment.kg} kg. `
    : ''
  const reason = resume
    ? `Resume ${getLoads(targets)} after a one-off adjustment.`
    : prefix + outcome
  const source = lift.suggestion ?? lift.prescription
  const key = JSON.stringify([
    plan.id,
    source,
    lift.rule,
    lift.groups,
    lift.adjustment,
    lift.targets,
    results.map(({ target, reps, kg, equipment }) => [
      target,
      reps,
      kg,
      equipment,
    ]),
  ])
  const evidence = {
    source,
    key,
    algorithm: 1,
    inventory: 1,
    rule: lift.rule.version,
  }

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
    recommendation: {
      targets,
      reason,
      decisions: [],
      selections: [],
      evidence,
    },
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

export function getSource(lift: typeof upper.lift) {
  return `${lift.suggestion ?? lift.prescription}:${lift.rule.version}`
}

export function startWorkout(plan: typeof upper, choice?: Adjustment): Draft {
  const { lift } = plan
  const previous = lift.targets.map(({ id, kg }) => ({ id, kg }))
  const adjustment =
    choice?.source === getSource(lift) &&
    choice.slot === lift.slot &&
    !choice.cancelled
      ? { ...choice, previous }
      : undefined
  const targets = lift.targets.map((row) => ({
    ...row,
    kg: adjustment?.kg ?? row.kg,
  }))

  return draftSchema.parse({
    plan: { ...plan, lift: { ...lift, targets, adjustment } },
    started: Date.now(),
    results: [],
  })
}
