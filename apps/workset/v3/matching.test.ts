import { expect, test } from 'vitest'
import { historySchema, matches, original, setupSchema } from './equipment.ts'
import { getProfile } from './plan.ts'

test('the same tower and grip in Upper B do not inherit Upper A loads or results', () => {
  const upperB = { ...original, role: 'upper-b:pull' }

  expect(getProfile(upperB)).toEqual({ kg: undefined, last: undefined })
  expect(getProfile(original)).toEqual({ kg: 50, last: '50 kg × 8 / 8 / 7' })
})

test('a paired attachment keeps its own history even on the same bar and tower', () => {
  const pair = { ...original, attachmentCount: 2 }

  expect(getProfile(pair).kg).toBeUndefined()
})

test('a second cable or stack cannot borrow a single cable stack result', () => {
  const twoCables = { ...original, cableCount: 2 }
  const twoStacks = { ...original, stackCount: 2 }

  expect(getProfile(twoCables).last).toBeUndefined()
  expect(getProfile(twoStacks).last).toBeUndefined()
})

test('a different exercise, load basis or unit cannot reuse a pulldown stack reading', () => {
  const incompatible = [
    { exercise: 'assisted-pull-up' },
    { basis: 'per-hand' },
    { unit: 'lb' },
  ]

  const loads = incompatible.map(
    (change) => getProfile({ ...original, ...change }).kg,
  )

  expect(loads).toEqual([undefined, undefined, undefined])
})

test('prescribed execution separates histories while seat cues and display renames retain the load', () => {
  const changes = [
    { stanceId: 'wide-heels-raised' },
    { supportId: 'chest-pad' },
    { positionId: 'kneeling' },
    { coordination: 'alternating' },
    { rangeId: 'lengthened' },
    { tempoId: 'explode-then-3s-down' },
    { leverageId: 'high-cable' },
    { angleId: 'bench-a:4' },
  ]
  const renamed = { ...original, name: 'North tower', cue: 'Seat 4' }

  const matches = changes.filter(
    (change) => getProfile({ ...original, ...change }).kg,
  )

  expect(matches).toEqual([])
  expect(getProfile(renamed).kg).toBe(50)
})

test('equivalent pauses entered twice count once while a longer pause changes history', () => {
  const pause = { phase: 'return', position: 'top', seconds: 1, every: 2 }
  const single = setupSchema.parse({ ...original, pauses: [pause] })
  const longer = setupSchema.parse({
    ...original,
    pauses: [{ ...pause, seconds: 2 }],
  })

  const duplicate = setupSchema.parse({
    ...original,
    pauses: [pause, { ...pause }],
  })

  expect(duplicate.pauses).toEqual([pause])
  expect(matches(single, duplicate)).toBe(true)
  expect(matches(single, longer)).toBe(false)
})

test('rope and straight-bar pushdowns on identical physical towers match only their own hardware despite renames', () => {
  const cable = {
    ...original,
    exercise: 'cable-triceps-pushdown',
    role: 'push:arms',
    attachment: 'rope',
    station: 'gym:001',
    stationName: 'Cable',
    model: 'Dual',
  }
  const rope = historySchema.parse(cable)
  const renamed = historySchema.parse({ ...cable, stationName: 'North' })
  const other = historySchema.parse({ ...cable, station: 'gym:002' })
  const bar = historySchema.parse({ ...cable, attachment: 'straight' })

  expect(matches(rope, renamed)).toBe(true)
  expect(matches(rope, other)).toBe(false)
  expect(matches(rope, bar)).toBe(false)
})

test('measuring the same bench notch and classifying emphasis preserve history, unlike new angles and explicit variations', () => {
  const bench = {
    ...original,
    exercise: 'incline-dumbbell-press',
    family: 'bench',
    angleId: 'bench-b:4',
  }
  const notch = historySchema.parse(bench)
  const measured = historySchema.parse({
    ...bench,
    degrees: 30,
    emphasis: 'upper chest',
    cue: 'Seat 3',
  })
  const variation = historySchema.parse({
    ...bench,
    variationId: 'upper-chest',
  })
  const next = historySchema.parse({
    ...bench,
    angleId: 'bench-b:5',
    degrees: 45,
  })
  const smith = historySchema.parse({
    ...bench,
    exercise: 'incline-smith-press',
  })

  expect(matches(notch, measured)).toBe(true)
  expect(matches(notch, variation)).toBe(false)
  expect(matches(notch, next)).toBe(false)
  expect(matches(notch, smith)).toBe(false)
})

test('without a stable notch reference, distinct prescribed angles keep separate results', () => {
  const incline = historySchema.parse({ ...original, degrees: 30 })
  const steep = historySchema.parse({ ...original, degrees: 45 })

  expect(matches(incline, steep)).toBe(false)
})

test('assistance amounts and load per horn stay with results while resistance modes and loading positions split history', () => {
  const assisted = {
    ...original,
    resistance: 'machine-assisted',
    assistance: 40,
  }
  const lighter = historySchema.parse({ ...assisted, assistance: 35 })
  const band = historySchema.parse({ ...assisted, resistance: 'band-assisted' })
  const low = historySchema.parse({
    ...original,
    horns: { left: 20, right: 20 },
  })
  const heavier = historySchema.parse({
    ...original,
    horns: { right: 25, left: 25 },
  })
  const high = historySchema.parse({
    ...original,
    horns: { upperLeft: 20, upperRight: 20 },
  })

  expect(matches(historySchema.parse(assisted), lighter)).toBe(true)
  expect(matches(lighter, band)).toBe(false)
  expect(matches(low, heavier)).toBe(true)
  expect(matches(low, high)).toBe(false)
  expect(heavier.horns).toEqual({ left: 25, right: 25 })
})

test('unknown grip, station or basis stays outside confirmed setup matching', () => {
  const unknowns = [
    { width: undefined },
    { palms: undefined },
    { station: undefined },
    { basis: undefined },
    { attachment: undefined },
  ]

  const eligible = unknowns.filter(
    (fields) => historySchema.safeParse({ ...original, ...fields }).success,
  )

  expect(eligible).toEqual([])
})

test('the same wide overhand lat bar on Tower 1 restores its own 35 kg performance', () => {
  const setup = setupSchema.parse({
    ...original,
    station: 'central:1',
    attachment: 'lat',
    palms: 'Overhand',
  })

  expect(getProfile(setup)).toEqual({ kg: 35, last: '35 kg × 8 / 7 / 6' })
})
