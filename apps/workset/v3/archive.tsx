import { useEffect, useState } from 'react'
import { focusElement } from './controls.tsx'
import {
  chevron,
  SelectionRow,
  DisclosureRow,
  SaveConfirmation,
  PrimaryAction,
} from './review-controls.tsx'
import { getLabel, getAttachment } from './equipment.ts'
import {
  SetupPicker,
  getOptions,
  useDecisions,
  writeDecisions,
  ImportError,
  type Decisions,
  type Imports,
  type ImportsData,
} from './imports.tsx'
import type { Exercise, Workout } from '../model.ts'

function buildSession(index: number, multi: boolean) {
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
      ...sets(
        'Squat',
        70,
        [8, 8, 7],
        multi && index < 246 ? 'Rack · Barbell · Total' : '',
      ),
      ...sets('Leg Press', 100, [10, 10, 9]),
      ...sets('Leg Curl', 30, [12, 11, 10]),
      ...sets('Calf Raise', 45, [12, 12, 12]),
    ]

  return [
    ...sets('Lat Pulldown', 50, [8, 8, 7], getEvidence(week)),
    ...sets(
      'Bench Press',
      85,
      [8, 8, 8, 8],
      multi && week < 52 ? 'Rack · Barbell · Total' : '',
    ),
    ...sets(
      'Cable Row',
      45,
      [10, 10, 10],
      multi && week < 48 ? getEvidence(week) : '',
    ),
    ...sets('Lateral Raise', 10, [12, 12, 12]),
    ...sets('Triceps Pushdown', 20, [12, 12, 12]),
  ]
}

function getEvidence(week: number) {
  if (week < 48) return 'Tower 2 · Close neutral · Parallel handle'
  if (week < 52) return 'Tower 2 · Wide neutral · Multi-grip bar'

  return ''
}

export function buildHistoryFile(multi: boolean) {
  return {
    name: 'synthetic-history.csv',
    text: [
      'Workout #,Date,Workout,Exercise,Set #,Reps,Weight,Unit,Recorded setup',
      ...Array.from({ length: 248 }, (_, index) =>
        buildSession(index, multi),
      ).flat(),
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
const archiveRow = 'flex w-full min-h-12 items-center gap-3 text-left'
const rowStyle =
  'flex w-full min-h-14 items-center justify-between gap-2 border-b border-line py-3 text-left'

function evidence(exercise: Exercise) {
  const sets = exercise.sets
  const label = sets?.[0]?.raw?.['Recorded setup']

  if (
    !label ||
    !sets?.every(
      (set) => set.raw?.['Recorded setup'] === label && set.unit === 'kg',
    )
  )
    return

  return getOptions(exercise.name).find((option) => option.id === label)?.id
}

function buildChange(
  data: ImportsData,
  decisions: Decisions,
  row: Workout,
  exercise: Exercise,
  setup: string,
) {
  const history = decisions.filter((item) => item.workoutId === row.id)
  const previous = history.at(-1)?.mappings ?? {}

  if (!getOptions(exercise.name).some((option) => option.id === setup))
    throw new Error('Unknown exercise setup')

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
  name,
  rows,
  setup,
  uncertain,
  back,
  apply,
  saving,
}: {
  name: string
  rows: Workout[]
  setup: string
  uncertain: number
  back: () => void
  apply: (items: Workout[]) => void
  saving: boolean
}) {
  const [checked, check] = useState(rows)
  const groups = byMonth(rows, true)
  const equipment = getOptions(name).find(
    (option) => option.id === setup,
  )?.equipment
  const grouped = rows.length > 5
  const noun = checked.length === 1 ? 'exercise' : 'exercises'

  if (!equipment) throw new Error('Unknown match setup')

  function option(row: Workout) {
    const date = dateOf(row, { dateStyle: 'medium' })
    const exercise = row.exercises.find((ex) => ex.name === name)
    const description = `${row.title} · ${exercise?.sets.length} sets`

    return (
      <SelectionRow
        key={row.id}
        name={`${date} · ${description}`}
        checked={checked.includes(row)}
        onChange={(selected) =>
          check(
            selected
              ? [...checked, row]
              : checked.filter((item) => item !== row),
          )
        }
      >
        <span
          className={
            grouped ? 'min-w-15 font-semibold' : 'min-w-26 font-semibold'
          }
        >
          {grouped ? dateOf(row, { day: 'numeric', month: 'short' }) : date}
        </span>

        <span className="flex-1 text-sm text-muted">{description}</span>
      </SelectionRow>
    )
  }

  return (
    <>
      <button type="button" disabled={saving} className={action} onClick={back}>
        ‹ {name}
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
              <DisclosureRow
                key={label}
                label={label}
                initiallyOpen={i === 0}
                count={`${items.filter((item) => checked.includes(item)).length} of ${items.length}`}
              >
                {items.map(option)}
              </DisclosureRow>
            ))}
      </fieldset>

      <p className="text-sm text-muted">
        {uncertain} uncertain matches left for review
      </p>

      <PrimaryAction
        disabled={!checked.length || saving}
        onClick={() => apply(checked)}
      >
        {checked.length === 0
          ? 'Apply setup'
          : `Apply to ${checked.length} ${noun}`}
      </PrimaryAction>
    </>
  )
}

export function Archive({
  multi,
  data,
  reviewing,
  navigate,
}: Parameters<typeof Imports>[0] & { multi: boolean }) {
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
  function supported(ex: Exercise) {
    return (
      ex.name === 'Lat Pulldown' || (multi && getOptions(ex.name).length > 0)
    )
  }

  function remaining(row: Workout) {
    return row.exercises.filter(
      (ex) => supported(ex) && !latest.get(row.id)?.mappings[ex.id],
    )
  }

  const pending = rows.filter((row) => remaining(row).length)
  const next = pending[0]
  const position = workout ? pending.indexOf(workout) + 1 : 0
  const active = workout?.exercises.find((ex) => ex.id === expanded)
  const candidates = pending.flatMap((row) =>
    remaining(row)
      .filter((ex) => ex.name === active?.name)
      .map((exercise) => ({ row, exercise, label: evidence(exercise) })),
  )
  const matches = candidates.filter((item) => item.label === proposal)
  const uncertain = candidates.filter((item) => !item.label).length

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
    const batch = matches
      .filter(({ row }) => items.includes(row))
      .map(({ row, exercise }) =>
        buildChange(data, decisions, row, exercise, proposal),
      )

    return commit(
      batch.map((entry) => entry.change),
      batch.map((entry) => entry.restore),
      true,
    )
  }

  function choose(value: string) {
    if (!workout || !active) return

    setUndo([])

    if (
      candidates.some(
        (item) => item.exercise === active && item.label === value,
      ) &&
      candidates.some((item) => item.row !== workout && item.label === value)
    ) {
      propose(value)

      return
    }

    return saveOne(workout, value)
  }

  function saveOne(row: Workout, value: string) {
    if (!active) return

    const { change, restore } = buildChange(data, decisions, row, active, value)

    return commit([change], [restore])
  }

  function show(item: Workout) {
    setUndo([])
    propose('')
    open(item)
    expand(remaining(item)[0]?.id ?? item.exercises[0]?.id)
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
          <SaveConfirmation disabled={saving} onUndo={() => commit(undo, [])}>
            {undo.length} {undo.length === 1 ? 'setup' : 'setups'} saved
          </SaveConfirmation>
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
                  <span className="text-sm text-action">
                    {remaining(item).length} to review
                  </span>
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

  if (preview && active)
    return (
      <>
        {error && <p role="alert">{error}</p>}

        <MatchList
          name={active.name}
          rows={matches.map(({ row }) => row)}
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
            disabled={saving}
            onClick={() => {
              propose('')
              setUndo([])
              expand(expanded === ex.id ? undefined : ex.id)
            }}
          >
            <strong className="text-lg">{ex.name}</strong>

            <span className="text-muted">
              {ex.sets.length} sets {expanded === ex.id ? '⌃' : '›'}
            </span>
          </button>

          {expanded === ex.id && supported(ex) && (
            <SetupPicker
              name={ex.name}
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

          {expanded === ex.id && proposal && (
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

          {expanded === ex.id && undo.length > 0 && (
            <SaveConfirmation
              compact
              disabled={saving}
              onUndo={() => commit(undo, [])}
            >
              Saved
            </SaveConfirmation>
          )}
        </section>
      ))}
    </>
  )
}
