import { useState } from 'react'
import type { Sample } from './plan.ts'
import { maxRest } from '../rest.ts'
import { primary } from './controls.tsx'

type Preferences = Sample['preferences']

export function getSeconds(choice: Preferences, planned: number) {
  if (choice.rest === 'Off') return 0

  return choice.rest === 'Custom' ? choice.seconds : planned
}

export function Settings({
  initial,
  save,
  cancel,
  session = false,
}: {
  initial: Preferences
  save: (value: Preferences) => void
  cancel: () => void
  session?: boolean
}) {
  const [value, set] = useState(initial)
  const field = 'mt-1 block min-h-12 w-full rounded-xl border border-line px-3'

  return (
    <form
      className="flex grow flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        save(value)
      }}
    >
      <p className="text-muted">
        {session
          ? 'For this workout only.'
          : 'Applies to new workouts. Open workouts keep their settings.'}
      </p>

      {!session && (
        <label>
          Warm-ups
          <select
            className={field}
            value={value.warmups}
            onChange={(event) => {
              const warmups = event.target.value

              if (
                warmups === 'Use plan' ||
                warmups === 'Ask each time' ||
                warmups === 'Off'
              )
                set({ ...value, warmups })
            }}
          >
            <option>Use plan</option>

            <option>Ask each time</option>

            <option>Off</option>
          </select>
        </label>
      )}

      <label>
        Rest timer
        <select
          className={field}
          value={value.rest}
          onChange={(event) => {
            const rest = event.target.value

            if (rest === 'Planned' || rest === 'Custom' || rest === 'Off')
              set({ ...value, rest })
          }}
        >
          <option>Planned</option>

          <option>Custom</option>

          <option>Off</option>
        </select>
      </label>

      {value.rest === 'Custom' && (
        <label>
          Seconds
          <input
            className={field}
            type="number"
            required
            min={1}
            max={maxRest}
            value={value.seconds || ''}
            onChange={(event) =>
              set({ ...value, seconds: Number(event.target.value) })
            }
          />
        </label>
      )}

      <button type="submit" className={primary}>
        {session ? 'Apply timer' : 'Save defaults'}
      </button>

      <button type="button" className="min-h-11" onClick={cancel}>
        Cancel
      </button>
    </form>
  )
}
