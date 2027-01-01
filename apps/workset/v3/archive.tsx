import { useEffect, useState } from 'react'
import { focusElement, primary } from './controls.tsx'
import { getLabel, getAttachment } from './equipment.ts'
import {
  SetupPicker,
  getSetup,
  useDecisions,
  writeDecisions,
  ImportError,
  type Decisions,
  type Imports,
  type ImportsData,
} from './imports.tsx'
import type { Workout } from '../model.ts'

function buildSession(index: number) {
  const isPull = index % 4 === 0 && index < 232
  const week = Math.floor(index / 4)
  const day = new Date(
    Date.UTC(2025, 0, 16 - week * 7 - Math.ceil((index % 4) * 1.5)),
  )
    .toISOString()
    .slice(0, 10)
  const title = isPull ? 'Upper A' : 'Lower A'
  const prefix = [index + 100, day, title]

  function sets(name: string, kg: number, reps: number[], evidence = '') {
    return reps.map((count, i) =>
      [...prefix, name, i + 1, count, kg, 'kg', evidence].join(','),
    )
  }

  if (!isPull)
    return [
      ...sets('Squat', 70, [8, 8, 7]),
      ...sets('Leg Press', 100, [10, 10, 9]),
      ...sets('Leg Curl', 30, [12, 11, 10]),
      ...sets('Calf Raise', 45, [12, 12, 12]),
    ]

  return [
    ...sets('Lat Pulldown', 50, [8, 8, 7], getEvidence(week)),
    ...sets('Bench Press', 85, [8, 8, 8, 8]),
    ...sets('Cable Row', 45, [10, 10, 10]),
    ...sets('Lateral Raise', 10, [12, 12, 12]),
    ...sets('Triceps Pushdown', 20, [12, 12, 12]),
  ]
}

function getEvidence(week: number) {
  if (week < 48) return 'Tower 2 · Close neutral · Parallel handle'
  if (week < 52) return 'Tower 2 · Wide neutral · Multi-grip bar'

  return ''
}

export function buildHistoryFile() {
  return {
    name: 'synthetic-history.csv',
    text: [
      'Workout #,Date,Workout,Exercise,Set #,Reps,Weight,Unit,Recorded setup',
      ...Array.from({ length: 248 }, (_, index) => buildSession(index)).flat(),
    ].join('\r\n'),
  }
}

function dateOf(row: Workout, options: Intl.DateTimeFormatOptions) {
  return new Date(row.date).toLocaleDateString('en-GB', {
    ...options,
    timeZone: 'UTC',
  })
}

function byMonth(rows: Workout[], compact = false) {
  const groups = new Map<string, Workout[]>()

  for (const row of rows) {
    const month = dateOf(row, { month: 'long', year: 'numeric' })
    const label =
      compact && groups.size >= 3 && !groups.has(month)
        ? 'Earlier in ' + row.date.slice(0, 4)
        : month
    groups.set(label, [...(groups.get(label) ?? []), row])
  }

  return groups
}

function total(row: Workout) {
  return row.exercises.reduce(
    (count, exercise) => count + exercise.sets.length,
    0,
  )
}

const heading = 'text-4xl font-bold tracking-tight outline-none'
const action = 'min-h-11 text-left text-action'
const chevron = 'mr-1 size-2.5 shrink-0 -rotate-45 border-r-2 border-b-2'
const archiveRow = 'flex w-full min-h-12 items-center gap-3 text-left'
const rowStyle =
  'flex w-full min-h-14 items-center justify-between gap-2 border-b border-line py-3 text-left'

function pullOf(row: Workout) {
  return row.exercises.find((ex) => ex.name === 'Lat Pulldown')
}

function evidence(row: Workout) {
  const sets = pullOf(row)?.sets
  const label = sets?.[0]?.raw?.['Recorded setup']

  if (
    !label ||
    !sets?.every(
      (set) => set.raw?.['Recorded setup'] === label && set.unit === 'kg',
    )
  )
    return

  return label
}

function buildChange(
  data: ImportsData,
  decisions: Decisions,
  row: Workout,
  setup: string,
) {
  const exercise = pullOf(row)
  const history = decisions.filter((item) => item.workoutId === row.id)
  const previous = history.at(-1)?.mappings ?? {}

  if (!exercise) throw new Error('Missing exercise')

  const change = {
    digest: data.current.digest,
    workoutId: row.id,
    base: history.length,
    include: true,
    mappings: { ...previous, [exercise.id]: setup },
  }

  return {
    change,
    restore: { ...change, base: history.length + 1, mappings: previous },
  }
}

function MatchList({
  rows,
  setup,
  uncertain,
  back,
  apply,
  saving,
}: {
  rows: Workout[]
  setup: string
  uncertain: number
  back: () => void
  apply: (items: Workout[]) => void
  saving: boolean
}) {
  const [checked, check] = useState(rows)
  const groups = byMonth(rows, true)
  const equipment = getSetup(setup)
  const grouped = rows.length > 5
  const noun = checked.length === 1 ? 'exercise' : 'exercises'

  if (!equipment) throw new Error('Unknown match setup')

  function option(row: Workout) {
    const date = dateOf(row, { dateStyle: 'medium' })
    const description = `${row.title} · ${pullOf(row)?.sets.length} sets`

    return (
      <label
        key={row.id}
        className="relative flex min-h-12 cursor-pointer items-center gap-3"
      >
        <span
          className={
            grouped ? 'min-w-15 font-semibold' : 'min-w-26 font-semibold'
          }
        >
          {grouped ? dateOf(row, { day: 'numeric', month: 'short' }) : date}
        </span>

        <span className="flex-1 text-sm text-muted">{description}</span>

        <input
          type="checkbox"
          aria-label={`${date} · ${description}`}
          className="size-6 shrink-0 cursor-pointer appearance-none rounded-full border border-muted checked:border-action checked:bg-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action forced-colors:appearance-auto"
          checked={checked.includes(row)}
          onChange={(event) =>
            check(
              event.currentTarget.checked
                ? [...checked, row]
                : checked.filter((item) => item !== row),
            )
          }
        />

        {checked.includes(row) && (
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute right-0 size-6 text-white forced-colors:hidden"
            viewBox="0 0 24 24"
          >
            <path
              d="m6 12 4 4 8-8"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        )}
      </label>
    )
  }

  return (
    <>
      <button type="button" disabled={saving} className={action} onClick={back}>
        ‹ Lat Pulldown
      </button>

      <h1 className={heading} tabIndex={-1} ref={focusElement}>
        Review matches
      </h1>

      <div>
        <strong>{getLabel(equipment)}</strong>

        <p className="text-sm text-muted">{getAttachment(equipment)}</p>
      </div>

      <div className="flex items-center justify-between">
        <span aria-live="polite">
          {checked.length} of {rows.length} selected
        </span>

        <button
          type="button"
          className={action}
          disabled={saving}
          onClick={() => check(checked.length ? [] : rows)}
        >
          {checked.length ? 'Clear all' : 'Select all'}
        </button>
      </div>

      <fieldset
        className="border-y border-line"
        disabled={saving}
        aria-label="Matching exercises"
      >
        {!grouped
          ? rows.map(option)
          : Array.from(groups, ([label, items], i) => (
              <details
                key={label}
                open={i === 0}
                className="group open:border-b open:border-line last:border-none"
              >
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 focus-visible:outline-2 focus-visible:outline-action [&::-webkit-details-marker]:hidden">
                  <span className="flex-1 text-sm font-semibold">{label}</span>

                  <span className="text-sm text-muted">
                    {items.filter((item) => checked.includes(item)).length} of{' '}
                    {items.length}
                  </span>

                  <span
                    aria-hidden="true"
                    className={chevron + ' border-muted group-open:rotate-45'}
                  />
                </summary>

                {items.map(option)}
              </details>
            ))}
      </fieldset>

      <p className="text-sm text-muted">
        {uncertain} uncertain matches left for review
      </p>

      <button
        type="button"
        className={
          primary + ' disabled:bg-line disabled:text-muted disabled:opacity-100'
        }
        disabled={!checked.length || saving}
        onClick={() => apply(checked)}
      >
        {checked.length === 0
          ? 'Apply setup'
          : `Apply to ${checked.length} ${noun}`}
      </button>
    </>
  )
}

export function Archive({
  data,
  reviewing,
  navigate,
}: Parameters<typeof Imports>[0]) {
  const [workout, open] = useState<Workout>()
  const [expanded, expand] = useState<string>()
  const rows = data.current.workouts
  const [stored, setDecisions] = useDecisions(data)
  const [proposal, propose] = useState('')
  const [preview, setPreview] = useState(false)
  const [undo, setUndo] = useState<Decisions>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!workout || !undo.length) return

    const timer = window.setTimeout(() => setUndo([]), 10000)

    return () => window.clearTimeout(timer)
  }, [workout, undo])

  if (!stored) return <ImportError />

  const decisions = stored
  const latest = new Map(decisions.map((item) => [item.workoutId, item]))
  const pending = rows.filter((row) => {
    const pull = pullOf(row)

    return pull && !latest.get(row.id)?.mappings[pull.id]
  })
  const next = pending[0]
  const position = workout ? pending.indexOf(workout) + 1 : 0
  const matches = pending.filter((item) => evidence(item) === proposal)
  const uncertain = pending.filter((item) => !evidence(item)).length

  async function commit(changes: Decisions, restore: Decisions, batch = false) {
    if (saving) return

    setSaving(true)

    try {
      const updated = await writeDecisions(data, decisions, changes)

      setDecisions(updated)
      setUndo(restore)
      setPreview(false)
      propose('')
      setError('')

      if (batch) open(undefined)
    } catch {
      setError('Couldn’t save. Reload and check History.')
    } finally {
      setSaving(false)
    }
  }

  function apply(items: Workout[]) {
    const batch = items.map((item) =>
      buildChange(data, decisions, item, proposal),
    )

    return commit(
      batch.map((entry) => entry.change),
      batch.map((entry) => entry.restore),
      true,
    )
  }

  function choose(value: string) {
    if (!workout) return

    setUndo([])

    if (
      evidence(workout) === value &&
      pending.includes(workout) &&
      pending.some((item) => item !== workout && evidence(item) === value)
    ) {
      propose(value)

      return
    }

    return saveOne(workout, value)
  }

  function saveOne(row: Workout, value: string) {
    const { change, restore } = buildChange(data, decisions, row, value)

    return commit([change], [restore])
  }

  function show(item: Workout) {
    setUndo([])
    propose('')
    open(item)
    expand(item.exercises[0]?.id)
  }

  if (!reviewing)
    return (
      <button
        type="button"
        className={rowStyle + ' text-action'}
        onClick={() => navigate('Imports')}
      >
        {pending.length ? 'Review imported workouts' : 'Imported workouts'}{' '}
        <span className="text-muted">
          {pending.length || 'All reviewed'} <span aria-hidden="true">›</span>
        </span>
      </button>
    )

  if (!workout)
    return (
      <>
        <button
          type="button"
          className={action}
          onClick={() => navigate('History')}
        >
          ‹ History
        </button>

        <h1 className={heading} ref={focusElement} tabIndex={-1}>
          Imported workouts
        </h1>

        <p className="text-muted">
          {rows.length} workouts ·{' '}
          {pending.length ? `${pending.length} to review` : 'All reviewed'}
        </p>

        {error && <p role="alert">{error}</p>}

        {undo.length > 0 && (
          <div className={archiveRow + ' justify-between'}>
            <span aria-hidden="true">✓</span>

            <span className="flex-1" role="status">
              {undo.length} {undo.length === 1 ? 'setup' : 'setups'} saved
            </span>

            <button
              type="button"
              disabled={saving}
              className={action}
              onClick={() => commit(undo, [])}
            >
              Undo
            </button>
          </div>
        )}

        {next && (
          <button
            type="button"
            className={rowStyle + ' font-semibold text-action'}
            onClick={() => show(next)}
          >
            Review next
            <span aria-hidden="true" className={chevron} />
          </button>
        )}

        {Array.from(byMonth(rows), ([label, items]) => (
          <section key={label}>
            <h2 className="mt-3 text-sm font-semibold text-muted">{label}</h2>

            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                className={archiveRow + ' py-2'}
                onClick={() => show(item)}
              >
                <span className="flex-1">
                  <strong className="block text-lg">{item.title}</strong>

                  <span className="text-sm text-muted">
                    {dateOf(item, { day: 'numeric', month: 'short' })} ·{' '}
                    {item.exercises.length} exercises · {total(item)} sets
                  </span>
                </span>

                {pending.includes(item) && (
                  <span className="text-sm text-action">1 to review</span>
                )}

                <span
                  aria-hidden="true"
                  className={chevron + ' border-muted'}
                />
              </button>
            ))}
          </section>
        ))}
      </>
    )

  if (preview)
    return (
      <>
        {error && <p role="alert">{error}</p>}

        <MatchList
          rows={matches}
          setup={proposal}
          uncertain={uncertain}
          saving={saving}
          apply={apply}
          back={() => setPreview(false)}
        />
      </>
    )

  return (
    <>
      <div className="flex items-center justify-between">
        <button
          type="button"
          className={action}
          disabled={saving}
          onClick={() => {
            setUndo([])
            open(undefined)
          }}
        >
          ‹ Imports
        </button>

        {position > 0 && (
          <span className="text-sm text-muted">
            {position} of {pending.length}
          </span>
        )}
      </div>

      {error && <p role="alert">{error}</p>}

      <h1 className={heading} ref={focusElement} tabIndex={-1}>
        {workout.title}
      </h1>

      <p className="text-muted">
        {dateOf(workout, { dateStyle: 'medium' })} · {workout.exercises.length}{' '}
        exercises · {total(workout)} sets
      </p>

      {workout.exercises.map((ex) => (
        <section key={ex.id}>
          <button
            type="button"
            className={rowStyle}
            aria-expanded={expanded === ex.id}
            onClick={() => expand(expanded === ex.id ? undefined : ex.id)}
          >
            <strong className="text-lg">{ex.name}</strong>

            <span className="text-muted">
              {ex.sets.length} sets {expanded === ex.id ? '⌃' : '›'}
            </span>
          </button>

          {expanded === ex.id && ex.name === 'Lat Pulldown' && (
            <SetupPicker
              value={proposal || latest.get(workout.id)?.mappings[ex.id] || ''}
              disabled={saving}
              change={choose}
            />
          )}

          {expanded === ex.id &&
            ex.sets.map((set) => (
              <div
                key={set.number}
                className="flex justify-between border-b border-line py-2"
              >
                Set {set.number}
                <strong>
                  {set.weight} {set.unit} × {set.reps}
                </strong>
              </div>
            ))}

          {expanded === ex.id && ex.name === 'Lat Pulldown' && proposal && (
            <div>
              <p className="mt-4 text-sm text-muted">Apply setup to</p>

              <button
                type="button"
                className={rowStyle + ' text-action'}
                disabled={saving}
                onClick={() => saveOne(workout, proposal)}
              >
                This exercise only
              </button>

              <button
                type="button"
                className={rowStyle + ' text-action'}
                disabled={saving}
                onClick={() => setPreview(true)}
              >
                Review {matches.length} matches
              </button>

              <p className="text-sm text-muted">Includes this workout.</p>
            </div>
          )}

          {expanded === ex.id &&
            ex.name === 'Lat Pulldown' &&
            undo.length > 0 && (
              <div className="flex items-center gap-3 text-muted">
                <span aria-hidden="true">✓</span>

                <span role="status">Saved</span>

                <button
                  type="button"
                  className={action}
                  disabled={saving}
                  onClick={() => commit(undo, [])}
                >
                  Undo
                </button>
              </div>
            )}
        </section>
      ))}
    </>
  )
}
