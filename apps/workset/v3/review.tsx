import { useState, type ReactNode } from 'react'
import { duration } from '../rest.ts'
import { Details } from './details.tsx'
import { getDescription } from './equipment.ts'
import { chevron } from './review-controls.tsx'
import { getOptions } from './weights.ts'
import type { Setup } from './equipment.ts'
import { EquipmentIcon, Row, primary } from './controls.tsx'
import {
  buildRevision,
  getExerciseDraft,
  getLoads,
  getSummary,
  getScheme,
  hasOtherSetup,
  type Draft,
  type Revision,
} from './plan.ts'

type Selection = Revision['recommendation']['selections'][number]

function ReviewExercise({
  draft,
  extra,
}: {
  draft: Draft
  extra?: Draft['extras'][number]
}) {
  const {
    plan: { lift },
    results,
    skipped,
  } = draft
  const mixed = hasOtherSetup(draft)
  const separate = extra && !extra.name
  const prescription =
    extra && (separate || extra.reps !== 8)
      ? `${lift.targets.length} × ${extra.reps} · ${getLoads(lift.targets)}`
      : getScheme(lift)
  const name = separate
    ? `Separate exercise · ${getDescription(lift.equipment)}`
    : lift.name
  const staggered = results.some((row) => row.kg !== results[0]?.kg)
  const incomplete = lift.targets.some(
    (target) => !results.some((row) => row.target === target.id),
  )
  const [expanded, expand] = useState(
    mixed ||
      staggered ||
      (incomplete && results.length > 0) ||
      lift.targets.some((target) => skipped.includes(target.id)),
  )
  const summary = results.length
    ? getSummary(results)
    : 'Not started · Keep target'

  return (
    <section className="border-b border-line py-2 last:border-none">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
        className="flex min-h-14 w-full items-center gap-3 text-left"
      >
        <EquipmentIcon setup={lift.equipment} />

        <span className="min-w-0 flex-1 wrap-anywhere">
          <strong className="block text-lg">{name}</strong>{' '}
          <span className="text-sm text-muted">
            {expanded && !separate ? getDescription(lift.equipment) : summary}
          </span>
        </span>

        <span
          aria-hidden="true"
          className={chevron + (expanded ? ' rotate-45' : '')}
        />
      </button>

      {expanded && (
        <div className="space-y-2 py-2">
          {mixed && <p>Different setups used</p>}

          <p className="text-sm text-muted">Target · {prescription}</p>

          {lift.targets.map((target, index) => {
            const row = results.find((result) => result.target === target.id)
            const missing = skipped.includes(target.id)
              ? 'Skipped'
              : 'Not logged'

            return (
              <div key={target.id}>
                <p className="flex flex-wrap justify-between gap-1">
                  <span>Set {index + 1}</span>

                  <strong>{row ? getSummary([row]) : missing}</strong>
                </p>

                {row && <SetNotes row={row} mixed={mixed} />}
              </div>
            )
          })}

          {results
            .filter((row) => row.additional)
            .map((row) => (
              <div key={row.target}>
                <p>Additional set · {getSummary([row])}</p>

                <SetNotes row={row} mixed />
              </div>
            ))}
        </div>
      )}
    </section>
  )
}

function SetNotes({
  row,
  mixed,
}: {
  row: Draft['results'][number]
  mixed: boolean
}) {
  return (
    <div className="wrap-anywhere text-sm text-muted">
      {mixed && <p>{getDescription(row.equipment)}</p>}

      {row.rest !== undefined && <p>Rest {duration(row.rest)}</p>}

      {(row.note ||
        row.partials ||
        row.pauseReps ||
        (row.side && row.side !== 'Both') ||
        row.stack !== undefined ||
        row.addition !== undefined ||
        mixed) && <Details row={row} />}

      {row.drops.map((drop, index) => (
        <p key={drop.at}>
          Drop {index + 1} · {drop.kg}{' '}
          {drop.equipment?.unit ?? row.equipment.unit} × {drop.reps}
        </p>
      ))}
    </div>
  )
}

function showReview(dialog: HTMLDialogElement | null) {
  if (!dialog) return

  if (dialog.showModal) dialog.showModal()
  else dialog.open = true
  dialog.querySelector('h1')?.focus()
}

export function ReviewSheet({
  draft,
  saving,
  save,
  edit,
  children,
}: {
  draft: Draft
  saving: boolean
  save: (revision: Revision) => void
  edit: () => void
  children: ReactNode
}) {
  const count =
    draft.results.length +
    draft.extras.reduce((total, item) => total + item.results.length, 0)

  return (
    <dialog
      ref={showReview}
      aria-label="Review workout"
      onCancel={(event) => {
        if (saving) event.preventDefault()
      }}
      onClose={edit}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[94dvh] w-full max-w-md flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-3xl bg-white px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-ink tabular-nums open:flex backdrop:bg-black/35"
    >
      <header className="flex shrink-0 items-center justify-between">
        <div>
          <h1
            tabIndex={-1}
            className="wrap-anywhere text-2xl font-bold outline-none"
          >
            <span className="sr-only">Review workout · </span>

            {draft.plan.name}
          </h1>

          <p className="text-muted">
            Round {draft.plan.round} · {count} {count === 1 ? 'set' : 'sets'}
          </p>
        </div>

        <button
          className="min-h-11 min-w-11 font-semibold text-action"
          type="button"
          disabled={saving}
          onClick={(event) => {
            const dialog = event.currentTarget.closest('dialog')

            if (dialog?.close) dialog.close()
            else edit()
          }}
        >
          Edit
        </button>
      </header>

      <div className="shrink-0">
        <ReviewExercise draft={draft} />

        {draft.extras.map((item) => (
          <ReviewExercise
            key={item.id}
            draft={getExerciseDraft(draft, item)}
            extra={item}
          />
        ))}
      </div>

      {children}

      <ReviewTargets draft={draft} saving={saving} save={save} />
    </dialog>
  )
}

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
