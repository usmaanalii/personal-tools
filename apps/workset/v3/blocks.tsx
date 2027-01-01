import { useState } from 'react'
import { getBaseLift, split, buildLift, getSessions } from './rounds.ts'
import { getLabel, getAttachment, matches } from './equipment.ts'
import {
  getExercises,
  getSummary,
  hasOtherSetup,
  getExerciseDraft,
  getPlanned,
  startWorkout,
  type Block,
  type Sample,
} from './plan.ts'
import { field, action, Movement, getMovement } from './freestyle.tsx'
import { primary, Row } from './controls.tsx'
import { StartEditor, applyReduction } from './starts.tsx'

function getDays(sample: Sample) {
  const current = sample.blocks.at(-1)

  if (current) return current.days

  const draft = startWorkout(getPlanned(sample))
  const upper = [
    draft.plan.lift,
    ...draft.extras.map((item) => getExerciseDraft(draft, item).plan.lift),
  ]

  return split.map((name, index) => ({
    id: name.toLowerCase().replace(' ', '-'),
    name,
    lifts: index ? [getBaseLift(sample, index)] : upper,
  }))
}

function copyBlock(sample: Sample): Block {
  const days = getDays(sample).map((day) => ({
    ...day,
    lifts: day.lifts.map((item) => {
      const slot = crypto.randomUUID()

      return {
        ...item,
        slot,
        start: undefined,
        manualStart: undefined,
        copiedRole: item.equipment.role,
        prescription: slot,
        suggestion: undefined,
        equipment: { ...item.equipment, role: slot },
      }
    }),
  }))

  return {
    id: crypto.randomUUID(),
    name: 'Strength',
    target: 8,
    effective: 1,
    days,
  }
}

function editSplit(sample: Sample, effective: number) {
  const current = sample.blocks.at(-1) ?? {
    id: 'base',
    name: 'Base',
    target: 12,
    days: getDays(sample),
  }

  return { ...current, effective }
}

export function BlockDraft({
  sample,
  save,
  cancel,
  effective,
}: {
  sample: Sample
  save: (block: Block) => void
  cancel: () => void
  effective?: number
}) {
  const [block, edit] = useState<Block>(() =>
    effective
      ? editSplit(sample, effective)
      : (sample.next ?? copyBlock(sample)),
  )
  const { days } = block
  const [opened, open] = useState<string>()
  const [selected, select] = useState<string>()
  const [review, setReview] = useState<string>()
  const [adding, add] = useState(false)
  const [replacement, replace] =
    useState<Block['days'][number]['lifts'][number]>()
  const trials = sample.sessions
    .filter((session) => session.after === sample.closed.at(-1)?.id)
    .flatMap((session) => session.trials)
  const trial = trials.find((item) => item.id === review)
  const day = days.find((item) => item.id === opened)
  const lift = replacement ?? day?.lifts.find((item) => item.slot === selected)

  function close() {
    select(undefined)
    setReview(undefined)
    replace(undefined)
  }

  if (day && lift)
    return (
      <StartEditor
        active={Boolean(effective)}
        destination={day.name}
        sample={sample}
        lift={lift}
        reduction={effective || lift.manualStart ? 0 : (block.reduction ?? 0)}
        cancel={close}
        confirm={(next) => {
          const lifts = selected
            ? day.lifts.map((item) => (item.slot === selected ? next : item))
            : [...day.lifts, next]

          edit({
            ...block,
            days: days.map((item) => (item === day ? { ...day, lifts } : item)),
          })
          close()
        }}
      />
    )

  if (adding)
    return (
      <form
        key="new-workout"
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const { id, name, kg, equipment } = getMovement(data)
          const exercise = {
            ...buildLift(id, name, kg),
            equipment,
            setup: getLabel(equipment),
            attachment: getAttachment(equipment),
          }

          if (day) {
            edit({
              ...block,
              days: days.map((item) =>
                item === day
                  ? { ...item, lifts: [...item.lifts, exercise] }
                  : item,
              ),
            })
            add(false)

            return
          }

          const workout = {
            id: crypto.randomUUID(),
            name: String(data.get('workout')).trim(),
            lifts: [exercise],
          }

          edit({ ...block, days: [...days, workout] })
          open(workout.id)
          add(false)
        }}
      >
        {!day && (
          <label>
            Workout name
            <input className={field} required pattern=".*\S.*" name="workout" />
          </label>
        )}

        <Movement />

        <button className={primary} type="submit">
          {day ? 'Add exercise' : 'Add to split'}
        </button>

        <button type="button" className={action} onClick={() => add(false)}>
          Cancel
        </button>
      </form>
    )

  if (trial) {
    const history = getSessions(sample)
      .flatMap(getExercises)
      .filter(
        (row) =>
          row.results.length &&
          !hasOtherSetup(row) &&
          matches(
            { ...trial.equipment, role: row.plan.lift.equipment.role },
            row.plan.lift.equipment,
          ),
      )
    const adopt = (target?: string) => {
      const slot = crypto.randomUUID()
      const equipment = { ...trial.equipment, role: slot }

      select(target)
      replace({
        ...buildLift(slot, trial.name, trial.kg),
        equipment,
        setup: getLabel(equipment),
        attachment: getAttachment(equipment),
        trialId: trial.id,
      })
    }

    return (
      <>
        <Row
          title={trial.name}
          note={`${getLabel(trial.equipment)} · ${trial.kg} kg × ${trial.reps}`}
        />

        {history.map((row) => (
          <p key={row.plan.id + row.plan.lift.slot}>
            {row.plan.lift.min}–{row.plan.lift.max} · {getSummary(row.results)}
          </p>
        ))}

        <label>
          Destination
          <select
            className={field}
            value={opened ?? ''}
            onChange={(event) => open(event.target.value)}
          >
            <option value="">Choose a workout</option>

            {days.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        {day?.lifts.map((item) => (
          <div className="flex flex-wrap justify-between" key={item.slot}>
            <button
              type="button"
              className={action}
              onClick={() => select(item.slot)}
            >
              Tweak {item.name}
            </button>

            <button
              type="button"
              className={action}
              onClick={() => adopt(item.slot)}
            >
              Replace {item.name}
            </button>
          </div>
        ))}

        {day && (
          <>
            <button type="button" className={action} onClick={() => adopt()}>
              Add trial as a new exercise
            </button>

            <button type="button" className={action} onClick={close}>
              Keep workout unchanged
            </button>
          </>
        )}

        <button type="button" className={action} onClick={close}>
          Decide later
        </button>
      </>
    )
  }

  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const updated = effective
          ? days
          : days.map((day) => ({
              ...day,
              lifts: day.lifts.map((item) =>
                applyReduction(item, block.reduction ?? 0),
              ),
            }))

        save({ ...block, name: block.name.trim(), days: updated })
      }}
    >
      {!effective && (
        <label>
          Block name
          <input
            className={field}
            required
            pattern=".*\S.*"
            value={block.name}
            onChange={(event) => edit({ ...block, name: event.target.value })}
          />
        </label>
      )}

      <label>
        Target rounds
        <input
          className={field}
          required
          min="1"
          type="number"
          inputMode="numeric"
          value={block.target || ''}
          onChange={(event) =>
            edit({ ...block, target: Number(event.target.value) })
          }
        />
      </label>

      {!effective && (
        <label>
          Reduction (%)
          <input
            className={field}
            type="number"
            inputMode="decimal"
            min="0"
            max="99.99"
            step="any"
            value={block.reduction ?? ''}
            onChange={(event) =>
              edit({
                ...block,
                reduction: event.target.valueAsNumber || undefined,
              })
            }
          />
        </label>
      )}

      {!effective &&
        trials.map((item) => (
          <Row
            key={item.id}
            title={`Review ${item.name} · ${item.kg} kg × ${item.reps}`}
            note={getLabel(item.equipment)}
            onClick={() => {
              open(undefined)
              setReview(item.id)
            }}
          />
        ))}

      {days.map((day, index) => (
        <section key={day.id}>
          <Row
            title={day.name}
            note={day.lifts.map((item) => item.name).join(' · ')}
            onClick={() => open(opened === day.id ? undefined : day.id)}
          />

          {opened === day.id && (
            <div className="pl-4">
              {day.lifts.map((item, order) => (
                <div key={item.slot} className="flex items-center gap-2">
                  <Row
                    title={item.name}
                    note={`${item.setup} · ${item.targets[0]?.kg} kg`}
                    onClick={() => select(item.slot)}
                  />

                  {order > 0 && (
                    <button
                      type="button"
                      className="size-11 shrink-0 text-action"
                      aria-label={`Move ${item.name} up`}
                      onClick={() => {
                        const lifts = day.lifts
                          .toSpliced(order, 1)
                          .toSpliced(order - 1, 0, item)

                        edit({
                          ...block,
                          days: days.map((row) =>
                            row === day ? { ...day, lifts } : row,
                          ),
                        })
                      }}
                    >
                      ↑
                    </button>
                  )}
                </div>
              ))}

              <button
                type="button"
                className={action}
                onClick={() => add(true)}
              >
                Add exercise
              </button>
            </div>
          )}

          <div className="flex justify-between">
            {index > 0 && (
              <button
                type="button"
                className={action}
                aria-label={`Move up · ${day.name}`}
                onClick={() =>
                  edit({
                    ...block,
                    days: days.toSpliced(index, 1).toSpliced(index - 1, 0, day),
                  })
                }
              >
                Move up
              </button>
            )}

            {days.length > 1 && (
              <button
                type="button"
                className={action}
                aria-label={`Remove ${day.name}`}
                onClick={() =>
                  edit({ ...block, days: days.toSpliced(index, 1) })
                }
              >
                Remove
              </button>
            )}
          </div>
        </section>
      ))}

      <button
        type="button"
        className={action}
        onClick={() => {
          open(undefined)
          add(true)
        }}
      >
        Add workout
      </button>

      <button className={primary} type="submit">
        {effective ? `Apply from round ${effective}` : 'Save draft'}
      </button>

      <button type="button" className={action} onClick={cancel}>
        Cancel edit
      </button>
    </form>
  )
}
