import { useId, useState } from 'react'
import {
  previous,
  getSummary,
  getRule,
  getLoads,
  hasOtherSetup,
  type Revision,
} from './plan.ts'
import { getDescription, matches } from './equipment.ts'
import { Bar } from './controls.tsx'

export function Why({ current }: { current: Revision }) {
  const [open, setOpen] = useState(false)
  const loadId = useId()
  const { plan, results, recommendation } = current
  const { lift } = plan
  const first = lift.targets.at(0)
  const next = recommendation.targets.at(0)

  return (
    <div className="border-y border-line py-1">
      <div className="relative flex min-h-13 items-center justify-between font-bold">
        <button
          type="button"
          className="min-h-11 after:absolute after:inset-0"
          aria-describedby={loadId}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          Why this load?
        </button>

        <span id={loadId} className="text-action">
          {getLoads(recommendation.targets)}
        </span>
      </div>

      {open && (
        <div className="space-y-3 rounded-2xl bg-soft p-4">
          <strong>{getRule(lift)}</strong>

          <p>
            Revision {current.number} · {getSummary(results)}
          </p>

          <p>{recommendation.reason}</p>

          {lift.adjustment && (
            <p>
              Adjusted once · {lift.adjustment.original} → {lift.adjustment.kg}{' '}
              kg · {lift.adjustment.reason}
            </p>
          )}

          {recommendation.selections.map((item) => (
            <p key={item.calculated}>
              {item.addition
                ? `${item.stack} kg stack + ${item.addition} kg plate`
                : `Calculated ${item.calculated} kg · Selected ${item.stack} kg`}
            </p>
          ))}

          {recommendation.decisions.map((row) => (
            <p key={row.id}>
              Set {lift.targets.findIndex((item) => item.id === row.id) + 1} ·{' '}
              {row.reason}
            </p>
          ))}

          {first &&
            next &&
            next.kg === first.kg + lift.rule.step &&
            !recommendation.decisions.length && (
              <strong>
                {first.kg} + {lift.rule.step} = {next.kg} kg
              </strong>
            )}

          <ol aria-label="Next working sets">
            {recommendation.targets.map((target, index) => (
              <li key={target.id} className="flex justify-between">
                Set {index + 1}
                <strong>{target.kg} kg</strong>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

function getReps(results: typeof previous.results) {
  return results.reduce((total, result) => total + result.reps, 0)
}

export function Progress({ current }: { current: Revision }) {
  const { plan, results } = current
  const { lift } = plan
  const before = getReps(previous.results)
  const after = getReps(results)
  const change = after - before

  if (hasOtherSetup(current))
    return (
      <>
        <p>Different setups used</p>

        {results.map((row, index) => (
          <div key={row.target} className="border-b border-line py-3">
            <strong>
              Set {index + 1} · {getDescription(row.equipment)}
            </strong>

            <p>{getSummary([row])}</p>
          </div>
        ))}

        <Why current={current} />
      </>
    )

  if (!matches(lift.equipment, previous.lift.equipment))
    return (
      <>
        <strong>
          {lift.setup} · {lift.attachment}
        </strong>

        <p>One comparable workout</p>

        <p>
          Base R{plan.round} · {getSummary(results)}
        </p>

        <Why current={current} />
      </>
    )

  const kg = previous.results.at(0)?.kg
  const comparable =
    lift.slot === previous.lift.slot &&
    lift.min === previous.lift.min &&
    lift.max === previous.lift.max &&
    lift.targets.length === previous.results.length &&
    previous.results.every((prior) =>
      results.some(
        (row) =>
          row.target === prior.target && row.kg === kg && prior.kg === kg,
      ),
    )

  return (
    <>
      <div className="flex items-center gap-3">
        <Bar />

        <span>
          {lift.setup}

          <br />

          {lift.attachment}
        </span>
      </div>

      {comparable && (
        <div className="mt-4">
          <h2 className="text-3xl font-bold">
            {change > 0 ? '+' : ''}
            {change} {Math.abs(change) === 1 ? 'rep' : 'reps'}
          </h2>

          <p className="text-muted">
            {before} → {after} prescribed reps at {kg} kg
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 border-y border-line py-4">
        <div>
          <strong className="text-action">Base R{previous.round}</strong>

          <p>{getSummary(previous.results)}</p>
        </div>

        <div>
          <strong className="text-action">Base R{plan.round}</strong>

          <p>{getSummary(results)}</p>
        </div>
      </div>

      {lift.targets.map((target, index) => {
        const prior = previous.results.find(
          (row) => row.target === target.id,
        )?.reps
        const now = results.find((row) => row.target === target.id)?.reps
        const maximum = Math.max(lift.max, prior ?? 0, now ?? 0)

        return (
          <div
            className="flex items-center gap-3 font-semibold"
            key={target.id}
          >
            {prior ?? '–'}

            <svg
              aria-hidden="true"
              className="h-2 min-w-0 flex-1 rotate-180 rounded-full text-muted/50"
            >
              <rect
                width={`${(100 * (prior ?? 0)) / maximum}%`}
                height="100%"
                rx="4"
                fill="currentColor"
              />
            </svg>

            <span className="text-sm font-normal text-muted">
              Set {index + 1}
            </span>

            <svg
              aria-hidden="true"
              className="h-2 min-w-0 flex-1 rounded-full text-action"
            >
              <rect
                width={`${(100 * (now ?? 0)) / maximum}%`}
                height="100%"
                rx="4"
                fill="currentColor"
              />
            </svg>

            {now ?? '–'}
          </div>
        )
      })}

      <Why current={current} />
    </>
  )
}
