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
  applied: z.uuid().optional(),
})
export type FinishChoice = z.output<typeof review>['choice']
export type FinishAction = FinishChoice | 'undo'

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
  const fields = entries.filter(({ key }) => !key.startsWith('workout:'))
  const resets = new Map<string, number>()
  const skipped = new Map<string, number>()

  for (const [index, { key, value }] of entries.entries()) {
    if (!key.startsWith('workout:')) continue

    skipped.delete(key)

    if (value && typeof value === 'object' && 'plan' in value) continue

    resets.set(key, index)

    if (value !== null) skipped.set(key, index)
  }

  const revisions = entries
    .filter(
      ({ key }, index) =>
        key.startsWith('workout:') && index > (resets.get(key) ?? -1),
    )
    .map(({ value }) => value)
  const skips = entries
    .filter(({ key }, index) => skipped.get(key) === index)
    .map(({ value }) => value)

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
  const after = getRecords(sampleSchema.parse(JSON.parse(JSON.stringify(next))))
  const keys = new Set([...before.keys(), ...after.keys()])
  const changes = Array.from(keys).flatMap((key) => {
    const removed = key === 'workout:' + deletedWorkout

    if (!removed && key.startsWith('workout:') && !after.has(key)) return []

    const value = removed ? null : after.get(key)

    if (equal(before.get(key), value)) return []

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

export function getRecordVersions(receipts: Journal['accepted']) {
  const latest = new Map<string, string>()

  for (const { id, changes } of receipts) {
    for (const { key, base } of changes) {
      if (base === id || base !== (latest.get(key) ?? null))
        throw new Error('Invalid base')

      latest.set(key, id)
    }
  }

  return latest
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
  const latest = getRecordVersions(accepted)
  const synced = getTraining({ ...journal, accepted, pending: [] })
  const replay = pending.filter(({ id, changes }) => {
    const valid = changes.every(({ key, base, value }) => {
      if ((latest.get(key) ?? null) !== base) return false
      if (key !== 'draft' || !value) return true

      const draft = sampleSchema.shape.draft.parse(value)

      return !getOutcome(synced, draft?.plan.id)
    })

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
  const draftRejected = keys.delete('draft')
  const ids = [...keys]
    .filter((key) => key.startsWith('workout:'))
    .map((key) => key.slice('workout:'.length))
  const reviews = ids.map((finishId) => ({
    ...copy,
    id: ids.length === 1 ? stale.id : `${stale.id}:${finishId}`,
    finishId,
  }))
  const unresolved =
    (draftRejected && copy.draft) || !ids.length || keys.size > ids.length
      ? [{ ...copy, id: `snapshot:${stale.id}` }]
      : []

  const merged = {
    ...journal,
    accepted,
    pending: replay,
    conflicts: [...conflicts, ...reviews, ...unresolved],
  }

  const current = getTraining(merged)
  const id = current.draft?.plan.id

  if (!id || !getOutcome(current, id)) return merged

  const completed = rejected.some(
    ({ changes }) =>
      changes.some(({ key }) => key === `workout:${id}`) &&
      changes.some(
        ({ key, value, base }) =>
          key === 'draft' && value === null && base === latest.get(key),
      ),
  )

  if (!completed) return merged

  return enqueue(merged, { ...current, draft: null })
}

export function getOutcome(
  sample: Pick<Sample, 'revisions' | 'skips'>,
  id: string | undefined,
) {
  return (
    sample.revisions.findLast(({ plan }) => plan.id === id) ??
    sample.skips.findLast((skip) => skip.id === id)
  )
}

export function getExpected(
  outcome: NonNullable<ReturnType<typeof getOutcome>>,
) {
  if ('plan' in outcome) return outcome.operation.id

  return `${outcome.id}:skip:${outcome.at}`
}

export function resolveFinish(
  journal: Journal,
  conflictId: string,
  expected: string,
  choice: FinishChoice,
): Journal {
  const current = getTraining(journal)
  const copy = current.conflicts.find(({ id }) => id === conflictId)
  const other = copy && getOutcome(copy, copy.finishId)
  const saved = getOutcome(current, copy?.finishId)

  if (!copy || !other || !saved || getExpected(saved) !== expected)
    throw new Error('Stale finish')

  const changed = choice === 'offline' && !equal(other, saved)
  const resolved = changed ? replaceOutcome(journal, other, saved) : journal
  const applied = changed ? resolved.pending.at(-1)?.id : undefined

  return {
    ...resolved,
    conflicts: journal.conflicts.filter(({ id }) => id !== conflictId),
    reviewed: [...journal.reviewed, { copy, choice, expected, applied }],
  }
}

export function undoFinish(journal: Journal, conflictId: string): Journal {
  const item = journal.reviewed.findLast(({ copy }) => copy.id === conflictId)
  const id = item?.copy.finishId

  if (!item || !id) throw new Error('Missing review')

  const restored = {
    ...journal,
    conflicts: [...journal.conflicts, item.copy],
    reviewed: journal.reviewed.filter((entry) => entry !== item),
  }

  if (!item.applied) return restored

  const operations = getOperations(journal)
  const index = operations.findLastIndex((entry) =>
    entry.changes.some((change) => change.key === `workout:${id}`),
  )

  if (operations[index]?.id !== item.applied) throw new Error('Stale review')

  const prior = getTraining({
    ...journal,
    accepted: operations.slice(0, index),
    pending: [],
  })
  const before = getOutcome(prior, id)
  const current = getOutcome(getTraining(journal), id)

  if (!before || !current) throw new Error('Missing workout')

  return replaceOutcome(restored, before, current)
}

export type Outcome = NonNullable<ReturnType<typeof getOutcome>>

function replaceOutcome(resolved: Journal, other: Outcome, saved: Outcome) {
  const current = getTraining(resolved)

  if (!('plan' in other))
    return enqueue(resolved, {
      ...current,
      skips: [...current.skips, other],
      revisions: current.revisions.filter(({ plan }) => plan.id !== other.id),
    })

  if (!('plan' in saved))
    return enqueue(resolved, {
      ...current,
      skips: current.skips.filter((skip) => skip.id !== saved.id),
      revisions: [...current.revisions, other],
    })

  if (!equal(other.plan, saved.plan)) throw new Error('Different prescription')

  return enqueue(resolved, {
    ...current,
    revisions: [...current.revisions, buildRevision(other, saved)],
  })
}
