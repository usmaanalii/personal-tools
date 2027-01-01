import { getExercises, type Sample, type Revision } from './plan.ts'
import { getLabel, getAttachment, setupSchema } from './equipment.ts'

export const split = ['Upper A', 'Lower A', 'Upper B', 'Lower B']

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

export function getBaseLift(sample: Sample, index: number) {
  const lifts = [
    buildLift('lower-a:squat', 'Squat', 100),
    buildLift('upper-b:press', 'Bench Press', 75),
    buildLift('lower-b:deadlift', 'Deadlift', 110),
  ]
  const lift = lifts[index - 1]

  if (!lift) throw new Error('Missing workout')

  const prior = getLatest(sample, lift.slot)

  return {
    ...lift,
    targets: prior?.recommendation.targets ?? lift.targets,
    suggestion: prior?.operation.id,
  }
}

export function getWorkout(
  sample: Sample,
  planned: Revision['plan'],
): Revision['plan'] {
  const { id, name, index, round, day, block } = getPosition(sample)

  if (!day && !index) return planned

  const sessions = getSessions(sample).flatMap(getExercises)
  const [lift, ...others] = day?.lifts.map((item) => {
    const prior = sessions.findLast(
      (row) =>
        row.plan.lift.slot === item.slot &&
        row.plan.lift.prescription === item.prescription,
    )

    if (!prior) return item

    return {
      ...item,
      targets: prior.recommendation.targets,
      suggestion: prior.operation.id,
    }
  }) ?? [getBaseLift(sample, index)]

  if (!lift) throw new Error('Missing exercise')

  const remaining = others.map((item) => ({
    name: item.name,
    slot: item.slot,
    scheme: `${item.targets.length} × ${item.min}–${item.max}`,
    kg: item.targets[0]?.kg ?? 0,
  }))

  return {
    ...planned,
    id,
    name,
    round,
    lift,
    others,
    remaining,
    blockName: block?.name,
    order: index,
  }
}

export function getPosition(sample: Sample) {
  const resolved = new Set([
    ...sample.skips.map((row) => row.id),
    ...sample.revisions.map((row) => row.plan.id),
  ])
  const blockId = sample.blocks.at(-1)?.id ?? 'base'
  const first = blockId === 'base' ? 5 : 1

  for (let round = first; round <= first + resolved.size; round++) {
    const block = sample.blocks.findLast(
      (item) => item.id === blockId && item.effective <= round,
    )
    const days =
      block?.days ??
      split.map((name) => ({ name, id: name.toLowerCase().replace(' ', '-') }))
    const index = days.findIndex(
      (day) => !resolved.has(`${blockId}:r${round}:${day.id}`),
    )
    const entry = days[index]

    if (entry)
      return {
        name: entry.name,
        round,
        index,
        block,
        day: block?.days[index],
        id: `${blockId}:r${round}:${entry.id}`,
      }
  }

  throw new Error('No open occurrence')
}

export function getLocalDate(at: number) {
  return {
    date: new Date(at).toLocaleDateString('sv-SE'),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}
