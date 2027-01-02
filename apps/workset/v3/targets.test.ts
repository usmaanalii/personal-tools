import { expect, test } from 'vitest'
import {
  buildRevision,
  startWorkout,
  upper,
  getPlanned,
  getSource,
  sampleSchema,
  type Draft,
} from './plan.ts'
import { getAvailable, getNextPosition } from './weights.ts'

function workout(
  reps: number[],
  rule: Partial<Draft['plan']['lift']['rule']> = {},
): Draft {
  const lift = { ...upper.lift, rule: { ...upper.lift.rule, ...rule } }
  const draft = startWorkout({ ...upper, lift })

  return {
    ...draft,
    results: lift.targets.slice(0, reps.length).map(({ id, kg }, index) => ({
      target: id,
      kg,
      reps: reps[index] ?? 0,
      equipment: lift.equipment,
      drops: [],
      at: index,
    })),
  }
}

function loads(draft: Draft) {
  return buildRevision(draft).recommendation.targets.map((row) => row.kg)
}

test('extra work and rest-pause leave the evidence key unchanged while ten matching prescribed partials qualify', () => {
  const original = workout([9, 10, 10])
  const lift = { ...original.plan.lift, min: 10, max: 10 }
  const draft = { ...original, plan: { ...original.plan, lift } }
  const equipment = { ...lift.equipment, rangeId: 'lengthened' }
  const partial = {
    ...draft,
    plan: { ...draft.plan, lift: { ...lift, equipment } },
    results: draft.results.map((row) => ({ ...row, reps: 10, equipment })),
  }
  const first = draft.results[0]

  if (!first) throw new Error('Expected a first set')

  const extra = {
    ...draft,
    results: [
      ...draft.results.map((row) => ({ ...row, partials: 3, pauseReps: 2 })),
      { ...first, additional: true, target: 'extra', reps: 12 },
    ],
  }

  expect(loads(extra)).toEqual([50, 50, 50])
  expect(loads(partial)).toEqual([52.5, 52.5, 52.5])
  expect(buildRevision(extra).recommendation.evidence?.key).toBe(
    buildRevision(draft).recommendation.evidence?.key,
  )
})

test('independent sets earn separately only after every set is logged', () => {
  const rule = { scope: 'Independently' } satisfies Partial<
    Draft['plan']['lift']['rule']
  >

  expect(loads(workout([8, 8], rule))).toEqual([50, 50, 50])
  expect(loads(workout([8, 8, 7], rule))).toEqual([52.5, 52.5, 50])
})

test('fixed holds and linear advances at its configured threshold unless load fell', () => {
  const linear = workout([6, 7, 8], {
    method: 'Linear',
    threshold: 7,
    scope: 'Independently',
  })
  const reduced = {
    ...linear,
    results: linear.results.map((row) =>
      row.target === 'pull-c' ? { ...row, kg: 45 } : row,
    ),
  }

  expect(loads(reduced)).toEqual([50, 52.5, 50])
  expect(loads(workout([6, 6, 6], { method: 'Linear' }))).toEqual([
    52.5, 52.5, 52.5,
  ])
  expect(loads(workout([8, 8, 8], { method: 'Fixed' }))).toEqual([50, 50, 50])
})

test('a top set can hold while a back-off group earns its own increment, unless a required target is missing', () => {
  const draft = workout([7, 8, 8])
  const { lift } = draft.plan
  const targets = lift.targets.map((row) =>
    row.id === 'pull-a' ? row : { ...row, group: 'back-off', kg: 45 },
  )
  const back = { ...lift.rule, step: 5 }
  const grouped = {
    ...draft,
    plan: {
      ...draft.plan,
      lift: {
        ...lift,
        targets,
        groups: [{ id: 'back-off', rule: back, min: 6, max: 8 }],
      },
    },
    results: draft.results.map((row) =>
      row.target === 'pull-a' ? row : { ...row, kg: 45 },
    ),
  }

  expect(loads(grouped)).toEqual([50, 50, 50])
  expect(loads({ ...grouped, results: grouped.results.slice(1) })).toEqual([
    50, 45, 45,
  ])
})

test('shared sides need both reps while independent sides can advance across sets or individually', () => {
  const paired = workout([8, 8])
  const { lift } = paired.plan
  const targets = lift.targets
    .slice(0, 2)
    .flatMap((row) =>
      (
        [
          'left',
          'right',
        ] satisfies Draft['plan']['lift']['targets'][number]['side'][]
      ).map((side) => ({ ...row, id: row.id + side, pair: row.id, side })),
    )
  const results = targets.map((row) => ({
    target: row.id,
    kg: 50,
    reps: row.id === 'pull-bright' ? 6 : 8,
    equipment: lift.equipment,
    drops: [],
    at: 1,
  }))
  const compare = (rule: typeof lift.rule) =>
    loads({
      ...paired,
      results,
      plan: { ...paired.plan, lift: { ...lift, targets, rule } },
    })

  expect(compare({ ...lift.rule, scope: 'Independently' })).toEqual([
    52.5, 52.5, 50, 50,
  ])
  expect(compare({ ...lift.rule, sides: 'Independent' })).toEqual([
    52.5, 50, 52.5, 50,
  ])
  expect(
    compare({ ...lift.rule, sides: 'Independent', scope: 'Independently' }),
  ).toEqual([52.5, 52.5, 52.5, 50])
})

test('irregular stack steps preserve unknown labels and reverse the direction for assistance', () => {
  const stack = [
    { label: 'A', weight: 30 },
    { label: 'B', weight: 37.5 },
    { label: 'C', weight: 40 },
    { label: 'D' },
  ]

  expect(getNextPosition(stack, 'A', 'stack')).toEqual({
    label: 'B',
    weight: 37.5,
  })
  expect(getNextPosition(stack, 'C', 'band')).toEqual({ label: 'D' })
  expect(
    getNextPosition(
      [
        { label: '7', weight: 35 },
        { label: '8', weight: 40 },
      ],
      '8',
      'assistance',
    )?.weight,
  ).toBe(35)
  expect(getNextPosition(stack, 'A', 'bodyweight')).toBeUndefined()
})

test('equipment options keep unit and basis and only use available compatible additions within quantity', () => {
  const inventory = {
    version: 3,
    station: 'a',
    unit: 'lb',
    basis: 'per horn',
    positions: [{ label: '4', weight: 20 }, { label: '5' }],
    additions: [
      { station: 'a', weight: 5, quantity: 2, availability: 'always' },
      { station: 'a', weight: 1, quantity: 1, availability: 'occasional' },
      { station: 'a', weight: 10, quantity: 2, availability: 'unavailable' },
      { station: 'b', weight: 15, quantity: 1, availability: 'always' },
    ],
  }

  expect(getAvailable(inventory)).toEqual(
    [20, 21, 25, 26, 30, 31].map((weight) =>
      expect.objectContaining({
        unit: 'lb',
        basis: 'per horn',
        version: 3,
        stack: 20,
        addition: weight - 20,
        confirm: weight % 5 === 1,
      }),
    ),
  )
})

test('equipment progression uses Cable 4 positions instead of adding 2.5', () => {
  const draft = workout([8, 8, 8], { increment: 'Equipment step' })
  const equipment = {
    ...draft.plan.lift.equipment,
    station: 'west:4',
  } satisfies Draft['plan']['lift']['equipment']
  const targets = draft.plan.lift.targets.map((row) => ({ ...row, kg: 30 }))
  const results = draft.results.map((row) => ({ ...row, equipment, kg: 30 }))

  expect(
    loads({
      ...draft,
      results,
      plan: { ...draft.plan, lift: { ...draft.plan.lift, equipment, targets } },
    }),
  ).toEqual([37.5, 37.5, 37.5])
})

test('the following round starts from a matching suggestion, with a valid one-off taking priority and stale choices ignored', () => {
  const revision = buildRevision(workout([8, 8, 8]))
  const sample = sampleSchema.parse({ draft: null, revisions: [revision] })
  const planned = getPlanned(sample)
  const choice = {
    source: getSource(planned.lift),
    kg: 47.5,
    original: 52.5,
    slot: upper.lift.slot,
    policy: 'resume_unadjusted',
  } satisfies NonNullable<Draft['plan']['lift']['adjustment']>

  expect(startWorkout(planned).plan.lift.targets.map((row) => row.kg)).toEqual([
    52.5, 52.5, 52.5,
  ])
  expect(
    startWorkout(planned, choice).plan.lift.targets.map((row) => row.kg),
  ).toEqual([47.5, 47.5, 47.5])
  expect(
    startWorkout(planned, { ...choice, source: 'old' }).plan.lift.targets.map(
      (row) => row.kg,
    ),
  ).toEqual([52.5, 52.5, 52.5])
  expect(planned.id).not.toBe(upper.id)
})

test('one-off 85 recalculates to 85 or 87.5, while resume restores each original load', () => {
  const draft = workout([8, 8, 7])
  const lift = {
    ...draft.plan.lift,
    targets: draft.plan.lift.targets.map((row) => ({ ...row, kg: 87.5 })),
  }
  const run = (
    reps: number,
    policy: NonNullable<typeof lift.adjustment>['policy'],
  ) => {
    const started = startWorkout(
      { ...draft.plan, lift },
      {
        source: getSource(lift),
        kg: 85,
        original: 87.5,
        slot: lift.slot,
        policy,
      },
    )
    const results = draft.results.map((row) => ({
      ...row,
      kg: 85,
      reps: row.target === 'pull-c' ? reps : 8,
    }))

    return buildRevision({ ...started, results }).recommendation
  }

  expect(
    run(7, 'recalculate_from_actual').targets.map((row) => row.kg),
  ).toEqual([85, 85, 85])
  expect(
    run(8, 'recalculate_from_actual').targets.map((row) => row.kg),
  ).toEqual([87.5, 87.5, 87.5])
  expect(run(8, 'resume_unadjusted').targets.map((row) => row.kg)).toEqual([
    87.5, 87.5, 87.5,
  ])
  expect(run(7, 'resume_unadjusted').targets.map((row) => row.kg)).toEqual([
    87.5, 87.5, 87.5,
  ])
  expect(run(7, 'recalculate_from_actual').reason).toContain(
    'Recalculated from 85 kg',
  )
})

test('a split suggestion retains all three prior weights on resume and records deterministic versioned evidence', () => {
  const first = buildRevision(workout([8, 8, 7], { scope: 'Independently' }))
  const planned = getPlanned(
    sampleSchema.parse({ draft: null, revisions: [first] }),
  )
  const draft = startWorkout(planned, {
    source: getSource(planned.lift),
    slot: planned.lift.slot,
    kg: 45,
    original: 52.5,
    policy: 'resume_unadjusted',
  })

  const next = buildRevision(draft)

  expect(next.recommendation.targets.map((row) => row.kg)).toEqual([
    52.5, 52.5, 50,
  ])
  expect(next.recommendation.evidence).toMatchObject({
    algorithm: 1,
    source: first.operation.id,
    rule: planned.lift.rule.version,
    inventory: 1,
  })
  expect(next.recommendation.evidence?.key).toBeTruthy()
  expect(next.recommendation.evidence?.key).toEqual(
    buildRevision(draft).recommendation.evidence?.key,
  )
  expect(next.recommendation.evidence?.key).not.toEqual(
    first.recommendation.evidence?.key,
  )
})

test('split progression names the sets that advance and those that hold', () => {
  const draft = workout([8, 7, 8], { scope: 'Independently' })

  const { recommendation } = buildRevision(draft)

  expect(recommendation.reason).toBe('Increase sets 1, 3. Hold set 2.')
})
