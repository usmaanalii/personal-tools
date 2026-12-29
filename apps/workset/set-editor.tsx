import { RestControls } from './rest-controls.tsx'
import { restLabel } from './rest.ts'
import { Icon } from '@scratch-pages/ui'
import {
  hasValues,
  newLoad,
  newSet,
  type DraftLoad,
  type DraftSet,
} from './draft.ts'
import type { TrainingSet } from './model.ts'

function LoadFields({
  load,
  label,
  number,
  update,
  remove,
  disabled = false,
}: {
  load: DraftLoad
  label: string
  number: string
  update: (load: DraftLoad) => void
  remove: () => void
  disabled?: boolean
}) {
  return (
    <fieldset
      aria-label={label}
      className={'log-set' + (number.startsWith('D') ? ' log-drop' : '')}
    >
      <span className="log-set-number" aria-hidden="true">
        {number}
      </span>

      <label className="log-field">
        <span className="log-label">Reps</span>

        <input
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          enterKeyHint="next"
          placeholder="—"
          value={load.reps}
          onChange={(e) => update({ ...load, reps: e.currentTarget.value })}
        />
      </label>

      <label className="log-field">
        <span className="log-label">Load</span>

        <input
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          enterKeyHint="next"
          placeholder="—"
          value={load.weight}
          onChange={(e) => update({ ...load, weight: e.currentTarget.value })}
        />
      </label>

      <label className="log-field">
        <span className="log-label">Unit</span>

        <select
          value={load.unit}
          onChange={(e) =>
            update({
              ...load,
              unit: e.currentTarget.value === 'lb' ? 'lb' : 'kg',
              unitEdited: true,
            })
          }
        >
          <option>kg</option>

          <option>lb</option>
        </select>
      </label>

      <button
        className="button ghost log-remove-set"
        type="button"
        aria-label={'Remove ' + label.toLowerCase()}
        disabled={disabled}
        onClick={remove}
      >
        <Icon name="close" />
      </button>
    </fieldset>
  )
}

function lastTime(previous: TrainingSet | undefined) {
  if (!previous) return ''
  return [
    previous.reps == null ? '' : previous.reps + ' reps',
    previous.weight == null ? '' : previous.weight + ' ' + previous.unit,
    restLabel(previous),
  ]
    .filter(Boolean)
    .join(' · ')
}

export function SetEditor({
  sets,
  previous,
  update,
  restTargetSeconds,
}: {
  restTargetSeconds: number | undefined
  sets: DraftSet[]
  previous: TrainingSet[]
  update: (sets: DraftSet[]) => void
}) {
  return (
    <>
      <div className="log-set-list">
        {sets.map((set, index) => {
          function edit(change: Partial<DraftSet>) {
            update(sets.with(index, { ...set, ...change }))
          }
          const last = lastTime(previous[index])
          return (
            <div className="log-set-block" key={set.key}>
              {(index > 0 || set.timer || set.restSeconds !== undefined) && (
                <RestControls
                  number={index + 1}
                  set={set}
                  edit={edit}
                  defaultTarget={restTargetSeconds}
                />
              )}

              <LoadFields
                label={'Set ' + (index + 1)}
                number={String(index + 1)}
                load={set}
                update={edit}
                disabled={sets.length === 1 && !hasValues(set)}
                remove={() =>
                  update(
                    sets.length === 1
                      ? [newSet(set.unit)]
                      : sets.toSpliced(index, 1),
                  )
                }
              />

              {set.drops.length > 0 && (
                <div className="log-drop-stack">
                  {set.drops.map((drop, i) => (
                    <LoadFields
                      key={drop.key}
                      label={'Drop ' + (i + 1) + ' for set ' + (index + 1)}
                      number={'D' + (i + 1)}
                      load={drop}
                      update={(value) =>
                        edit({ drops: set.drops.with(i, value) })
                      }
                      remove={() => edit({ drops: set.drops.toSpliced(i, 1) })}
                    />
                  ))}
                </div>
              )}

              <div className="log-set-tools">
                <button
                  className="button ghost"
                  type="button"
                  onClick={() =>
                    edit({
                      drops: [
                        ...set.drops,
                        newLoad(set.drops.at(-1)?.unit ?? set.unit),
                      ],
                    })
                  }
                >
                  + Add drop
                </button>

                {last && (
                  <span className="log-last-set">
                    Last time<strong>{last}</strong>
                  </span>
                )}

                <button
                  type="button"
                  className="button ghost"
                  disabled={!hasValues(set)}
                  onClick={() =>
                    update(
                      sets.toSpliced(index + 1, 0, {
                        ...set,
                        key: crypto.randomUUID(),
                        timer: undefined,
                        restSeconds: undefined,
                        restNote: undefined,
                      }),
                    )
                  }
                >
                  <Icon name="copy" />
                  Repeat set
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="button secondary grow"
          onClick={() => update([...sets, newSet(sets.at(-1)?.unit)])}
        >
          + Add set
        </button>

        {sets.at(-1)?.reps && !sets.some((s) => s.timer) && (
          <button
            type="button"
            className="button secondary grow"
            onClick={() =>
              update([
                ...sets,
                {
                  ...newSet(sets.at(-1)?.unit),
                  restTargetSeconds,
                  timer: { started: Date.now() },
                },
              ])
            }
          >
            Rest &amp; add set
          </button>
        )}
      </div>
    </>
  )
}
