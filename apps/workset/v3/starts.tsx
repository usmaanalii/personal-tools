import { useState } from 'react'
import { getSessions } from './rounds.ts'
import {
  getExercises,
  getSummary,
  hasOtherSetup,
  type Sample,
  type Revision,
} from './plan.ts'
import { getOptions } from './weights.ts'
import { matches, getAttachment, getLabel, setupSchema } from './equipment.ts'
import { field, action, Station } from './freestyle.tsx'
import { primary, focusElement } from './controls.tsx'

type Lift = Revision['plan']['lift']

function getStart(earned: number, reduction: number) {
  const calculated = Number(((earned * (100 - reduction)) / 100).toFixed(6))

  return { earned, reduction, calculated }
}

export function applyReduction(lift: Lift, reduction: number) {
  if (
    !lift.copiedRole ||
    lift.manualStart ||
    lift.start?.reduction === reduction ||
    (!reduction && !lift.start)
  )
    return lift

  const earned = lift.start?.earned ?? lift.targets[0]?.kg

  if (!earned) throw new Error('Missing starting weight')

  const start = getStart(earned, reduction)

  if (getOptions(lift.equipment, start.calculated).length)
    return { ...lift, start }

  const confirmed = start.calculated
  const targets = lift.targets.map((row) => ({ ...row, kg: confirmed }))

  return { ...lift, targets, start: { ...start, confirmed } }
}

export function StartEditor({
  active,
  sample,
  lift,
  reduction,
  confirm,
  cancel,
  destination,
}: {
  active: boolean
  destination?: string
  sample: Sample
  lift: Lift
  reduction: number
  confirm: (next: Lift) => void
  cancel: () => void
}) {
  const [linked, link] = useState(lift.equipment.role === lift.copiedRole)
  const trial = sample.sessions
    .flatMap((session) => session.trials)
    .find((row) => row.id === lift.trialId)
  const [method, setMethod] = useState(lift.rule.method)
  const [choice, choose] = useState<string>()
  const [min, setMin] = useState(lift.min)
  const [max, setMax] = useState(lift.max)
  const [sets, setSets] = useState(lift.targets.length)
  const [station, setStation] = useState(lift.equipment.station)
  const changed =
    min !== lift.min || max !== lift.max || station !== lift.equipment.station
  const role = linked && lift.copiedRole ? lift.copiedRole : lift.slot
  const equipment = {
    ...lift.equipment,
    role,
    station,
    basis: station === 'rack' ? 'total' : 'stack',
  }
  const history = getSessions(sample)
    .flatMap(getExercises)
    .filter(
      (row) =>
        matches({ ...row.plan.lift.equipment, role }, equipment) &&
        !hasOtherSetup(row) &&
        row.results.length &&
        row.plan.lift.min === min &&
        row.plan.lift.max === max,
    )
  const prior = history.findLast((row) => row.plan.lift.equipment.role === role)
  const earned =
    prior?.recommendation.targets[0]?.kg ??
    (!active && lift.start ? lift.start.earned : undefined) ??
    lift.targets[0]?.kg

  if (!earned) throw new Error('Missing planned load')

  const { calculated } = getStart(earned, reduction)
  const options = getOptions(equipment, calculated)
  const saved =
    lift.start?.reduction === reduction && role === lift.equipment.role
      ? lift.start.confirmed
      : undefined
  const suggested = saved ?? (options.length ? undefined : calculated)
  const value = choice ?? (changed ? '' : String(suggested ?? ''))
  const alternatives =
    Number(value) > 0 ? getOptions(equipment, Number(value)) : []
  const unavailable =
    alternatives.length > 0 &&
    !alternatives.some((item) => item.stack + item.addition === Number(value))

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const confirmed = Number(value)
        const targets: Lift['targets'] = Array.from(
          { length: sets },
          (_, index) => ({
            ...(lift.targets[index] ?? {
              id: crypto.randomUUID(),
              side: 'both',
            }),
            kg: confirmed,
          }),
        )

        const prescription = crypto.randomUUID()
        const start = changed
          ? undefined
          : { earned, reduction, calculated, confirmed }

        confirm({
          ...lift,
          min,
          max,
          prescription,
          equipment,
          setup: getLabel(equipment),
          attachment: getAttachment(equipment),
          targets,
          start,
          manualStart: changed || lift.manualStart,
          rule: { ...lift.rule, method },
        })
      }}
    >
      <h2 tabIndex={-1} ref={focusElement} className="text-2xl font-bold">
        {lift.name}
      </h2>

      {trial && (
        <p>
          {destination} · Trial · {trial.kg} kg × {trial.reps}
        </p>
      )}

      <details open={!trial}>
        <summary className="min-h-11 cursor-pointer font-semibold text-action">
          {getLabel(equipment)} · {sets} × {min}–{max}
        </summary>

        <div className="grid gap-3">
          <Station
            initial={station}
            change={(value) => {
              setStation(setupSchema.shape.station.parse(value))
              choose(undefined)
            }}
          />

          <p>{getAttachment(equipment)}</p>

          {!active && lift.copiedRole && (
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={linked}
                onChange={(event) => {
                  link(event.target.checked)
                  choose(undefined)
                }}
              />
              Continue previous role
            </label>
          )}

          <label>
            Working sets
            <input
              className={field}
              type="number"
              min="1"
              max="100"
              required
              value={sets || ''}
              onChange={(event) => setSets(Number(event.target.value))}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label>
              Minimum reps
              <input
                className={field}
                type="number"
                min="1"
                max={max}
                required
                value={min || ''}
                onChange={(event) => {
                  setMin(Number(event.target.value))
                  choose(undefined)
                }}
              />
            </label>

            <label>
              Maximum reps
              <input
                className={field}
                type="number"
                min={min || 1}
                required
                value={max || ''}
                onChange={(event) => {
                  setMax(Number(event.target.value))
                  choose(undefined)
                }}
              />
            </label>
          </div>
        </div>
      </details>

      {!changed && prior && (
        <p>Previous finish · {getSummary(prior.results)}</p>
      )}

      {(changed || trial) &&
        history.map((row) => (
          <div
            className="rounded-xl bg-tint p-3"
            key={row.plan.id + row.plan.lift.slot}
          >
            <strong>
              {row.plan.blockName ?? 'Base'} · {row.plan.name} ·{' '}
              {row.plan.lift.setup}
            </strong>

            <p>
              {min}–{max} · {getSummary(row.results)}
            </p>
          </div>
        ))}

      {!changed && reduction > 0 && (
        <p className="text-muted">
          {prior ? 'Earned' : 'Planned'} {earned} kg · {reduction}% off ·{' '}
          {calculated} kg
        </p>
      )}

      {!changed && (
        <div className="flex gap-4">
          {options.map((option) => (
            <button
              type="button"
              key={option.stack}
              className={action}
              onClick={() => choose(String(option.stack + option.addition))}
            >
              {option.stack + option.addition} kg
            </button>
          ))}
        </div>
      )}

      <label>
        Starting weight (kg)
        <input
          className={field}
          type="number"
          inputMode="decimal"
          min="0.01"
          step="any"
          required
          value={value}
          onChange={(event) => choose(event.target.value)}
        />
      </label>

      <label>
        Progression rule
        <select
          className={field}
          value={method}
          onChange={(event) => {
            const value = event.target.value

            if (
              value === 'Fixed' ||
              value === 'Linear' ||
              value === 'Double progression'
            )
              setMethod(value)
          }}
        >
          <option>Double progression</option>

          <option>Fixed</option>

          <option>Linear</option>
        </select>
      </label>

      {unavailable && (
        <p role="alert">Choose an available weight for this station.</p>
      )}

      <button type="submit" className={primary} disabled={unavailable}>
        Confirm start
      </button>

      <button type="button" className={action} onClick={cancel}>
        Cancel
      </button>
    </form>
  )
}
