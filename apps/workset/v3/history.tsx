import { Fragment, useState } from 'react'
import { duration } from '../rest.ts'
import {
  buildRevision,
  getSummary,
  previous,
  type Revision,
  type Sample,
  type Draft,
} from './plan.ts'
import { Editor } from './editor.tsx'
import { ReviewTargets } from './review.tsx'
import { getOptions } from './weights.ts'
import { Row, focusElement } from './controls.tsx'
import { Why } from './progress.tsx'
import { getDescription, stations } from './equipment.ts'

export function History({
  sample,
  open,
}: {
  sample: Sample
  open: () => void
}) {
  const current = sample.revisions.at(-1)
  const [expanded, expand] = useState(false)

  return (
    <div>
      {sample.conflicts.map((conflict) => {
        const copy = conflict.draft ?? conflict.revisions.at(-1)

        if (!copy) return null

        return (
          <details key={conflict.id} className="mb-3 rounded-xl bg-tint p-3">
            <summary className="min-h-11 cursor-pointer font-semibold text-action">
              For review · {getSummary(copy.results)}
            </summary>

            <p>
              From another tab · {copy.plan.lift.name} · {copy.plan.lift.setup}
            </p>

            {copy.results.flatMap((row) =>
              row.drops.map((drop) => (
                <p key={drop.at}>
                  Drop · {drop.kg} kg × {drop.reps}
                </p>
              )),
            )}
          </details>
        )
      })}

      {current && (
        <Row
          title={`R${current.plan.round} · ${current.plan.name} · Partial`}
          note={`${current.plan.lift.name} · ${getSummary(current.results)}`}
          onClick={open}
        />
      )}

      <Row
        title={`R${previous.round} · ${previous.name}`}
        note={`${previous.lift.name} · ${getSummary(previous.results)}`}
      />

      <h2 className="mt-5 text-sm font-semibold text-muted">Sample import</h2>

      <button
        type="button"
        className="min-h-12 w-full text-left font-bold text-action"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        Lat Pulldown (single)
      </button>

      {expanded && (
        <div className="space-y-1 rounded-xl bg-soft p-4">
          <strong>Setup unknown</strong>

          <p>70 kg × 8</p>

          <p className="text-sm text-muted">
            Grip, machine and load basis unconfirmed. Excluded from progression.
          </p>
        </div>
      )}
    </div>
  )
}

export function SeparateExercises({ extras }: Pick<Draft, 'extras'>) {
  return extras.map((extra) => (
    <section key={extra.id} className="space-y-2 border-y border-line py-3">
      <h2 className="font-bold">
        Separate exercise · {getDescription(extra.equipment)}
      </h2>

      <p>{getSummary(extra.results)}</p>

      {extra.results.map((row, index) => (
        <div key={row.target} className="text-sm text-muted">
          <p>
            Set {index + 1} · {getDescription(row.equipment)}
          </p>

          {row.drops.map((drop, i) => (
            <p key={drop.at}>
              Drop {i + 1} · {drop.kg} kg × {drop.reps}
            </p>
          ))}
        </div>
      ))}
    </section>
  ))
}

function Totals({ revision }: { revision: Revision }) {
  const { results } = revision
  const total = results
    .flatMap((row) => [row, ...row.drops])
    .reduce((sum, row) => sum + row.reps, 0)

  return (
    <>
      <strong>
        Revision {revision.number} · {getSummary(results)}
      </strong>

      <p className="text-sm text-muted">
        {results.length} working sets · {total} total reps
      </p>
    </>
  )
}

export function Evidence({
  current,
  earlier,
  correct,
  progress,
}: {
  progress: () => void
  current: Revision
  earlier: Revision[]
  correct: (revision: Revision) => Promise<boolean>
}) {
  const [editing, setEditing] = useState<string>()
  const [pending, setPending] = useState<Revision>()
  const [returnTo, setReturnTo] = useState<string>()
  const [expanded, setExpanded] = useState(false)
  const { results, plan } = current
  const { lift } = plan
  const selected = results.find((result) => result.target === editing)

  async function recalculate(kg: number, reps: number) {
    if (kg === selected?.kg && reps === selected.reps)
      return setEditing(undefined)

    const updated = results.map((row) =>
      row.target === editing ? { ...row, kg, reps } : row,
    )
    const next = buildRevision({ ...current, results: updated }, current)

    if (
      lift.targets.some((target) =>
        updated.some((row) => row.target === target.id && row.kg > target.kg),
      ) ||
      next.recommendation.targets.some(
        (row) => getOptions(lift.equipment, row.kg).length,
      )
    )
      return setPending(next)

    if (await correct(next)) setEditing(undefined)
  }

  if (pending)
    return (
      <>
        <button
          type="button"
          className="min-h-11 text-action"
          onClick={() => setPending(undefined)}
        >
          Cancel
        </button>

        <ReviewTargets
          draft={pending}
          prior={current}
          saving={false}
          save={async (next) => {
            if (!(await correct(next))) return

            setPending(undefined)
            setEditing(undefined)
          }}
        />
      </>
    )

  if (selected)
    return (
      <>
        <button
          type="button"
          className="min-h-11 self-start font-semibold text-action"
          onClick={() => setEditing(undefined)}
        >
          Cancel
        </button>

        <h2
          ref={focusElement}
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          Set{' '}
          {lift.targets.findIndex((target) => target.id === selected.target) +
            1}
        </h2>

        <p>{getDescription(selected.equipment)}</p>

        <Editor
          action="Save & recalculate"
          kg={selected.kg}
          step={stations[selected.equipment.station].step}
          reps={selected.reps}
          submit={recalculate}
        />
      </>
    )

  return (
    <>
      <p className="text-sm text-muted">
        Base · Round {plan.round} · {plan.name}
      </p>

      <strong>
        {lift.setup} · {lift.attachment}
      </strong>

      <div className="rounded-2xl bg-soft p-4">
        <Totals revision={current} />
      </div>

      <Why current={current} />

      {earlier.length > 0 && (
        <button
          type="button"
          className="min-h-11 text-left font-semibold text-action"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          Earlier versions
        </button>
      )}

      {expanded &&
        earlier.map((revision) => (
          <div
            className="border-b border-line pb-3"
            key={revision.operation.id}
          >
            <Totals revision={revision} />

            <p>{revision.recommendation.targets[0]?.kg} kg</p>

            <p>{revision.recommendation.reason}</p>
          </div>
        ))}

      <SeparateExercises extras={current.extras} />

      <h2 className="text-lg font-bold">Working sets</h2>

      <div>
        {lift.targets.map((target, index) => {
          const row = results.find((result) => result.target === target.id)

          if (!row) return null

          const rest =
            row.rest === undefined ? '' : ` · Rest ${duration(row.rest)}`

          return (
            <Fragment key={target.id}>
              <Row
                restoreFocus={returnTo === row.target}
                title={`Set ${index + 1}`}
                note={`${getSummary([row])}${rest} · ${getDescription(row.equipment)}`}
                onClick={() => {
                  setReturnTo(row.target)
                  setEditing(row.target)
                }}
              />

              {row.drops.map((drop, i) => (
                <p
                  key={drop.at}
                  className="border-b border-line py-2 pl-5 text-sm"
                >
                  Drop {i + 1} · {drop.kg} kg × {drop.reps}
                </p>
              ))}
            </Fragment>
          )
        })}
      </div>

      <button
        type="button"
        className="min-h-13 rounded-2xl bg-action font-semibold text-white"
        onClick={progress}
      >
        View progress
      </button>
    </>
  )
}
