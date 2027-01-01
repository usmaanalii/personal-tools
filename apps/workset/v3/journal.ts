import { z } from 'zod'
import { sampleSchema, type Sample } from './plan.ts'

const operation = z.strictObject({
  id: z.uuid(),
  changes: z
    .array(
      z.strictObject({
        key: z.string().min(1),
        base: z.uuid().nullable(),
        value: z.json(),
      }),
    )
    .min(1),
})
export const journalSchema = z
  .strictObject({
    accepted: operation.array().default([]),
    pending: operation.array().default([]),
    conflicts: sampleSchema.shape.conflicts,
  })
  .refine(({ accepted, pending }) => {
    const ids = [...accepted, ...pending].map((item) => item.id)

    return new Set(ids).size === ids.length
  }, 'Duplicate operation')
type Journal = z.output<typeof journalSchema>

function getRecords(sample: Sample) {
  const { queue, conflicts, version, revisions, skips, ...fields } = sample

  return new Map<string, unknown>([
    ...Object.entries(fields),
    ...revisions.map((item): [string, unknown] => [
      'workout:' + item.plan.id,
      item,
    ]),
    ...skips.map((item): [string, unknown] => ['workout:' + item.id, item]),
  ])
}

function getOperations(journal: Journal) {
  return [...journal.accepted, ...journal.pending]
}

export function getTraining(journal: Journal): Sample {
  const operations = getOperations(journal)
  const entries = operations.flatMap((item) => item.changes)
  const workouts = entries
    .filter(
      ({ key, value }, index) =>
        key.startsWith('workout:') &&
        value &&
        entries.findLastIndex((row) => row.key === key && row.value === null) <
          index,
    )
    .map(({ value }) => value)
  const revisions = workouts.filter(
    (value) => value && typeof value === 'object' && 'plan' in value,
  )
  const fields = entries.filter(({ key }) => !key.startsWith('workout:'))
  const skips = workouts.filter((value) => !revisions.includes(value))

  return sampleSchema.parse({
    draft: null,
    ...Object.fromEntries(
      fields.map(({ key, value }) => [
        key,
        key === 'draft' ? value : (value ?? undefined),
      ]),
    ),
    version: operations.length,
    revisions,
    skips,
    conflicts: journal.conflicts,
  })
}

export function enqueue(
  journal: Journal,
  next: Sample,
  deletedWorkout?: string,
): Journal {
  const before = getRecords(getTraining(journal))
  const operations = getOperations(journal)
  const after = getRecords(next)
  const keys = new Set([...before.keys(), ...after.keys()])
  const changes = Array.from(keys).flatMap((key) => {
    const removed = key === 'workout:' + deletedWorkout

    if (!removed && key.startsWith('workout:') && !after.has(key)) return []

    const value = removed ? null : after.get(key)

    if (JSON.stringify(before.get(key)) === JSON.stringify(value)) return []

    const prior = operations.findLast((item) =>
      item.changes.some((change) => change.key === key),
    )

    return [{ key, value: value ?? null, base: prior?.id ?? null }]
  })
  const item = operation.parse({
    id: crypto.randomUUID(),
    changes: JSON.parse(JSON.stringify(changes)),
  })

  return { ...journal, pending: [...journal.pending, item] }
}

export function receive(
  journal: Journal,
  events: Journal['accepted'],
): Journal {
  const accepted = [...journal.accepted, ...events]
  const ids = new Set(accepted.map((item) => item.id))

  const pending = journal.pending.filter((item) => !ids.has(item.id))
  const latest = new Map(
    accepted.flatMap(({ id, changes }) =>
      changes.map(({ key }): [string, string] => [key, id]),
    ),
  )
  const replay = pending.filter(({ id, changes }) => {
    const valid = changes.every(
      ({ key, base }) => (latest.get(key) ?? null) === base,
    )

    if (!valid) return false

    for (const { key } of changes) latest.set(key, id)

    return true
  })
  const stale = pending.find((item) => !replay.includes(item))

  if (!stale) return { ...journal, accepted, pending }

  const { conflicts, ...copy } = getTraining(journal)

  return {
    accepted,
    pending: replay,
    conflicts: [...conflicts, { ...copy, id: stale.id }],
  }
}
