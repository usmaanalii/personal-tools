import { useState } from 'react'
import { primary } from './controls.tsx'

function Stepper({
  unit,
  initial,
  step,
  max,
}: {
  unit: 'kg' | 'reps'
  initial: number
  step: number
  max?: number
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
          min={step}
          step={step}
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
  maxKg: number
  action: string
  note?: string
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

      <button type="submit" className={primary}>
        {action}
      </button>
    </form>
  )
}
