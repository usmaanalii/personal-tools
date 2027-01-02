import { useState } from 'react'
import { equal } from '../sync.ts'
import { focusElement } from './controls.tsx'
import {
  getLabel,
  getDescription,
  getAttachment,
  original,
  profiles,
  setupSchema,
} from './equipment.ts'
import { reconcileSource, reviewImport, receiptSchema } from './migration.ts'
import type { Workout } from '../model.ts'

const header = 'Workout #,Date,Workout,Exercise,Set #,Reps,Weight,Unit'
const pull = ',2025-01-01,Pull,Lat Pulldown,1,8,50,kg'
const seed = { name: 'original.csv', text: [header, '01' + pull].join('\r\n') }
const pair = {
  name: 'replacement.csv',
  text: [header, '12' + pull, '13,2025-01-02,Pull,Lat Pulldown,1,7,50,kg'].join(
    '\r\n',
  ),
}

export async function buildImports(csv = pair) {
  const first = await reconcileSource({}, seed)
  const result = await reconcileSource({ csv }, seed, first.sources)

  if (!first.active || !result.active)
    throw new Error('Missing synthetic imports')

  return {
    originals: first.active.workouts,
    current: result.active,
    sources: result.sources,
    key: 'workset-rehearsal:imports:' + result.active.digest,
  }
}

function getEntry(workout: Workout) {
  const exercise = workout.exercises[0]
  const set = exercise?.sets[0]

  if (!exercise || !set) throw new Error('Missing sample set')

  const date = new Date(workout.date).toLocaleDateString('en-GB', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })

  return { exercise, date, load: `${set.weight} ${set.unit} × ${set.reps}` }
}

const line =
  'flex min-h-14 items-center justify-between gap-2 border-b border-line'
const link = 'min-h-11 text-action'
const setups = profiles.map(({ equipment }) => ({
  equipment,
  id: getDescription(equipment),
  label: profiles.some(
    (other) =>
      other.equipment !== equipment &&
      getLabel(other.equipment) === getLabel(equipment),
  )
    ? getDescription(equipment)
    : getLabel(equipment),
}))

const rack = setupSchema.parse({ station: 'rack', basis: 'total' })
const barbell = [
  { equipment: rack, id: getDescription(rack), label: getDescription(rack) },
]
const rows = setups.filter(
  ({ equipment }) => equipment.attachment === 'parallel',
)

export function getOptions(name: string) {
  switch (name) {
    case 'Bench Press':
    case 'Squat':
      return barbell
    case 'Cable Row':
      return rows
    case 'Lat Pulldown':
      return setups
    default:
      return []
  }
}

export function SetupPicker({
  name = 'Lat Pulldown',
  value,
  disabled,
  restore,
  change,
}: {
  name?: string
  value: string
  disabled: boolean
  restore?: boolean
  change: (value: string) => void
}) {
  const options = getOptions(name)
  const selected = options.find((option) => option.id === value)?.equipment

  return (
    <label
      className={
        line +
        ' relative py-2 has-focus-visible:outline-2 has-focus-visible:outline-action'
      }
    >
      {selected ? (
        <span>
          <strong className="block">{getLabel(selected)}</strong>

          <span className="block text-sm text-muted">
            {getAttachment(selected)}
          </span>
        </span>
      ) : (
        <span>Setup</span>
      )}

      <span className="text-action">{selected ? 'Change' : 'Select'}</span>

      <select
        aria-label="Setup"
        ref={restore ? focusElement : undefined}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        value={value}
        onChange={(event) => change(event.currentTarget.value)}
      >
        <option value="" disabled>
          Select
        </option>

        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export type ImportsData = Awaited<ReturnType<typeof buildImports>>
type Decision = Parameters<typeof reviewImport>[1]

function readDecisions(data: ImportsData) {
  const stored = localStorage.getItem(data.key)
  const items = receiptSchema.shape.decisions.parse(JSON.parse(stored ?? '[]'))

  items.reduce(reviewImport, data.sources)

  return items
}

export type Decisions = ReturnType<typeof readDecisions>

export function useDecisions(data: ImportsData) {
  return useState(() => {
    try {
      return readDecisions(data)
    } catch {
      return null
    }
  })
}

export function writeDecisions(
  data: ImportsData,
  expected: Decisions,
  changes: Decisions,
) {
  return navigator.locks.request(data.key, () => {
    const current = readDecisions(data)

    if (!equal(current, expected)) throw new Error('Stale import review')

    const items = [...current, ...changes]
    items.reduce(reviewImport, data.sources)
    localStorage.setItem(data.key, JSON.stringify(items))

    return items
  })
}

export function ImportError() {
  return (
    <p role="alert">Couldn’t open imports. Allow device storage and reload.</p>
  )
}

export function Imports({
  data,
  reviewing,
  navigate,
}: {
  data: ImportsData
  reviewing: boolean
  navigate: (page: 'Imports' | 'History') => void
}) {
  const [compare, setCompare] = useState(false)
  const [decisions, setDecisions] = useDecisions(data)
  const [error, setError] = useState('')
  const rows = [...data.current.review, ...data.current.workouts]
  const [selected, select] = useState<string>()
  const [undo, setUndo] = useState<Decision['mappings']>()
  const [saving, setSaving] = useState(false)
  const [returnToSetup, setReturnToSetup] = useState(false)

  if (!decisions) return <ImportError />

  const pending = rows.filter((row) => {
    const last = decisions.findLast((item) => item.workoutId === row.id)

    return (
      !last ||
      last.pendingDuplicate ||
      (last.include && !last.mappings[getEntry(row).exercise.id])
    )
  })
  const workout =
    rows.find((row) => row.id === selected) ?? pending[0] ?? rows[0]

  if (!workout) return null

  if (!reviewing)
    return (
      <button
        type="button"
        className="flex w-full min-h-14 items-center justify-between gap-2 text-left text-action"
        onClick={() => navigate('Imports')}
      >
        {pending.length ? 'Review imported workouts' : 'Imported workouts'}{' '}
        <span className="text-muted">
          {pending.length || 'All reviewed'} <span aria-hidden="true">›</span>
        </span>
      </button>
    )

  const { exercise, date, load } = getEntry(workout)
  const number = data.current.possibleDuplicates.get(workout.gymHeroId ?? '')
  const match = data.originals.find((item) => item.gymHeroId === number)
  const prior = match && getEntry(match)
  const index = rows.indexOf(workout)
  const workoutId = workout.id
  const revisions = decisions.filter((item) => item.workoutId === workoutId)
  const last = revisions.at(-1)
  const mappings = last?.mappings ?? {}
  const setup = mappings[exercise.id] ?? ''
  const unresolved = prior && (!last || last.pendingDuplicate)
  const outcome = last?.include ? 'Both kept' : 'Excluded duplicate'

  function mapSetup(
    next: Decision['mappings'],
    previous?: Decision['mappings'],
  ) {
    return save(
      {
        include: true,
        mappings: next,
        ...(unresolved && { pendingDuplicate: true }),
      },
      previous,
    )
  }

  function move(id: string) {
    setReturnToSetup(false)
    select(id)
    setCompare(false)
    setUndo(undefined)
  }

  async function save(
    choice: Pick<Decision, 'include' | 'mappings' | 'pendingDuplicate'>,
    previous?: Decision['mappings'],
  ) {
    if (saving || !decisions) return
    setSaving(true)

    try {
      const next = await writeDecisions(data, decisions, [
        {
          digest: data.current.digest,
          workoutId,
          base: revisions.length,
          ...choice,
        },
      ])

      setDecisions(next)
      setReturnToSetup(choice.include && !previous)
      select(choice.include ? workoutId : undefined)
      setUndo(previous)
      setCompare(false)
      setError('')
    } catch {
      setError('Couldn’t save. Reload and check History.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <button
          type="button"
          className={link}
          onClick={() => navigate('History')}
        >
          ‹ History
        </button>

        <fieldset
          className="flex"
          aria-label={`Workout ${index + 1} of ${rows.length}`}
        >
          {rows.map((item, i) => (
            <button
              type="button"
              key={item.id}
              disabled={saving || i === index}
              aria-label={
                i === index ? 'Current workout' : getDirection(i, index)
              }
              onClick={() => move(item.id)}
              className="grid size-11 place-items-center"
            >
              <span
                className={
                  i <= index ? 'h-0.5 w-9 bg-action' : 'h-0.5 w-9 bg-line'
                }
              />
            </button>
          ))}
        </fieldset>
      </div>

      <h1
        key={workout.id}
        tabIndex={-1}
        ref={focusElement}
        className="text-4xl font-bold tracking-tight outline-none"
      >
        {exercise.name}
      </h1>

      {error && <p role="alert">{error}</p>}

      <p className="text-muted">
        {date} · Workout #{workout.gymHeroId}
      </p>

      {last?.include !== false && (
        <SetupPicker
          value={setup}
          disabled={saving}
          restore={returnToSetup}
          change={(value) => mapSetup({ [exercise.id]: value }, mappings)}
        />
      )}

      <div className={line}>
        Set 1 <strong>{load}</strong>
      </div>

      {undo && (
        <div className="flex items-center justify-between text-muted">
          <span role="status">Setup saved</span>

          <button
            type="button"
            className={link}
            disabled={saving}
            onClick={() => mapSetup(undo)}
          >
            Undo
          </button>
        </div>
      )}

      {prior && !compare && (
        <div className="flex items-center justify-between gap-2 text-muted">
          <span role="status">
            {unresolved ? 'Possible duplicate' : outcome}
          </span>

          <button
            className={link}
            type="button"
            onClick={() => setCompare(true)}
          >
            View original
          </button>
        </div>
      )}

      {prior && compare && (
        <section>
          <h2
            ref={focusElement}
            tabIndex={-1}
            className="mt-3 text-sm text-muted"
          >
            Original · Workout #{number}
          </h2>

          <div className="flex justify-between py-2">
            {prior.exercise.name} <strong>{prior.load}</strong>
          </div>

          <p className="text-sm text-muted">
            {prior.date} · {getLabel(original)}
          </p>

          <div className="flex justify-between gap-2">
            <button
              type="button"
              disabled={saving}
              className={link}
              onClick={() => save({ include: true, mappings })}
            >
              Keep both
            </button>

            <button
              type="button"
              disabled={saving}
              className={link}
              onClick={() => save({ include: false, mappings })}
            >
              Exclude duplicate
            </button>
          </div>
        </section>
      )}
    </>
  )
}

function getDirection(position: number, current: number) {
  return position < current ? 'Previous workout' : 'Next workout'
}
