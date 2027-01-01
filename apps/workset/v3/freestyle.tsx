import { useState } from 'react'
import { Row, primary, focusElement } from './controls.tsx'
import {
  setupSchema,
  stations,
  getLabel,
  attachments,
  selectAttachment,
  original,
} from './equipment.ts'
import { getLocalDate } from './rounds.ts'
import type { Sample } from './plan.ts'

export const field =
  'block w-full min-h-11 rounded-xl border border-line bg-white px-3 text-ink'
export const action = 'min-h-11 font-semibold text-action'

export function Station({
  initial,
  change,
}: {
  initial?: string
  change?: (id: string) => void
}) {
  return (
    <label>
      Station
      <select
        className={field}
        required
        name="station"
        defaultValue={initial ?? ''}
        onChange={(event) => change?.(event.target.value)}
      >
        <option value="" disabled>
          Choose a station
        </option>

        {Object.entries(stations).map(([id, item]) => (
          <option key={id} value={id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function getMovement(data: FormData) {
  const id = crypto.randomUUID()
  const name = String(data.get('exercise')).trim()
  const station = data.get('station')
  const equipment = setupSchema.parse({
    station,
    role: id,
    exercise: name === 'Lat Pulldown' ? original.exercise : name,
    basis: station === 'rack' ? 'total' : 'stack',
    attachment: data.get('attachment') ?? undefined,
    width: data.get('width') ?? undefined,
    palms: data.get('palms') ?? undefined,
  })

  return { id, name, equipment, kg: Number(data.get('kg')) }
}

export function Movement() {
  const [station, setStation] = useState('')
  const [setup, change] = useState(original)

  return (
    <>
      <label>
        Exercise
        <input className={field} name="exercise" required pattern=".*\S.*" />
      </label>

      <Station change={setStation} />

      {station && station !== 'rack' && (
        <>
          <label>
            Attachment
            <select
              className={field}
              name="attachment"
              value={setup.attachment}
              onChange={(event) =>
                change(
                  selectAttachment(
                    setup,
                    setupSchema.shape.attachment.parse(event.target.value),
                  ),
                )
              }
            >
              {Object.entries(attachments).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label>
              Grip width
              <select
                className={field}
                name="width"
                value={setup.width}
                onChange={(event) =>
                  change({
                    ...setup,
                    width: setupSchema.shape.width.parse(event.target.value),
                  })
                }
              >
                {setupSchema.shape.width.unwrap().options.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>

            <label>
              Palms
              <select
                className={field}
                name="palms"
                value={setup.palms}
                onChange={(event) =>
                  change({
                    ...setup,
                    palms: setupSchema.shape.palms.parse(event.target.value),
                  })
                }
              >
                {setupSchema.shape.palms.unwrap().options.map((value) => (
                  <option
                    disabled={setup.attachment === 'lat' && value === 'Neutral'}
                    key={value}
                  >
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}

      <label>
        Weight (kg)
        <input
          className={field}
          name="kg"
          required
          type="number"
          min="0.01"
          step="any"
          inputMode="decimal"
        />
      </label>
    </>
  )
}

export function TrialRows({
  trials,
}: {
  trials: Sample['sessions'][number]['trials']
}) {
  return (
    <>
      {trials.map((row) => (
        <p className="py-1 wrap-anywhere" key={row.id}>
          {row.name} · {getLabel(row.equipment)} · {row.kg} kg × {row.reps}
        </p>
      ))}
    </>
  )
}

export function Freestyle({
  edit,
  sample,
  commit,
}: {
  edit: () => void
  sample: Sample
  commit: (next: Sample) => Promise<boolean>
}) {
  const [adding, setAdding] = useState(false)
  const session = sample.freestyle
  const block = sample.closed.at(-1)

  if (!block) return null

  if (!session)
    return (
      <>
        <p className="text-muted">
          After {block.name} ·{' '}
          {sample.sessions.filter((item) => item.after === block.id).length}{' '}
          sessions saved
        </p>

        <h2 className="mt-4 text-lg font-bold">Next block</h2>

        <Row
          title={sample.next ? `${sample.next.name} · Draft` : 'Add next block'}
          note={
            sample.next
              ? `${sample.next.target} rounds · ${sample.next.days.length} workouts`
              : 'Copy and edit your split'
          }
          onClick={edit}
        />

        <button
          type="button"
          className={primary}
          onClick={() => {
            const started = Date.now()

            return commit({
              ...sample,
              freestyle: {
                id: crypto.randomUUID(),
                started,
                after: block.id,
                ...getLocalDate(started),
                trials: [],
              },
            })
          }}
        >
          Start freestyle
        </button>
      </>
    )

  if (adding)
    return (
      <form
        className="grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const trial = { ...getMovement(data), reps: Number(data.get('reps')) }
          const freestyle = { ...session, trials: [...session.trials, trial] }

          if (await commit({ ...sample, freestyle })) setAdding(false)
        }}
      >
        <h2 tabIndex={-1} ref={focusElement} className="text-xl font-semibold">
          Add exercise
        </h2>

        <Movement />

        <label>
          Reps
          <input
            className={field}
            name="reps"
            required
            type="number"
            min="1"
            inputMode="numeric"
          />
        </label>

        <button className={primary} type="submit">
          Log trial
        </button>

        <button
          className={action}
          type="button"
          onClick={() => setAdding(false)}
        >
          Cancel
        </button>
      </form>
    )

  return (
    <>
      <TrialRows trials={session.trials} />

      <button type="button" className={action} onClick={() => setAdding(true)}>
        Add exercise
      </button>

      {session.trials.length > 0 && (
        <button
          type="button"
          className={primary}
          onClick={() =>
            commit({
              ...sample,
              freestyle: undefined,
              sessions: [
                ...sample.sessions,
                { ...session, finished: Date.now() },
              ],
            })
          }
        >
          Save freestyle
        </button>
      )}

      <button
        type="button"
        className={action}
        onClick={() => commit({ ...sample, freestyle: undefined })}
      >
        Discard session
      </button>
    </>
  )
}
