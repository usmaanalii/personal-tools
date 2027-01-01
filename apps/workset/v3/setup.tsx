import { useState } from 'react'
import { ChooseLoad } from './review.tsx'
import { getOptions } from './weights.ts'
import { getPlanned } from './plan.ts'
import { Bar, focusElement, primary, Row, shell } from './controls.tsx'
import {
  matches,
  getDescription,
  getAttachment,
  attachments,
  selectAttachment,
  getLabel,
  stations,
  setupSchema,
  type Setup,
} from './equipment.ts'
import {
  getProfile,
  type SwitchChoice,
  type Sample,
  type getTargets,
} from './plan.ts'

type EditorProps = {
  cancel: () => void
  initial: Setup
  sample: Sample
} & (
  | { save: (equipment: Setup, kg: number) => void }
  | {
      pending: ReturnType<typeof getTargets>
      logged: number
      apply: (choice: SwitchChoice) => Promise<boolean>
    }
)

function Options<T extends string>({
  label,
  options,
  value,
  select,
}: {
  label: string
  options: readonly T[]
  value: T
  select: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">{label}</legend>

      <div className="grid grid-flow-col auto-cols-fr rounded-2xl bg-soft p-1">
        {options.map((option) => (
          <label
            key={option}
            className="grid min-h-11 cursor-pointer place-items-center rounded-xl text-sm font-semibold text-muted has-checked:bg-white has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-action"
          >
            <input
              className="sr-only"
              type="radio"
              name={label}
              checked={value === option}
              onChange={() => select(option)}
            />

            {option}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function SetupEditor(props: EditorProps) {
  const { initial, cancel, sample } = props
  const planning = 'save' in props
  const [setup, setSetup] = useState(initial)
  const [page, show] = useState<
    | 'Setup'
    | 'Machine'
    | 'Attachment'
    | 'Change setup'
    | 'Separate exercise'
    | 'Available weights'
  >('Setup')
  const station = stations[setup.station]
  const [raw, setRaw] = useState(() =>
    String(
      'pending' in props
        ? props.pending[0]?.kg
        : (getProfile(initial, sample).kg ?? ''),
    ),
  )
  const kg = Number(raw)
  const choice = { to: setup, kg }
  const { last } = getProfile(setup, sample)
  const back = {
    'Available weights': { label: 'Setup', action: () => show('Setup') },
    Setup: { label: 'Lat Pulldown', action: cancel },
    Machine: { label: 'Setup', action: () => show('Setup') },
    Attachment: { label: 'Setup', action: () => show('Setup') },
    'Change setup': { label: 'Setup', action: () => show('Setup') },
    'Separate exercise': {
      label: 'Change setup',
      action: () => show('Change setup'),
    },
  }[page]

  function select(next: Setup) {
    const { draft } = sample
    const previous = draft?.switches.findLast((change) =>
      matches(change.to, next),
    )
    const lift = draft?.plan.lift
    const planned =
      lift && matches(lift.equipment, next) ? lift.targets[0]?.kg : undefined
    const saved = sample.configured.findLast((item) =>
      matches(item.equipment, next),
    )
    const cue =
      previous?.to.cue ??
      saved?.equipment.cue ??
      (next.station === initial.station ? initial.cue : '')

    setSetup({ ...next, cue })
    setRaw(String(previous?.kg ?? planned ?? getProfile(next, sample).kg ?? ''))
    show('Setup')
  }

  function content() {
    switch (page) {
      case 'Available weights':
        return (
          <ChooseLoad
            equipment={setup}
            calculated={kg}
            ids={(planning
              ? getPlanned(sample).lift.targets
              : props.pending
            ).map((row) => row.id)}
            choose={(item) => {
              const selected = item.stack + item.addition

              if ('save' in props) return props.save(setup, selected)

              setRaw(String(selected))
              show('Change setup')
            }}
          />
        )
      case 'Separate exercise':
        if (!('apply' in props)) return null

        return (
          <form
            className="flex grow flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              const values = new FormData(event.currentTarget)

              props.apply({
                ...choice,
                scope: 'Start a separate exercise',
                sets: Number(values.get('sets')),
                reps: Number(values.get('reps')),
              })
            }}
          >
            <p>
              {getDescription(setup)} · {choice.kg} kg
            </p>

            <label>
              Sets
              <input
                className="block min-h-12 w-full rounded-xl bg-soft px-3"
                name="sets"
                type="number"
                min="1"
                max="8"
                required
                defaultValue="3"
              />
            </label>

            <label>
              Reps per set
              <input
                className="block min-h-12 w-full rounded-xl bg-soft px-3"
                name="reps"
                type="number"
                min="1"
                max="100"
                required
                defaultValue="8"
              />
            </label>

            <p>Today only. These results stay out of planned progression.</p>

            <button type="submit" className={primary}>
              Start separate exercise
            </button>
          </form>
        )
      case 'Attachment':
        return setupSchema.shape.attachment
          .unwrap()
          .options.map((id) => (
            <Row
              key={id}
              title={attachments[id]}
              note={
                id === 'parallel' ? 'Close neutral' : 'Adjustable grip width'
              }
              onClick={() => select(selectAttachment(setup, id))}
            />
          ))
      case 'Machine':
        return setupSchema.shape.station.options
          .filter((id) => id !== 'rack')
          .map((id) => (
            <Row
              key={id}
              title={stations[id].name}
              note={`${stations[id].gym} · ${stations[id].step} kg steps`}
              onClick={() => {
                select({ ...setup, station: id })
              }}
            />
          ))
      case 'Change setup': {
        if (!('apply' in props)) return null

        const { apply, pending, logged } = props
        const next = pending[1]

        return (
          <>
            <p className="text-muted">
              {getDescription(setup)} · {kg} kg
            </p>

            <div className="rounded-2xl bg-tint p-4 text-action">
              <strong>{logged} logged · unchanged</strong>

              <p>Each set keeps its own setup and load.</p>
            </div>

            <h2 className="text-lg font-bold">How do you want to continue?</h2>

            <Row
              title="This set only"
              note={
                next
                  ? `Set ${logged + 1}. Then return to ${getLabel(next.equipment)}.`
                  : 'Last set in this exercise.'
              }
              onClick={() => apply({ ...choice, scope: 'This set only' })}
            />

            <Row
              title="All remaining sets"
              note={`${pending.length} in this exercise only.`}
              onClick={() => apply({ ...choice, scope: 'All remaining sets' })}
            />

            <Row
              title="Start a separate exercise"
              note="Set new targets. Leave this exercise open."
              onClick={() => show('Separate exercise')}
            />

            <button
              type="button"
              className="min-h-12 font-semibold text-action"
              onClick={cancel}
            >
              Keep current setup
            </button>
          </>
        )
      }
      case 'Setup':
        return (
          <>
            <p className="text-muted">{station.gym}</p>

            <Row
              title="Machine"
              note={`${station.name} · ${station.step} kg steps`}
              onClick={() => show('Machine')}
            />

            <Row
              title="Attachment"
              note={getAttachment(setup)}
              onClick={() => show('Attachment')}
            />

            {setup.attachment === 'parallel' ? (
              <p className="rounded-xl bg-tint p-4">
                <strong>Close neutral</strong> · Fixed by the parallel handle.
              </p>
            ) : (
              <>
                <Options
                  label="Grip width"
                  options={setupSchema.shape.width.unwrap().options}
                  value={setup.width}
                  select={(width) => select({ ...setup, width })}
                />

                <Options
                  label="Palms"
                  options={setupSchema.shape.palms
                    .unwrap()
                    .options.filter(
                      (palm) =>
                        setup.attachment !== 'lat' || palm !== 'Neutral',
                    )}
                  value={setup.palms}
                  select={(palms) => select({ ...setup, palms })}
                />
              </>
            )}

            <form
              className="flex grow flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault()

                if (getOptions(setup, kg).length)
                  return show('Available weights')

                if ('save' in props) return props.save(setup, kg)

                if (matches(setup, initial) && kg === props.pending[0]?.kg)
                  return cancel()

                show('Change setup')
              }}
            >
              <div className="flex items-center gap-2 font-semibold">
                <label className="mr-auto" htmlFor="work-kg">
                  Work kg
                </label>

                <button
                  className="size-11 rounded-full bg-soft text-xl"
                  type="button"
                  aria-label="Decrease kg"
                  disabled={kg <= station.step}
                  onClick={() => setRaw(String(kg - station.step))}
                >
                  −
                </button>

                <input
                  className="w-20 rounded-lg text-center text-2xl font-bold"
                  id="work-kg"
                  type="number"
                  inputMode="decimal"
                  min={station.step}
                  step={station.step}
                  required
                  value={raw}
                  onChange={(event) => setRaw(event.target.value)}
                />

                <button
                  className="size-11 rounded-full bg-soft text-xl"
                  type="button"
                  aria-label="Increase kg"
                  onClick={() => setRaw(String(kg + station.step))}
                >
                  +
                </button>
              </div>

              {last && <p className="text-sm text-muted">Last time · {last}</p>}

              {!last && !raw && (
                <p className="text-action">Enter a starting load</p>
              )}

              {planning && (
                <label className="flex items-center gap-3">
                  Setup cue
                  <input
                    className="min-h-11 min-w-0 flex-1 rounded-xl bg-soft px-3"
                    value={setup.cue}
                    onChange={(event) =>
                      setSetup({ ...setup, cue: event.target.value })
                    }
                  />
                </label>
              )}

              <button
                type="submit"
                className={planning ? primary : `${primary} max-[360px]:mt-1`}
              >
                {planning ? 'Use setup' : 'Continue'}
              </button>
            </form>
          </>
        )
    }
  }

  return (
    <main className={shell}>
      <button
        type="button"
        className="flex min-h-11 items-center gap-2 self-start font-semibold text-action"
        onClick={back.action}
      >
        <span aria-hidden="true" className="text-2xl">
          ‹
        </span>

        {back.label}
      </button>

      <div className="flex items-center justify-between">
        <h1
          key={page}
          tabIndex={-1}
          ref={focusElement}
          className="text-3xl font-bold tracking-tight outline-none"
        >
          {page}
        </h1>

        <Bar />
      </div>

      {content()}
    </main>
  )
}
