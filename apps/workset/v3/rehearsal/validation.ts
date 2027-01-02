import { z } from 'zod'
import { equal } from '../../sync.ts'
import { original, selectAttachment } from '../equipment.ts'
import {
  getOutcome,
  getRecordVersions,
  getTraining,
  journalSchema,
} from '../journal.ts'
import { getLatest, getWorkout } from '../rounds.ts'
import { getOptions } from '../weights.ts'
import {
  buildRevision,
  getPlanned,
  getOpenChoice,
  getSource,
  squat,
  startWorkout,
  hasOtherSetup,
  sampleSchema,
  type Revision,
  type Sample,
  upper,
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

export function createSyncForwarder() {
  let confirmed: Accepted = []

  return async function forwardSync(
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

    const accepted = [...confirmed]
    let head = accepted.length

    do {
      const response = await send(JSON.stringify({ since: accepted.length }))

      if (!response.ok) return response

      let page: z.output<typeof journalPage>

      try {
        page = journalPage.parse(await response.json())
      } catch {
        return new Response(null, { status: 502 })
      }

      if (page.head < head) return new Response(null, { status: 502 })

      accepted.push(...page.events)

      head = page.head

      if (
        accepted.length > head ||
        (!page.events.length && accepted.length < head)
      )
        return new Response(null, { status: 502 })
    } while (accepted.length < head)

    const ids = new Set(accepted.map((event) => event.id))

    if (ids.size !== accepted.length) return new Response(null, { status: 502 })

    try {
      getRecordVersions(accepted)
    } catch {
      return new Response(null, { status: 502 })
    }

    if (accepted.length < confirmed.length)
      return new Response(null, { status: 409 })
    if (accepted.length > confirmed.length) confirmed = accepted
    if (ids.has(request.id)) return send(body)
    if (since !== accepted.length) return new Response(null, { status: 409 })
    if (!validChanges(request, { ...journalSchema.parse({}), accepted }))
      return new Response(null, { status: 400 })

    return send(body)
  }
}

export function isValidSync(body: string, accepted: Accepted = []) {
  try {
    const { request } = requestSchema.parse(JSON.parse(body))

    return !request || validChanges(request, journalSchema.parse({ accepted }))
  } catch {
    return false
  }
}

function validSetup(sample: Sample, value: unknown) {
  const entries = sampleSchema.shape.configured.parse(value)
  const next = entries.at(-1)

  if (!next || !equal(entries.slice(0, -1), sample.configured)) return false

  const { equipment, kg, prescription, after } = next
  const { station, width, palms, attachment, cue } = equipment
  const expected = selectAttachment(
    { ...original, station, width, palms, cue },
    attachment,
  )

  if (station === 'rack' || !equal(equipment, expected)) return false

  const options = getOptions(equipment, kg)

  return (
    after === getLatest(sample, upper.lift.slot)?.operation.id &&
    !sample.configured.some((item) => item.prescription === prescription) &&
    (!options.length || options.some((row) => row.stack + row.addition === kg))
  )
}

function validAdjustment(sample: Sample, value: unknown) {
  const entries = sampleSchema.shape.choices.parse(value)
  const next = entries.at(-1)

  if (!next || !equal(entries.slice(0, -1), sample.choices)) return false
  if (next.revision !== entries.length || next.previous || next.unit !== 'kg')
    return false

  if (next.cancelled) {
    const open = getOpenChoice(sample, next.slot)

    return (
      !!open &&
      equal(next, { ...open, cancelled: true, revision: entries.length })
    )
  }

  const planned = getPlanned(sample)
  const lower = next.slot === squat.slot
  const { lift } = lower ? getWorkout(sample, planned) : planned
  const ids = lower ? [squat.slot] : lift.targets.map(({ id }) => id)

  if (
    next.slot !== lift.slot ||
    next.source !== getSource(lift) ||
    next.original !== lift.targets[0]?.kg ||
    !equal(next.affected, ids)
  )
    return false

  if (!next.selection) return !getOptions(lift.equipment, next.kg).length

  const { calculated, stack, addition, version } = next.selection

  return (
    equal(next.selection.ids, ids) &&
    next.kg === stack + addition &&
    getOptions(lift.equipment, calculated).some(
      (row) =>
        row.stack === stack &&
        row.addition === addition &&
        row.version === version,
    )
  )
}

function validField(sample: Sample, key: string, value: unknown) {
  switch (key) {
    case 'configured':
      return validSetup(sample, value)
    case 'choices':
      return validAdjustment(sample, value)
    case 'blocks':
    case 'closed':
    case 'sessions': {
      const entries = sampleSchema.shape[key].parse(value)

      return entries.length > 0 && equal(entries.slice(0, -1), sample[key])
    }
    case 'rules': {
      const { rules } = sample
      const entries = sampleSchema.shape.rules.parse(value)

      return (
        entries.at(-1)?.rule.version === rules.length + 2 &&
        equal(entries.slice(0, -1), rules)
      )
    }

    case 'preferences':
      return sampleSchema.shape.preferences.safeParse(value).success
    case 'next':
    case 'freestyle':
      return value === null || sampleSchema.shape[key].safeParse(value).success
    default:
      return false
  }
}

function validChanges(
  request: Accepted[number],
  journal: z.output<typeof journalSchema>,
) {
  try {
    const { accepted } = journal
    const current = getTraining(journal)

    return request.changes.every(({ key, value }) => {
      if (key !== 'draft' && !key.startsWith('workout:'))
        return validField(current, key, value)

      if (value === null)
        return (
          key === 'draft' || !!getOutcome(current, key.slice('workout:'.length))
        )

      const index =
        key === 'draft'
          ? -1
          : accepted.findIndex((event) =>
              event.changes.some((item) => item.key === key),
            )
      const sample =
        index < 0
          ? current
          : getTraining({ ...journal, accepted: accepted.slice(0, index) })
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
