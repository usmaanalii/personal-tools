import { useState } from 'react'
import { getOptions } from './weights.ts'
import type { Setup } from './equipment.ts'
import { Row, primary } from './controls.tsx'
import {
  buildRevision,
  hasOtherSetup,
  type Draft,
  type Revision,
} from './plan.ts'

type Selection = Revision['recommendation']['selections'][number]

export function ChooseLoad({
  equipment,
  ids,
  calculated,
  choose,
}: {
  equipment: Setup
  ids: string[]
  calculated: number
  choose: (item: Selection) => void
}) {
  return (
    <section>
      <h2 className="text-2xl font-bold">Choose a load</h2>

      <p className="rounded-xl bg-tint p-3 text-action">
        Calculated · {calculated} kg · {ids.length} matching sets
      </p>

      {getOptions(equipment, calculated).map(({ stack, addition, version }) => (
        <Row
          key={stack + addition}
          title={addition ? `Use ${calculated} kg` : `${stack} kg`}
          note={
            addition
              ? stack +
                ' kg stack + ' +
                addition +
                ' kg plate · Confirm available'
              : 'Available'
          }
          onClick={() => choose({ ids, calculated, stack, addition, version })}
        />
      ))}
    </section>
  )
}

export function ReviewTargets({
  draft,
  save,
  saving,
  prior,
}: {
  draft: Draft
  save: (revision: Revision) => void
  saving: boolean
  prior?: Revision
}) {
  const [decisions, setDecisions] = useState<
    Revision['recommendation']['decisions']
  >([])
  const revision = buildRevision(draft, prior)
  const {
    recommendation,
    plan: { lift },
    results,
  } = revision
  const higher = lift.targets.flatMap((target, index) => {
    const result = results.find((row) => row.target === target.id)

    if (
      !result ||
      result.kg <= target.kg ||
      hasOtherSetup(draft) ||
      results.filter((row) => !row.additional).length !== lift.targets.length
    )
      return []

    const planned = recommendation.targets[index]?.kg ?? target.kg

    return [
      {
        ...target,
        actual: result.kg,
        number: index + 1,
        planned,
        progress: result.kg + planned - target.kg,
      },
    ]
  })
  const pending = higher.filter(
    (row) => !decisions.some((choice) => choice.id === row.id),
  )
  const [first] = pending
  const [all, setAll] = useState(false)
  const [selections, setSelections] = useState<
    Revision['recommendation']['selections']
  >([])

  if (first) {
    const affected = all ? pending : [first]
    const choose = (
      reason: string,
      key: 'planned' | 'actual' | 'progress' | number,
    ) =>
      setDecisions([
        ...decisions,
        ...affected.map((row) => ({
          id: row.id,
          kg: typeof key === 'number' ? key : row[key],
          reason,
        })),
      ])
    const option = (title: string, key: 'planned' | 'actual' | 'progress') => (
      <Row
        title={title}
        note={`${affected.map((row) => row[key]).join(' / ')} kg`}
        onClick={() => choose(title, key)}
      />
    )

    return (
      <section key={first.id}>
        <h2 className="text-xl font-bold">You lifted more</h2>

        <p className="rounded-xl bg-tint p-3 text-action">
          Set {first.number} · {first.actual} kg logged · Planned {first.kg} kg
        </p>

        {pending.length > 1 && (
          <button
            type="button"
            className="mt-2 min-h-11 rounded-xl border border-line px-3 aria-pressed:bg-tint"
            aria-pressed={all}
            onClick={() => setAll(!all)}
          >
            All heavier sets
          </button>
        )}

        {option('Continue planned progression', 'planned')}

        {option('Keep the weight I used', 'actual')}

        {option('Progress from my result', 'progress')}

        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            choose(
              'Choose another weight',
              Number(new FormData(event.currentTarget).get('kg')),
            )
          }}
        >
          <label>
            Custom kg
            <input
              className="ml-3 min-h-11 w-24 rounded-xl border border-line p-2"
              type="number"
              name="kg"
              min="0.01"
              step="0.01"
              required
            />
          </label>

          <button className={primary} type="submit">
            Choose another weight
          </button>
        </form>
      </section>
    )
  }

  const proposed = recommendation.targets.map((row) => ({
    ...row,
    kg: decisions.find((choice) => choice.id === row.id)?.kg ?? row.kg,
  }))
  const targets = proposed.map((row) => {
    const selected = selections.find((item) => item.ids.includes(row.id))

    return selected ? { ...row, kg: selected.stack + selected.addition } : row
  })
  const unsupported = targets.find(
    (row) =>
      !selections.some((item) => item.ids.includes(row.id)) &&
      getOptions(lift.equipment, row.kg).length,
  )

  if (unsupported) {
    const calculated = unsupported.kg
    const ids = proposed
      .filter((row) => row.kg === calculated)
      .map((row) => row.id)

    return (
      <ChooseLoad
        equipment={lift.equipment}
        ids={ids}
        calculated={calculated}
        choose={(item) => setSelections([...selections, item])}
      />
    )
  }

  const resolved = {
    ...revision,
    recommendation: { ...recommendation, targets, decisions, selections },
  }

  return (
    <button
      type="button"
      disabled={saving}
      className={primary}
      onClick={() => save(resolved)}
    >
      {prior ? 'Confirm targets' : 'Save & finish'}
    </button>
  )
}
