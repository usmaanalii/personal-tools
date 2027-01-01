import { useState } from 'react'
import { focusElement, primary } from './controls.tsx'
import type { Adjustment, squat } from './plan.ts'

export function Adjust({
  target,
  original = `${target.kg} kg`,
  submit,
  cancel,
}: {
  target: typeof squat
  original?: string
  submit: (choice: Adjustment) => void
  cancel: () => void
}) {
  const [policy, choose] = useState<Adjustment['policy']>()
  const option =
    'min-h-12 rounded-xl border border-line px-3 text-left aria-pressed:bg-tint aria-pressed:text-action'

  return (
    <form
      className="flex grow flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()

        if (!policy) return

        const fields = new FormData(event.currentTarget)
        const kg = Number(fields.get('kg'))

        submit({
          slot: target.slot,
          source: target.source,
          original: target.kg,
          kg,
          policy,
          reason: String(fields.get('reason')).trim() || 'One workout',
        })
      }}
    >
      <p>Adjust once · Current target {original}</p>

      <Stepper unit="kg" initial={target.kg} step={target.step} />

      <label>
        Reason (optional)
        <input
          name="reason"
          className="block min-h-11 w-full rounded-xl border border-line p-2"
        />
      </label>

      <strong>What happens the following time?</strong>

      <button
        type="button"
        className={option}
        aria-pressed={policy === 'resume_unadjusted'}
        onClick={() => choose('resume_unadjusted')}
      >
        Resume {original}
      </button>

      <button
        type="button"
        className={option}
        aria-pressed={policy === 'recalculate_from_actual'}
        onClick={() => choose('recalculate_from_actual')}
      >
        Recalculate from this workout
      </button>

      <button type="submit" className={primary} disabled={!policy}>
        Save adjustment
      </button>

      <button type="button" className="min-h-11 text-action" onClick={cancel}>
        Cancel
      </button>
    </form>
  )
}

function Stepper({
  unit,
  initial,
  step,
  max,
}: {
  unit: 'kg' | 'reps'
  initial: number
  step: number
  max?: number | undefined
}) {
  const [raw, setRaw] = useState(String(initial))
  const value = Number(raw)
  const button = 'size-11 rounded-full bg-soft text-2xl disabled:text-muted'

  return (
    <div className="min-w-0 text-center">
      <label>
        <input
          className="w-full rounded-lg text-center text-4xl font-bold invalid:bg-tint focus-visible:outline-action"
          name={unit}
          aria-label={unit === 'kg' ? 'Weight in kg' : 'Reps'}
          type="number"
          inputMode={unit === 'kg' ? 'decimal' : 'numeric'}
          value={raw}
          required
          min={unit === 'kg' ? 0.01 : step}
          step={unit === 'kg' ? 0.01 : step}
          max={max}
          onChange={(event) => setRaw(event.target.value)}
        />

        <span className="text-sm text-muted">{unit}</span>
      </label>

      <div className="mt-1 flex justify-center gap-3">
        <button
          type="button"
          className={button}
          aria-label={`Decrease ${unit}`}
          disabled={value <= step}
          onClick={() => setRaw(String(value - step))}
        >
          −
        </button>

        <button
          type="button"
          className={button}
          aria-label={`Increase ${unit}`}
          disabled={max !== undefined && value >= max}
          onClick={() => setRaw(String(value + step))}
        >
          +
        </button>
      </div>
    </div>
  )
}

export function Editor({
  focusAction,
  kg,
  reps,
  step,
  maxKg,
  action,
  submit,
  note,
}: {
  kg: number
  reps: number
  step: number
  maxKg?: number
  action: string
  note?: string
  focusAction?: boolean
  submit: (kg: number, reps: number) => void
}) {
  return (
    <form
      className="flex grow flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)

        submit(Number(values.get('kg')), Number(values.get('reps')))
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Stepper unit="kg" initial={kg} step={step} max={maxKg} />

        <Stepper unit="reps" initial={reps} step={1} />
      </div>

      {note && <p className="text-sm text-muted">{note}</p>}

      <button
        type="submit"
        className={primary}
        ref={focusAction ? focusElement : undefined}
      >
        {action}
      </button>
    </form>
  )
}
