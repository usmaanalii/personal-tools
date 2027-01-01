import type { Draft } from './plan.ts'

type Result = Draft['results'][number]

export function getDetails(fields: FormData, setup: Result['equipment']) {
  const side = fields.get('side')
  const range = fields.get('range')

  return {
    equipment: {
      ...setup,
      unit: String(fields.get('unit') ?? setup.unit),
      basis: String(fields.get('basis') ?? setup.basis),
    },
    stack: fields.get('stack') ? Number(fields.get('stack')) : undefined,
    addition: fields.get('addition')
      ? Number(fields.get('addition'))
      : undefined,
    note: String(fields.get('note') ?? '').trim() || undefined,
    side: side === 'Left' || side === 'Right' ? side : 'Both',
    partials: Number(fields.get('partials')),
    range: range === 'shortened' ? range : 'lengthened',
    pauseReps: Number(fields.get('pauseReps')),
  } satisfies Partial<Result>
}

export function SetFields({
  row,
  setup,
}: {
  row?: Result
  setup: Result['equipment']
}) {
  const field =
    'block w-full min-h-11 rounded-xl border border-line bg-white px-3'

  return (
    <div className="space-y-2 rounded-2xl bg-soft p-3">
      <label>
        Set note
        <input className={field} name="note" defaultValue={row?.note} />
      </label>

      <label>
        Load basis
        <select className={field} name="basis" defaultValue={setup.basis}>
          <option value="total">Total</option>

          <option value="stack">Stack</option>

          <option>Per hand</option>

          <option>Per side</option>
        </select>
      </label>

      <label>
        Stack reading
        <input
          className={field}
          type="number"
          name="stack"
          min="0"
          step="any"
          defaultValue={row?.stack}
        />
      </label>

      <label>
        Added weight
        <input
          className={field}
          type="number"
          name="addition"
          min="0"
          step="any"
          defaultValue={row?.addition}
        />
      </label>

      {row && (
        <label>
          Measured rest in seconds
          <input
            className={field}
            type="number"
            name="rest"
            min="0"
            defaultValue={row.rest}
          />
        </label>
      )}

      <label>
        Side
        <select className={field} name="side" defaultValue={row?.side}>
          <option>Both</option>

          <option>Left</option>

          <option>Right</option>
        </select>
      </label>

      <label>
        Extra partial reps
        <input
          className={field}
          type="number"
          name="partials"
          min="0"
          defaultValue={row?.partials}
        />
      </label>

      <label>
        Partial range
        <select className={field} name="range" defaultValue={row?.range}>
          <option>lengthened</option>

          <option>shortened</option>
        </select>
      </label>

      <label>
        Rest-pause reps
        <input
          className={field}
          type="number"
          name="pauseReps"
          min="0"
          defaultValue={row?.pauseReps}
        />
      </label>
    </div>
  )
}

export function Details({ row }: { row: Result }) {
  const { unit, basis } = row.equipment
  const stack = row.stack === undefined ? '' : ` · ${row.stack} ${unit} stack`
  const added = row.addition === undefined ? '' : ` + ${row.addition} ${unit}`

  return (
    <>
      <p className="text-sm text-muted">
        {row.side ?? 'Both'} · {basis}
        {stack}
        {added}
      </p>

      {row.note && <p className="break-words">{row.note}</p>}

      {!!row.partials && (
        <p>
          {row.side} · {row.partials} {row.range} partials
        </p>
      )}

      {!!row.pauseReps && <p>Rest-pause · {row.pauseReps} reps</p>}
    </>
  )
}

export function getTotals(results: Draft['results']) {
  const all = results.flatMap((row) => [
    row,
    ...row.drops.map((drop) => ({
      ...drop,
      equipment: drop.equipment ?? row.equipment,
    })),
  ])
  const keyOf = ({ equipment }: Pick<Result, 'equipment'>) =>
    `${equipment.unit} · ${equipment.basis}`
  const groups = Array.from(new Set(all.map(keyOf)), (key) => {
    const rows = all.filter((row) => keyOf(row) === key)
    const volume = rows.reduce((total, row) => total + row.kg * row.reps, 0)
    const heaviest = Math.max(
      0,
      ...results.filter((row) => keyOf(row) === key).map((row) => row.kg),
    )

    return {
      key,
      volume: Number(volume.toFixed(6)),
      heaviest,
      label: rows[0]?.equipment.unit,
    }
  })

  return {
    total: all.reduce((sum, row) => sum + row.reps, 0),
    groups,
    heaviest: Math.max(0, ...results.map((row) => row.kg)),
  }
}
