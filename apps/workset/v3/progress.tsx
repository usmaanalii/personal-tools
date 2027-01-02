import { useId, useRef, useState } from 'react'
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
import { EquipmentIcon, focusElement } from './controls.tsx'
import { chevron } from './review-controls.tsx'
import { getTotals } from './details.tsx'

export function Why({ current, range }: { current: Revision; range?: string }) {
  const [open, setOpen] = useState(false)
  const loadId = useId()
  const loads = getLoads(current.recommendation.targets)
  const expanded = range && open

  return (
    <div className="border-y border-line py-1">
      <div className="relative flex min-h-13 items-center justify-between font-bold">
        <button
          type="button"
          className="min-h-11 after:absolute after:inset-0"
          aria-describedby={expanded ? undefined : loadId}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {range ? 'Next workout' : 'Why this load?'}
        </button>

        <span id={loadId} className="flex items-center gap-3">
          {!expanded && loads}

          <span
            aria-hidden="true"
            className={chevron + (open ? ' rotate-45' : '')}
          />
        </span>
      </div>

      {range && open && <NextTargets current={current} range={range} />}

      {open && !range && <Evidence current={current} history />}
    </div>
  )
}

function NextTargets({ current, range }: { current: Revision; range: string }) {
  const [why, explain] = useState(false)
  const { targets } = current.recommendation
  const mixed = hasOtherSetup(current)
  const results = mixed ? [] : current.results.filter((row) => !row.additional)
  const rows = targets.map(({ id, kg }, index) => ({
    id,
    kg,
    set: index + 1,
    last: results.find((row) => row.target === id)?.kg,
  }))
  const groups = rows.filter((row, index) => rows[index - 1]?.kg !== row.kg)
  const single = groups.length === 1
  const sets = rows.length === 1 ? '1 set' : `${rows.length} sets`
  const compare = !single && groups.length === rows.length

  return (
    <div className="space-y-2 wrap-anywhere pb-2 tabular-nums">
      {compare ? (
        <table className="w-full text-left">
          <caption className="sr-only">Next working sets</caption>

          <thead className="text-muted">
            <tr>
              <th scope="col" className="font-medium">
                Set
              </th>

              <th scope="col" className="font-medium">
                Last
              </th>

              <th scope="col" className="text-right font-medium">
                Next
              </th>
            </tr>
          </thead>

          <tbody>
            {rows.map(({ id, set, last, kg }) => (
              <tr key={id}>
                <th scope="row" className="py-3 pr-2 font-normal">
                  {set}
                </th>

                <td className="text-muted">
                  {last === undefined ? 'Not logged' : `${last} kg`}
                </td>

                <td className="text-right">
                  <Target kg={kg} last={last} compact />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ol aria-label="Next working sets" className="space-y-4">
          {groups.map(({ id, set, kg, last }, index) => {
            const end = (groups[index + 1]?.set ?? rows.length + 1) - 1
            const shared = rows
              .slice(set - 1, end)
              .every((row) => row.last === last)
            const label = end === set ? `Set ${set}` : `Sets ${set}–${end}`

            return (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-x-2"
              >
                {!single && <span className="font-medium">{label}</span>}

                <div className={single ? '' : 'ml-auto text-right'}>
                  <Target kg={kg} last={shared ? last : undefined} />
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <p>
        {single ? `${sets} × ${range} reps` : `Aim for ${range} reps per set.`}
      </p>

      {mixed && <p className="text-muted">{current.recommendation.reason}</p>}

      <button
        type="button"
        className="min-h-11 font-semibold text-action"
        aria-expanded={why}
        onClick={() => explain(!why)}
      >
        {single ? 'Why this weight?' : 'Why these weights?'}
      </button>

      {why && <Evidence current={current} />}
    </div>
  )
}

function Target({
  kg,
  last,
  compact = false,
}: {
  kg: number
  last: number | undefined
  compact?: boolean
}) {
  const delta = last === undefined ? undefined : Number((kg - last).toFixed(3))
  const change = delta
    ? `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)} kg`
    : 'No change'

  if (compact)
    return (
      <strong className="flex items-center justify-end gap-1 text-xl">
        {delta !== undefined && <span className="sr-only">{change}</span>}{' '}
        {delta === 0 && (
          <span aria-hidden="true" className="text-muted">
            —
          </span>
        )}
        {!!delta && <Arrow delta={delta} />}
        {kg} kg
      </strong>
    )

  return (
    <div>
      <strong className="flex items-center gap-1 text-3xl">
        {!!delta && <Arrow delta={delta} />}
        {kg} kg
      </strong>

      {delta !== undefined && <p className="text-muted">{change}</p>}
    </div>
  )
}

function Evidence({
  current,
  history = false,
}: {
  current: Revision
  history?: boolean
}) {
  const { plan, results, recommendation } = current
  const { lift } = plan
  const first = lift.targets.at(0)
  const next = recommendation.targets.at(0)

  return (
    <div
      className={
        history ? 'space-y-3 rounded-2xl bg-soft p-4' : 'space-y-3 text-muted'
      }
    >
      <strong>{getRule(lift)}</strong>

      <p>
        Revision {current.number} · {getSummary(results)}
      </p>

      {(history || !hasOtherSetup(current)) && <p>{recommendation.reason}</p>}

      {lift.adjustment && (
        <p>
          Adjusted once · {lift.adjustment.original} → {lift.adjustment.kg} kg ·{' '}
          {lift.adjustment.reason}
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

      {history && (
        <ol aria-label="Next working sets">
          {recommendation.targets.map((target, index) => (
            <li key={target.id} className="flex justify-between">
              Set {index + 1}
              <strong>{target.kg} kg</strong>
            </li>
          ))}
        </ol>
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
  const [changing, setChanging] = useState(false)
  const [totals, showTotals] = useState(false)
  const sessions = workouts.flatMap(getExercises)
  const current =
    sessions.find(
      (row) => row.plan.id === workout.plan.id && row.plan.lift.slot === slot,
    ) ?? workout
  const { lift } = current.plan
  const scheme = workout.plan.remaining.find(
    (item) => item.slot === lift.slot,
  )?.scheme
  const fixed =
    lift.min === lift.max || scheme === `${lift.targets.length} × ${lift.max}`
  const range = fixed ? String(lift.max) : `${lift.min}–${lift.max}`
  const compatible = sessions.filter(
    (row) =>
      matches(lift.equipment, row.plan.lift.equipment) &&
      !hasOtherSetup(row) &&
      row.results.length,
  )
  const earlier = compatible
    .filter((row) => sessions.indexOf(row) < sessions.indexOf(current))
    .map((row) => ({
      ...row.plan,
      results: row.results.filter((result) => !result.additional),
    }))
  const rounds = matches(lift.equipment, baseline.lift.equipment)
    ? [baseline, ...earlier]
    : earlier
  const trends = compatible.map((row) => {
    const results = row.results.filter((result) =>
      matches(result.equipment, lift.equipment),
    )

    return {
      id: row.plan.id,
      label: `${row.plan.blockName ?? 'Base'} R${row.plan.round}`,
      unit: lift.equipment.unit,
      ...getTotals(results),
    }
  })

  return (
    <>
      <div className="flex items-center justify-between">
        <h1
          tabIndex={-1}
          ref={focusElement}
          className="text-2xl font-bold outline-none"
        >
          Progress
        </h1>

        {sessions.length > 1 && (
          <button
            type="button"
            aria-expanded={changing}
            onClick={() => setChanging(!changing)}
            className="min-h-11 font-semibold text-action"
          >
            Change
          </button>
        )}
      </div>

      {changing && (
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
              setChanging(false)
              showTotals(false)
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

      <div className="my-2 flex items-center gap-4">
        <EquipmentIcon setup={lift.equipment} />

        <div className="min-w-0 wrap-anywhere">
          <h2
            key={current.plan.id + slot}
            tabIndex={-1}
            ref={focusElement}
            className="text-xl font-bold outline-none"
          >
            {lift.name}
          </h2>

          <p className="text-muted">
            {lift.setup} · {lift.attachment}
          </p>
        </div>
      </div>

      <Comparison
        key={current.plan.id + slot}
        current={current}
        rounds={rounds}
      />

      <Why
        key={`next-${current.plan.id}-${slot}`}
        current={current}
        range={range}
      />

      {trends.length > 0 && (
        <button
          type="button"
          className="min-h-11 self-start text-action"
          aria-expanded={totals}
          onClick={() => showTotals(!totals)}
        >
          Workout totals
        </button>
      )}

      {totals && (
        <section className="wrap-anywhere">
          <div className="grid grid-cols-3 gap-2 text-sm text-muted">
            <span>Round</span>

            <span>Heaviest set</span>

            <span>Total reps</span>
          </div>

          {trends.toReversed().map((row) => (
            <button
              type="button"
              key={row.id}
              aria-description="Round, heaviest set, total reps"
              className="grid min-h-12 w-full grid-cols-3 items-center gap-2 text-left"
              onClick={() => open(row.id)}
            >
              <span>{row.label}</span>{' '}
              <span>
                {row.heaviest} {row.unit}
              </span>{' '}
              <span className="flex items-center justify-between">
                {row.total}

                <span aria-hidden="true" className={chevron} />
              </span>
            </button>
          ))}
        </section>
      )}
    </>
  )
}

function Change({
  metric,
  delta,
}: {
  metric: 'Weight' | 'Reps'
  delta: number
}) {
  const amount = Number(Math.abs(delta).toFixed(3))

  if (!amount)
    return (
      <span className="text-muted">
        <span aria-hidden="true">— </span>Same {metric.toLowerCase()}
      </span>
    )

  const reps = amount === 1 ? 'rep' : 'reps'
  const unit = metric === 'Weight' ? 'kg' : reps
  const direction = delta > 0 ? 'increased' : 'decreased'

  return (
    <span
      role="img"
      aria-label={`${metric} ${direction} by ${amount} ${unit}`}
      className="inline-flex min-w-0 items-center gap-1"
    >
      <Arrow delta={delta} />
      {amount} {unit}
    </span>
  )
}

function Arrow({ delta }: { delta: number }) {
  return (
    <svg
      aria-hidden="true"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      className={delta > 0 ? 'text-increase' : 'rotate-180 text-muted'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d="M12 21V3m-8 8 8-8 8 8" />
    </svg>
  )
}

function getSetChanges(current: Revision, previous: typeof baseline) {
  const targets = current.plan.lift.targets
  const changes = targets.flatMap((target, index) => {
    const prior = previous.results.find((row) => row.target === target.id)
    const now = current.results.find(
      (row) => !row.additional && row.target === target.id,
    )

    if (!prior || !now) return []

    return [{ set: String(index + 1), delta: now.kg - prior.kg }]
  })

  if (changes.length !== targets.length) return 'Compare logged sets'

  const changed = changes.filter((item) => item.delta !== 0)

  if (!changed.length) return 'Compare sets'

  const heavier = changed.every((item) => item.delta > 0)
  const lighter = changed.every((item) => item.delta < 0)

  if (!heavier && !lighter) return 'Mixed weight changes'

  const sets = new Intl.ListFormat('en-GB').format(
    changed.map((item) => item.set),
  )

  return `${heavier ? 'Heavier' : 'Lighter'} on ${changed.length === 1 ? 'set' : 'sets'} ${sets}`
}

function Comparison({
  current,
  rounds,
}: {
  current: Revision
  rounds: (typeof baseline)[]
}) {
  const [selected, select] = useState<string>()
  const [choosing, choose] = useState(false)
  const compareButton = useRef<HTMLButtonElement>(null)
  const previous = rounds.find((row) => row.id === selected) ?? rounds.at(-1)
  const { plan } = current
  const results = current.results.filter((row) => !row.additional)
  const { lift } = plan

  if (hasOtherSetup(current))
    return (
      <>
        <p>Different setups used</p>

        {lift.targets.map((target, index) => {
          const row = results.find((result) => result.target === target.id)
          const missing = current.skipped.includes(target.id)
            ? 'Skipped'
            : 'Not logged'

          return (
            <div key={target.id} className="border-b border-line py-3">
              <strong>
                Set {index + 1} ·{' '}
                {row ? getDescription(row.equipment) : missing}
              </strong>

              {row && <p>{getSummary([row])}</p>}
            </div>
          )
        })}
      </>
    )

  if (!previous)
    return (
      <>
        <p>One comparable workout</p>

        <p>
          {plan.blockName ?? 'Base'} R{plan.round} · {getSummary(results)}
        </p>
      </>
    )

  const before = getReps(previous.results)
  const after = getReps(results)
  const change = after - before
  const kg = previous.results.at(0)?.kg
  const nowKg = results.at(0)?.kg
  const uniform =
    kg !== undefined &&
    nowKg !== undefined &&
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
      {uniform && !comparable && (
        <div>
          <div className="flex flex-wrap gap-x-6 text-2xl font-bold">
            <Change metric="Weight" delta={nowKg - kg} />

            <Change metric="Reps" delta={change} />
          </div>

          <p className="text-muted">
            {kg} kg × {before} reps → {nowKg} kg × {after} reps
          </p>
        </div>
      )}

      {comparable && (
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-2xl font-bold">
            <Change metric="Reps" delta={change} /> at {kg} kg
          </div>

          <p className="text-muted">
            {before} → {after} prescribed reps at {kg} kg
          </p>
        </div>
      )}

      {!uniform && (
        <p className="text-xl font-bold">{getSetChanges(current, previous)}</p>
      )}

      <table className="w-full wrap-anywhere text-left tabular-nums">
        <caption className="sr-only">Working sets</caption>

        <thead className="text-muted">
          <tr>
            <th scope="col">
              <span className="sr-only">Set</span>
            </th>

            <th scope="col" className="font-medium">
              {previous.blockName ?? 'Base'} R{previous.round}
            </th>

            <th scope="col" className="font-medium">
              {plan.blockName ?? 'Base'} R{plan.round}
            </th>
          </tr>
        </thead>

        <tbody>
          {lift.targets.map((target, index) => {
            const old = previous.results.find((row) => row.target === target.id)
            const row = results.find((result) => result.target === target.id)
            const missing = current.skipped.includes(target.id)
              ? 'Skipped'
              : 'Not logged'

            return (
              <tr key={target.id}>
                <th scope="row" className="py-3 pr-2 font-normal">
                  Set {index + 1}
                </th>

                <td>{old ? getSetResult(old, comparable) : 'Not logged'}</td>

                <td className="py-2 font-bold">
                  {row ? getSetResult(row, comparable) : missing}

                  {!uniform &&
                    old &&
                    row &&
                    (row.kg !== old.kg || row.reps !== old.reps) && (
                      <div className="flex flex-wrap gap-x-2 text-sm font-medium">
                        {row.kg !== old.kg && (
                          <Change metric="Weight" delta={row.kg - old.kg} />
                        )}

                        {row.reps !== old.reps && (
                          <Change metric="Reps" delta={row.reps - old.reps} />
                        )}
                      </div>
                    )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {rounds.length > 1 && (
        <div>
          <button
            ref={compareButton}
            className="min-h-11 font-semibold text-action"
            type="button"
            aria-expanded={choosing}
            onClick={() => choose(!choosing)}
          >
            Compare another round
          </button>

          {choosing &&
            rounds.toReversed().map((round) => (
              <button
                key={round.id}
                type="button"
                className="block min-h-11 w-full text-left aria-pressed:font-bold"
                aria-pressed={previous.id === round.id}
                onClick={() => {
                  compareButton.current?.focus()
                  select(round.id)
                  choose(false)
                }}
              >
                {round.blockName ?? 'Base'} · Round {round.round}
              </button>
            ))}
        </div>
      )}
    </>
  )
}

function getSetResult(
  row: (typeof baseline.results)[number],
  comparable: boolean,
) {
  if (comparable) return `${row.reps} reps`

  return getSummary([row])
}
