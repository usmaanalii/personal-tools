import { z } from 'zod'
import { equal } from '../../sync.ts'
import { getTraining, journalSchema } from '../journal.ts'
import { getWorkout } from '../rounds.ts'
import { getOptions } from '../weights.ts'
import {
  buildRevision,
  getPlanned,
  getOpenChoice,
  startWorkout,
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

type Accepted = z.output<typeof journalSchema>['accepted']

function getPrescriptions(extras: Revision['extras']) {
  return extras
    .filter((entry) => entry.name)
    .map(({ results, next, ...plan }) => plan)
}

const journalPage = z.strictObject({
  head: z.int().nonnegative(),
  receipt: z.null(),
  events: journalSchema.shape.accepted.removeDefault(),
})

export async function forwardSync(
  body: string,
  send: (payload: string) => Promise<Response>,
) {
  let input: z.output<typeof requestSchema>

  try {
    input = requestSchema.parse(JSON.parse(body))
  } catch {
    return new Response(null, { status: 400 })
  }

  const { request, since } = input

  if (!request) return send(body)

  const accepted: Accepted = []
  let head: number

  do {
    const response = await send(JSON.stringify({ since: accepted.length }))

    if (!response.ok) return response

    let page: z.output<typeof journalPage>

    try {
      page = journalPage.parse(await response.json())
    } catch {
      return new Response(null, { status: 502 })
    }

    if (page.events.some((event) => event.id === request.id)) return send(body)

    accepted.push(...page.events)

    head = page.head

    if (
      accepted.length > head ||
      (!page.events.length && accepted.length < head)
    )
      return new Response(null, { status: 502 })
  } while (accepted.length < head)

  if (since !== accepted.length) return new Response(null, { status: 409 })
  if (!validChanges(request, accepted))
    return new Response(null, { status: 400 })

  return send(body)
}

export function isValidSync(body: string, accepted: Accepted = []) {
  try {
    const { request } = requestSchema.parse(JSON.parse(body))

    return !request || validChanges(request, accepted)
  } catch {
    return false
  }
}

function validChanges(request: Accepted[number], accepted: Accepted) {
  try {
    return request.changes.every(({ key, value }) => {
      if (value === null || (key !== 'draft' && !key.startsWith('workout:')))
        return true

      const index =
        key === 'draft'
          ? -1
          : accepted.findIndex((event) =>
              event.changes.some((item) => item.key === key),
            )
      const history = index < 0 ? accepted : accepted.slice(0, index)
      const sample = getTraining(journalSchema.parse({ accepted: history }))
      const workout = getWorkout(sample, getPlanned(sample))
      const choice = getOpenChoice(sample, workout.lift.slot)
      const skipped = skip.safeParse(value)

      if (key !== 'draft' && skipped.success) {
        const { id, name, round } = skipped.data

        return (
          key === `workout:${id}` &&
          id === workout.id &&
          name === workout.name &&
          round === workout.round
        )
      }

      const saved = key === 'draft' ? undefined : finish.parse(value)
      const submitted = saved ?? sampleSchema.shape.draft.parse(value)

      if (!submitted) return false

      const warmups =
        sample.preferences.warmups === 'Use plan' ||
        (sample.preferences.warmups === 'Ask each time' &&
          submitted.plan.warmups)
      const expected =
        sample.draft ?? startWorkout({ ...workout, warmups }, choice)
      const plan = JSON.parse(JSON.stringify(expected.plan))

      if (!equal(submitted.plan, plan)) return false
      if (
        !equal(
          getPrescriptions(submitted.extras),
          getPrescriptions(expected.extras),
        )
      )
        return false
      if (!saved) return true

      if (
        !validSets({
          targets: saved.plan.lift.targets,
          results: saved.results,
        }) ||
        !saved.extras.every(validSets)
      )
        return false

      const calculated = buildRevision(saved)

      return (
        saved.status === calculated.status &&
        saved.extras.every(
          (entry, index) => entry.next === calculated.extras[index]?.next,
        ) &&
        matchesRecommendation(saved, calculated)
      )
    })
  } catch {
    return false
  }
}
