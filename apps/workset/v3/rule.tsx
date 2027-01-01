import { useState } from 'react'
import { getEquipmentStep } from './weights.ts'
import { primary } from './controls.tsx'
import { getScheme, getThreshold, type Draft, type Sample } from './plan.ts'

const field =
  'block w-full rounded-xl border border-line bg-white p-3 font-normal'

export function Rule({
  plan,
  save,
  cancel,
}: {
  plan: Draft['plan']
  save: (row: Sample['rules'][number]) => void
  cancel: () => void
}) {
  const { lift, round } = plan
  const [rule, setRule] = useState(lift.rule)
  const [block, setBlock] = useState(true)
  const threshold = getThreshold({ ...lift, rule })
  const equipment = rule.increment === 'Equipment step'
  const kg = lift.targets[0]?.kg ?? 0
  const next = equipment ? getEquipmentStep(lift.equipment, kg) : kg + rule.step

  return (
    <form
      className="flex grow flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        save({
          slot: lift.slot,
          group: lift.group,
          round,
          block: block ? 'Base' : undefined,
          rule,
        })
      }}
    >
      <p className="text-muted">{getScheme(lift)}</p>

      <label className="font-bold">
        Method
        <select
          className={field}
          value={rule.method}
          onChange={(e) => {
            const method = e.target.value

            if (
              method === 'Linear' ||
              method === 'Fixed' ||
              method === 'Double progression'
            )
              setRule({ ...rule, method })
          }}
        >
          <option>Double progression</option>

          <option>Linear</option>

          <option>Fixed</option>
        </select>
      </label>

      {rule.method === 'Linear' && (
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={threshold !== 0}
            onChange={(e) =>
              setRule({ ...rule, threshold: e.target.checked ? lift.min : 0 })
            }
          />
          Require minimum reps
        </label>
      )}

      {rule.method === 'Linear' && threshold !== 0 && (
        <label>
          Minimum reps
          <input
            required
            type="number"
            min={lift.min}
            max={lift.max}
            className={field}
            defaultValue={threshold}
            onChange={(e) =>
              setRule({
                ...rule,
                threshold: e.target.valueAsNumber || lift.min,
              })
            }
          />
        </label>
      )}

      {rule.method !== 'Fixed' && (
        <>
          <label className="font-bold">
            Progress sets
            <select
              className={field}
              value={rule.scope}
              onChange={(e) =>
                setRule({
                  ...rule,
                  scope:
                    e.target.value === 'Together'
                      ? 'Together'
                      : 'Independently',
                })
              }
            >
              <option>Together</option>

              <option>Independently</option>
            </select>
          </label>

          <label className="font-bold">
            Increment
            <select
              className={field}
              value={rule.increment ?? 'Fixed weight'}
              onChange={(e) =>
                setRule({
                  ...rule,
                  increment:
                    e.target.value === 'Equipment step'
                      ? 'Equipment step'
                      : 'Fixed weight',
                })
              }
            >
              <option>Fixed weight</option>

              <option>Equipment step</option>
            </select>
          </label>

          {!equipment && (
            <label className="font-bold">
              Increase · kg
              <input
                className={field}
                required
                type="number"
                min="0.01"
                step="0.01"
                defaultValue={rule.step}
                onChange={(e) =>
                  setRule({
                    ...rule,
                    step: e.target.valueAsNumber || lift.rule.step,
                  })
                }
              />
            </label>
          )}
        </>
      )}

      <p role="status" className="rounded-xl bg-tint p-4 text-action">
        {rule.method === 'Fixed'
          ? 'Keep the same load.'
          : `${threshold ? `At ${threshold} reps` : 'Without a rep minimum'}, move to ${next} kg. ${rule.scope === 'Together' ? 'All sets must qualify.' : 'Each set progresses separately.'}`}{' '}
        Complete all working sets first.
      </p>

      <label>
        Rule scope
        <select
          className={field}
          onChange={(e) => setBlock(e.target.value === 'Block')}
        >
          <option>Block</option>

          <option>Cycle default</option>
        </select>
      </label>

      <p>
        {block ? 'Base' : 'Cycle · Block overrides take priority'} · Upper A ·
        Round {round} onwards
      </p>

      <button className={primary} type="submit">
        Done
      </button>

      <button type="button" className="min-h-11 text-action" onClick={cancel}>
        Cancel
      </button>
    </form>
  )
}
