import { useEffect, useState } from 'react'
import type { DraftSet } from './draft.ts'
import { duration, elapsed, maxRest, restLabel } from './rest.ts'

export function SecondInput({
  label,
  seconds,
  placeholder,
  change,
}: {
  label: string
  seconds: number | undefined
  placeholder?: string
  change: (seconds: number | undefined) => void
}) {
  return (
    <label className="log-field">
      <span className="log-label">{label}</span>

      <input
        aria-label={label}
        type="number"
        min="0"
        step="1"
        max={maxRest}
        placeholder={placeholder ?? 'Optional'}
        inputMode="numeric"
        value={seconds ?? ''}
        onChange={(e) => {
          const field = e.currentTarget
          if (!field.value) change(undefined)
          else if (field.validity.valid) change(field.valueAsNumber)
        }}
      />
    </label>
  )
}

function RunningRest({
  timer,
  target,
  edit,
}: {
  timer: NonNullable<DraftSet['timer']>
  target: number | undefined
  edit: (change: Partial<DraftSet>) => void
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(interval)
  }, [])
  const actual = elapsed(timer.started, now)
  const goal =
    target === undefined ? undefined : target + (timer.extension ?? 0)
  return (
    <div className="flex flex-wrap items-center gap-x-2 rounded-lg bg-tint px-2 py-1">
      <span className="grow text-sm font-bold tabular-nums" role="timer">
        {duration(actual)}

        {goal !== undefined ? ' / ' + duration(goal) : ''}
      </span>

      {goal !== undefined && goal + 30 <= maxRest && (
        <button
          type="button"
          className="button ghost"
          onClick={() =>
            edit({
              timer: { ...timer, extension: (timer.extension ?? 0) + 30 },
            })
          }
        >
          +30s
        </button>
      )}

      <button
        type="button"
        className="button primary"
        onClick={() =>
          edit({
            restSeconds: elapsed(timer.started, Date.now()),
            timer: undefined,
          })
        }
      >
        End rest
      </button>

      <button
        type="button"
        className="button ghost"
        onClick={() => edit({ timer: undefined })}
      >
        Cancel
      </button>
    </div>
  )
}

export function RestControls({
  set,
  number,
  defaultTarget,
  edit,
}: {
  set: DraftSet
  number: number
  defaultTarget: number | undefined
  edit: (change: Partial<DraftSet>) => void
}) {
  const target = set.restTargetSeconds ?? defaultTarget
  const label = restLabel(
    {
      ...(set.restSeconds === undefined
        ? {}
        : { restSeconds: set.restSeconds }),
      ...(set.restTargetSeconds === undefined
        ? {}
        : { restTargetSeconds: set.restTargetSeconds }),
      ...(set.restNote ? { restNote: set.restNote } : {}),
    },
    defaultTarget,
  )
  return (
    <div className="mb-1">
      {set.timer && (
        <RunningRest timer={set.timer} target={target} edit={edit} />
      )}

      <details className="text-sm">
        <summary className="min-h-11 py-3 font-semibold text-muted">
          {label ||
            'Rest before set ' +
              number +
              (target === undefined ? '' : ' · ' + duration(target))}
        </summary>

        <div className="grid grid-cols-2 gap-2 pb-3">
          <SecondInput
            label="Target (s)"
            seconds={set.restTargetSeconds}
            placeholder={defaultTarget?.toString() ?? 'Optional'}
            change={(seconds) => edit({ restTargetSeconds: seconds })}
          />

          <SecondInput
            label="Actual (s)"
            seconds={set.restSeconds}
            change={(seconds) =>
              edit({
                restSeconds: seconds,
                timer: undefined,
                ...(seconds !== undefined && target !== undefined
                  ? { restTargetSeconds: target }
                  : {}),
              })
            }
          />

          <label className="log-field col-span-2">
            <span className="sr-only">Rest note</span>

            <input
              placeholder="Why longer? e.g. fatigue"
              value={set.restNote ?? ''}
              onChange={(e) => edit({ restNote: e.currentTarget.value })}
            />
          </label>

          {!set.timer && (
            <button
              type="button"
              className="button secondary col-span-2"
              onClick={() =>
                edit({
                  timer: { started: Date.now() },
                  restTargetSeconds: target,
                })
              }
            >
              Start rest
            </button>
          )}
        </div>
      </details>
    </div>
  )
}
