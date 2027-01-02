import { z } from 'zod'
import { equal } from '../../sync.ts'
import { journalSchema } from '../journal.ts'
import { getOptions } from '../weights.ts'
import {
  buildRevision,
  hasOtherSetup,
  sampleSchema,
  type Revision,
} from '../plan.ts'

const requestSchema = z.strictObject({
  since: z.int().nonnegative(),
  request: journalSchema.shape.pending.removeDefault().element.optional(),
})
const finish = sampleSchema.shape.revisions.removeDefault().element
const skip = sampleSchema.shape.skips.removeDefault().element

function validSets({
  targets,
  results,
}: Pick<Revision['extras'][number], 'targets' | 'results'>) {
  const planned = new Set(targets.map((row) => row.id))
  const logged = new Set(results.map((row) => row.target))

  return (
    planned.size === targets.length &&
    logged.size === results.length &&
    results.every((row) => planned.has(row.target) !== Boolean(row.additional))
  )
}

function matchesRecommendation(saved: Revision, expected: Revision) {
  const { decisions, selections } = saved.recommendation
  const { lift } = saved.plan
  const working = saved.results.filter((row) => !row.additional)
  const targets = expected.recommendation.targets
  const proposed = new Map(targets.map(({ id, kg }) => [id, kg]))

  if (new Set(decisions.map((row) => row.id)).size !== decisions.length)
    return false

  for (const { id, kg, reason } of decisions) {
    const actual = working.find((row) => row.target === id)
    const target = lift.targets.find((row) => row.id === id)
    const planned = proposed.get(id)

    if (
      !actual ||
      !target ||
      !planned ||
      actual.kg <= target.kg ||
      working.length !== lift.targets.length ||
      hasOtherSetup(saved)
    )
      return false

    const options = new Map([
      ['Continue planned progression', planned],
      ['Keep the weight I used', actual.kg],
      ['Progress from my result', actual.kg + planned - target.kg],
      ['Choose another weight', kg],
    ])

    if (options.get(reason) !== kg) return false

    proposed.set(id, kg)
  }

  const selected = new Map<string, number>()

  for (const { ids, calculated, stack, addition, version } of selections) {
    const group = targets.filter((row) => proposed.get(row.id) === calculated)
    const available = getOptions(lift.equipment, calculated).some(
      (option) =>
        option.stack === stack &&
        option.addition === addition &&
        option.version === version,
    )

    if (
      !available ||
      !ids.length ||
      !equal(
        ids,
        group.map((row) => row.id),
      )
    )
      return false

    for (const id of ids) selected.set(id, stack + addition)
  }

  if (
    decisions.some(
      ({ id, kg }) =>
        !selected.has(id) && getOptions(lift.equipment, kg).length,
    )
  )
    return false

  return equal(saved.recommendation, {
    ...expected.recommendation,
    decisions,
    selections,
    targets: targets.map((row) => ({
      ...row,
      kg: selected.get(row.id) ?? proposed.get(row.id),
    })),
  })
}

export function isValidSync(body: string) {
  try {
    const { request } = requestSchema.parse(JSON.parse(body))

    if (!request) return true

    return request.changes.every(({ key, value }) => {
      if (!key.startsWith('workout:') || value === null) return true

      const skipped = skip.safeParse(value)

      if (skipped.success) return key === `workout:${skipped.data.id}`

      const saved = finish.parse(value)

      if (
        !validSets({
          targets: saved.plan.lift.targets,
          results: saved.results,
        }) ||
        !saved.extras.every(validSets)
      )
        return false

      const expected = buildRevision(saved)

      return (
        saved.status === expected.status &&
        saved.extras.every(
          (entry, index) => entry.next === expected.extras[index]?.next,
        ) &&
        matchesRecommendation(saved, expected)
      )
    })
  } catch {
    return false
  }
}
