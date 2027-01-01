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
  label = unit,
  initial,
  step,
  max,
}: {
  label?: string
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
          aria-label={unit === 'kg' ? `Weight in ${label}` : 'Reps'}
          type="number"
          inputMode={unit === 'kg' ? 'decimal' : 'numeric'}
          value={raw}
          required
          min={unit === 'kg' ? 0.01 : 0}
          step={unit === 'kg' ? 0.01 : step}
          max={max}
          onChange={(event) => setRaw(event.target.value)}
        />

        <span className="text-sm text-muted">{label}</span>
      </label>

      <div className="mt-1 flex justify-center gap-3">
        <button
          type="button"
          className={button}
          aria-label={`Decrease ${label}`}
          disabled={unit === 'kg' ? value <= step : value < step}
          onClick={() => setRaw(String(value - step))}
        >
          −
        </button>

        <button
          type="button"
          className={button}
          aria-label={`Increase ${label}`}
          disabled={max !== undefined && value >= max}
          onClick={() => setRaw(String(value + step))}
        >
          +
        </button>
      </div>
    </div>
  )
}

function keepSetVisible(form: HTMLFormElement | null) {
  const viewport = window.visualViewport

  if (!form || !viewport) return

  const toolbarSpace = 96
  const settleMs = 180
  let initialHeight = viewport.height
  let pending: number | undefined

  const reveal = () => {
    stopWatching()

    const overlap =
      form.getBoundingClientRect().bottom - viewport.offsetTop - viewport.height

    if (overlap > 0) window.scrollBy(0, Math.ceil(overlap))
  }

  const onResize = () => {
    window.clearTimeout(pending)

    if (initialHeight - viewport.height <= toolbarSpace) return

    pending = window.setTimeout(reveal, settleMs)
  }

  const stopWatching = () => {
    window.clearTimeout(pending)
    viewport.removeEventListener('resize', onResize)
    window.removeEventListener('touchmove', stopWatching)
  }

  const watchKeyboard = (event: FocusEvent) => {
    if (!(event.target instanceof HTMLInputElement)) return

    initialHeight = viewport.height
    viewport.addEventListener('resize', onResize)
    window.addEventListener('touchmove', stopWatching, { passive: true })
  }

  form.addEventListener('focusin', watchKeyboard)
  form.addEventListener('focusout', stopWatching)

  return () => {
    stopWatching()
    form.removeEventListener('focusin', watchKeyboard)
    form.removeEventListener('focusout', stopWatching)
  }
}

export function Editor({
  unit = 'kg',
  children,
  focusAction,
  setNote,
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
  setNote?: string
  children?: React.ReactNode
  unit?: string
  submit: (kg: number, reps: number, fields: FormData) => void
}) {
  const [label, setLabel] = useState(unit)

  return (
    <form
      ref={children ? undefined : keepSetVisible}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)

        submit(Number(values.get('kg')), Number(values.get('reps')), values)
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Stepper unit="kg" label={label} initial={kg} step={step} max={maxKg} />

        <Stepper unit="reps" initial={reps} step={1} />
      </div>

      {note && <p className="text-sm text-muted">{note}</p>}

      {children && (
        <>
          <label className="text-sm text-muted">
            Set note
            <input
              className="mt-1 block min-h-11 w-full rounded-xl border border-line px-3 text-base text-ink"
              name="note"
              defaultValue={setNote}
            />
          </label>

          <details className="border-y border-line">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold text-action focus-visible:outline-action">
              Set options
            </summary>

            <label className="flex min-h-11 items-center justify-between">
              Unit
              <select
                name="unit"
                className="min-h-11 rounded-xl border border-line px-4"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              >
                <option>kg</option>

                <option>lb</option>
              </select>
            </label>

            {children}
          </details>
        </>
      )}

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
