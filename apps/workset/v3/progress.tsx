import { useId, useState } from 'react'
import {
  previous as baseline,
  getExercises,
  getSummary,
  getRule,
  getLoads,
  hasOtherSetup,
  type Revision,
} from './plan.ts'
import { getDescription, matches } from './equipment.ts'
import { Bar } from './controls.tsx'
import { getTotals } from './details.tsx'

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

function getReps(results: typeof baseline.results) {
  return results.reduce((total, result) => total + result.reps, 0)
}

export function Progress({
  current: workout,
  sessions: workouts,
  open,
  select,
}: {
  current: Revision
  sessions: Revision[]
  open: (id: string) => void
  select: (id: string) => void
}) {
  const [slot, setSlot] = useState(workout.plan.lift.slot)
  const sessions = workouts.flatMap(getExercises)
  const current =
    sessions.find(
      (row) => row.plan.id === workout.plan.id && row.plan.lift.slot === slot,
    ) ?? workout
  const { lift } = current.plan
  const compatible = sessions.filter(
    (row) =>
      matches(lift.equipment, row.plan.lift.equipment) &&
      !hasOtherSetup(row) &&
      row.results.length,
  )
  const prior = compatible.findLast(
    (row) => sessions.indexOf(row) < sessions.indexOf(current),
  )
  const previous = prior
    ? { ...prior.plan, results: prior.results.filter((row) => !row.additional) }
    : baseline
  const trends = compatible.map((row) => {
    const results = row.results.filter((result) =>
      matches(result.equipment, lift.equipment),
    )

    return { id: row.plan.id, round: row.plan.round, ...getTotals(results) }
  })

  return (
    <>
      {sessions.length > 1 && (
        <label>
          Compare workout
          <select
            className="block min-h-12 w-full rounded-xl border border-line px-3"
            value={current.plan.id + slot}
            onChange={(event) => {
              const row = sessions.find(
                (item) =>
                  item.plan.id + item.plan.lift.slot === event.target.value,
              )

              if (!row) return

              setSlot(row.plan.lift.slot)
              select(row.plan.id)
            }}
          >
            {sessions.map(({ plan }) => (
              <option
                key={plan.id + plan.lift.slot}
                value={plan.id + plan.lift.slot}
              >
                R{plan.round} · {plan.name} · {plan.lift.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <Comparison
        key={current.plan.id + slot}
        current={current}
        previous={previous}
      />

      {trends.length > 0 && (
        <section className="mt-3">
          <h2 className="text-xl font-bold">Heaviest set</h2>

          {trends.map((row) => (
            <button
              type="button"
              key={row.id}
              className="block min-h-11 text-action"
              onClick={() => open(row.id)}
            >
              R{row.round} · Heaviest set · {row.heaviest} kg
            </button>
          ))}

          <h2 className="text-xl font-bold">Total reps</h2>

          {trends.map((row) => (
            <button
              type="button"
              key={row.id}
              className="block min-h-11 text-action"
              onClick={() => open(row.id)}
            >
              R{row.round} · Total reps · {row.total}
            </button>
          ))}
        </section>
      )}
    </>
  )
}

function Comparison({
  current,
  previous,
}: {
  current: Revision
  previous: typeof baseline
}) {
  const { plan } = current
  const results = current.results.filter((row) => !row.additional)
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
          {plan.blockName ?? 'Base'} R{plan.round} · {getSummary(results)}
        </p>

        <Why current={current} />
      </>
    )

  const kg = previous.results.at(0)?.kg
  const nowKg = results.at(0)?.kg
  const uniform =
    lift.equipment.role === previous.lift.equipment.role &&
    lift.min === previous.lift.min &&
    lift.max === previous.lift.max &&
    lift.targets.length === previous.results.length &&
    results.length === previous.results.length &&
    previous.results.every((prior) =>
      results.some(
        (row) =>
          row.target === prior.target && row.kg === nowKg && prior.kg === kg,
      ),
    )
  const comparable = uniform && kg === nowKg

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

      {uniform && !comparable && (
        <p className="font-bold">
          {kg} kg × {before} reps → {nowKg} kg × {after} reps
        </p>
      )}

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
          <strong className="text-action">
            {previous.blockName ?? 'Base'} R{previous.round}
          </strong>

          <p>{getSummary(previous.results)}</p>
        </div>

        <div>
          <strong className="text-action">
            {plan.blockName ?? 'Base'} R{plan.round}
          </strong>

          <p>{getSummary(results)}</p>
        </div>
      </div>

      {lift.targets.map((target, index) => {
        if (!uniform) {
          const old = previous.results.find((row) => row.target === target.id)
          const row = results.find((result) => result.target === target.id)
          const missing = current.skipped.includes(target.id)
            ? 'Skipped'
            : 'Not logged'

          return (
            <p key={target.id}>
              Set {index + 1} · {old ? getSummary([old]) : 'Not logged'} →{' '}
              {row ? getSummary([row]) : missing}
            </p>
          )
        }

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
