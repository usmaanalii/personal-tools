import type { Sample, Revision } from './plan.ts'
import { getLabel, getAttachment, setupSchema } from './equipment.ts'

const split = ['Upper A', 'Lower A', 'Upper B', 'Lower B']

export function getOrder(name: string) {
  return split.indexOf(name)
}

export function getSessions(sample: Sample) {
  return Array.from(
    new Map(sample.revisions.map((row) => [row.plan.id, row])).values(),
  )
}

export function getLatest(sample: Sample, slot: string) {
  return getSessions(sample).findLast((row) => row.plan.lift.slot === slot)
}

export function buildLift(
  slot: string,
  name: string,
  kg: number,
  max = 8,
): Revision['plan']['lift'] {
  const equipment = setupSchema.parse({
    station: 'rack',
    role: slot,
    exercise: name,
    basis: 'total',
  })

  return {
    slot,
    name,
    equipment,
    setup: getLabel(equipment),
    attachment: getAttachment(equipment),
    prescription: name === 'Squat' ? 'squat-v1' : slot,
    group: 'working',
    min: 6,
    max,
    rule: {
      version: 1,
      method: 'Double progression',
      scope: 'Together',
      step: 2.5,
    },
    targets: [1, 2, 3].map((n) => ({ id: `${slot}:${n}`, kg, side: 'both' })),
  }
}

export function getWorkout(sample: Sample, planned: Revision['plan']) {
  const { id, name, index, round } = getPosition(sample)

  if (!index) return planned

  const lifts = [
    buildLift('lower-a:squat', 'Squat', 100),
    buildLift('upper-b:press', 'Bench Press', 75),
    buildLift('lower-b:deadlift', 'Deadlift', 110),
  ]
  const lift = lifts[index - 1]

  if (!lift) throw new Error('Missing workout')

  const prior = getLatest(sample, lift.slot)

  return {
    ...planned,
    id,
    round,
    name,
    remaining: [],
    lift: {
      ...lift,
      targets: prior?.recommendation.targets ?? lift.targets,
      suggestion: prior?.operation.id,
    },
  }
}

export function getPosition(sample: Sample) {
  const resolved = new Set([
    ...sample.skips.map((row) => row.id),
    ...sample.revisions.map((row) => row.plan.id),
  ])
  const positions = Array.from({ length: resolved.size + 1 }, (_, offset) => {
    const index = offset % split.length
    const round = 5 + Math.floor(offset / split.length)
    const name = split[index]

    if (!name) throw new Error('Missing split workout')

    return {
      name,
      round,
      index,
      id: `base:r${round}:${name.toLowerCase().replace(' ', '-')}`,
    }
  })
  const next = positions.find((row) => !resolved.has(row.id))

  if (!next) throw new Error('No open occurrence')

  return next
}

export function getLocalDate(at: number) {
  return {
    date: new Date(at).toLocaleDateString('sv-SE'),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}
