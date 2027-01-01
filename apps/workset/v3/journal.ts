import { z } from 'zod'
import { equal } from '../sync.ts'
import { buildRevision, sampleSchema, type Sample } from './plan.ts'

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
const review = z.strictObject({
  copy: sampleSchema.shape.conflicts.removeDefault().element,
  choice: z.enum(['offline', 'synced']),
  expected: z.string().min(1),
})
export type FinishChoice = z.output<typeof review>['choice']

export const journalSchema = z
  .strictObject({
    accepted: operation.array().default([]),
    pending: operation.array().default([]),
    conflicts: sampleSchema.shape.conflicts,
    reviewed: review.array().default([]),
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
  const known = new Map(getOperations(journal).map((item) => [item.id, item]))
  const receipts = new Map(journal.accepted.map((item) => [item.id, item]))

  for (const event of events) {
    const prior = receipts.get(event.id) ?? known.get(event.id)

    if (prior && !equal(prior, event)) throw new Error('Changed receipt')

    receipts.set(event.id, event)
  }

  const accepted = Array.from(receipts.values())
  const pending = journal.pending.filter((item) => !receipts.has(item.id))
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
  const rejected = pending.filter((item) => !replay.includes(item))
  const stale = rejected[0]

  if (!stale) return { ...journal, accepted, pending }

  const { conflicts, ...copy } = getTraining(journal)
  const keys = new Set(
    rejected.flatMap(({ changes }) => changes.map(({ key }) => key)),
  )
  keys.delete('draft')
  const [key] = keys
  const finishId =
    keys.size === 1 && key?.startsWith('workout:') && !copy.draft
      ? key.slice('workout:'.length)
      : undefined

  return {
    ...journal,
    accepted,
    pending: replay,
    conflicts: [...conflicts, { ...copy, id: stale.id, finishId }],
  }
}

export function resolveFinish(
  journal: Journal,
  conflictId: string,
  expected: string,
  choice: FinishChoice,
): Journal {
  const current = getTraining(journal)
  const copy = current.conflicts.find(({ id }) => id === conflictId)
  const other = copy?.revisions.findLast(
    ({ plan }) => plan.id === copy.finishId,
  )
  const saved = current.revisions.findLast(
    ({ plan }) => plan.id === other?.plan.id,
  )

  if (!copy || !other || saved?.operation.id !== expected)
    throw new Error('Stale finish')

  const resolved = {
    ...journal,
    conflicts: journal.conflicts.filter(({ id }) => id !== conflictId),
    reviewed: [...journal.reviewed, { copy, choice, expected }],
  }

  if (choice === 'synced') return resolved

  if (!equal(other.plan, saved.plan)) throw new Error('Different prescription')

  return enqueue(resolved, {
    ...current,
    revisions: [...current.revisions, buildRevision(other, saved)],
  })
}
