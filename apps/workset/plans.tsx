import './plans.css'
import { maxRest } from './rest.ts'
import { useState, type ReactNode } from 'react'
import type { TrainingModel } from './data.ts'
import { isWorkoutPurpose } from './data.ts'
import { purposes, today } from './draft.ts'
import { RepRange } from './movement-picker.tsx'
import { resolveRange } from './ranges.ts'
import {
  workoutPurposes,
  type Exercise,
  type Gym,
  type Load,
  type Machine,
  type PlanState,
  type PlannedSession,
  type Template,
  type TrainingBlock,
  type TrainingSet,
  type Variant,
  type Workout,
  type WorkoutPurpose,
} from './model.ts'

type Scheduled = Pick<PlannedSession, 'id' | 'title' | 'purpose' | 'date'>
export type PlansProps = {
  model: TrainingModel
  planState: PlanState
  savePlans: (next: PlanState) => Promise<void>
  launchPlannedSession: (
    session: Scheduled,
    template: Template | undefined,
  ) => void
  openWorkout: (id: string) => void
  gyms: Gym[]
  machines: Machine[]
  notify: (message: string) => void
}

const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]
const formatDate = new Intl.DateTimeFormat('en', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const maxWeeks = 52
const schedulePreviewSize = 8
const newId = () => crypto.randomUUID()

function dateObject(date: string) {
  return new Date(`${date}T00:00:00Z`)
}

function isDate(value: string) {
  const date = dateObject(value)
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  )
}

function moveDate(date: string, days: number) {
  const result = dateObject(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

function DateLabel({ date }: { date: string }) {
  return isDate(date) ? (
    <time dateTime={date}>{formatDate.format(dateObject(date))}</time>
  ) : null
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Field wraps exactly one native form control supplied as its child.
    <label className="archive-control">
      <span>{label}</span>

      {children}
    </label>
  )
}

function PurposeField({
  label,
  purpose,
  choose,
}: {
  label: string
  purpose: WorkoutPurpose
  choose: (p: WorkoutPurpose) => void
}) {
  return (
    <Field label={label}>
      <select
        name="purpose"
        value={purpose}
        onChange={({ currentTarget }) => {
          if (isWorkoutPurpose(currentTarget.value)) choose(currentTarget.value)
        }}
      >
        {workoutPurposes.map((p) => (
          <option key={p} value={p}>
            {purposes[p]}
          </option>
        ))}
      </select>
    </Field>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="archive-card plan-panel">
      <header>
        <h2>{title}</h2>
      </header>

      {children}
    </section>
  )
}

function Action({
  children,
  onClick,
}: {
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button type="button" className="archive-button" onClick={onClick}>
      {children}
    </button>
  )
}

function SaveActions({ label, cancel }: { label: string; cancel: () => void }) {
  return (
    <div className="plan-actions">
      <button className="archive-button archive-primary" type="submit">
        {label}
      </button>

      <Action onClick={cancel}>Cancel</Action>
    </div>
  )
}

function blankSet(unit = 'kg'): TrainingSet {
  return { reps: null, weight: null, unit, drops: [] }
}

function blankExercise(): Exercise {
  return {
    id: newId(),
    variantId: '',
    name: '',
    machineId: '',
    note: '',
    sets: [blankSet()],
  }
}

function restTarget(
  seconds: number | undefined,
): Pick<TrainingSet, 'restTargetSeconds'> {
  return seconds === undefined ? {} : { restTargetSeconds: seconds }
}

// Templates describe the next workout. Observed rest and fatigue belong to the source.
function copySet({
  reps,
  weight,
  unit,
  drops,
  restTargetSeconds,
}: TrainingSet): TrainingSet {
  return {
    reps,
    weight,
    unit,
    ...restTarget(restTargetSeconds),
    drops:
      drops?.map(({ reps, weight, unit }) => ({ reps, weight, unit })) ?? [],
  }
}

function workoutTemplate(
  workout: Workout | undefined,
  defaultGymId: string,
): Template {
  return {
    id: newId(),
    title: workout?.title ?? '',
    gymId: workout?.gymId || defaultGymId,
    purpose: workout?.purpose || 'normal',
    note: workout?.note ?? '',
    exercises: workout?.exercises.map((exercise) => ({
      id: newId(),
      name: exercise.name,
      variantId: exercise.variantId,
      movement: exercise.movement ?? '',
      repTarget: exercise.repTarget ?? '',
      familyName: exercise.familyName ?? '',
      machineId: exercise.machineId ?? '',
      note: exercise.note ?? '',
      ...restTarget(exercise.restTargetSeconds),
      sets: exercise.sets.map(copySet),
    })) ?? [blankExercise()],
  }
}

function withEquipment(
  template: Template,
  gyms: Gym[],
  machines: Machine[],
): Template {
  const gymIds = new Set(gyms.map((g) => g.id))
  const machineGyms = new Map(machines.map((m) => [m.id, m.gymId]))
  const assigned = new Set(
    template.exercises
      .map((e) => machineGyms.get(e.machineId ?? ''))
      .filter((id) => id && gymIds.has(id)),
  )
  const gymId = gymIds.has(template.gymId)
    ? template.gymId
    : assigned.size === 1
      ? ([...assigned][0] ?? '')
      : ''
  return {
    ...template,
    gymId,
    exercises: template.exercises.map((exercise) =>
      gymId && machineGyms.get(exercise.machineId ?? '') === gymId
        ? exercise
        : { ...exercise, machineId: '' },
    ),
  }
}

type EditableLoad = { key: string; reps: string; weight: string; unit: string }
type EditableSet = EditableLoad & { rest: string; drops: EditableLoad[] }
type EditableExercise = {
  id: string
  originalId: string
  movement: string
  range: string
  custom: string | undefined
  machineId: string
  note: string
  rest: string
  sets: EditableSet[]
}

function editableLoad(load: Load): EditableLoad {
  return {
    key: newId(),
    reps: String(load.reps ?? ''),
    weight: String(load.weight ?? ''),
    unit: load.unit || 'kg',
  }
}
function editableSet(set: TrainingSet): EditableSet {
  return {
    ...editableLoad(set),
    rest: String(set.restTargetSeconds ?? ''),
    drops: (set.drops ?? []).map(editableLoad),
  }
}

function editableExercise(
  exercise: Exercise,
  variants: Variant[],
): EditableExercise {
  const target = resolveRange(
    variants,
    exercise.name,
    undefined,
    exercise.variantId,
  )
  const known = variants.find((v) => v.id === exercise.variantId)
  return {
    id: exercise.id,
    originalId: exercise.variantId,
    movement:
      known?.familyName ||
      exercise.movement ||
      exercise.familyName ||
      target.movement,
    range: known?.repTarget || exercise.repTarget || target.repTarget,
    custom: undefined,
    machineId: exercise.machineId ?? '',
    note: exercise.note ?? '',
    rest: String(exercise.restTargetSeconds ?? ''),
    sets: exercise.sets.map(editableSet),
  }
}

function recordLoad({ reps, weight, unit }: EditableLoad): Load {
  return {
    reps: reps === '' ? null : Number(reps),
    weight: weight === '' ? null : Number(weight),
    unit,
  }
}

function recordExercise(e: EditableExercise, variants: Variant[]): Exercise {
  return {
    id: e.id,
    ...resolveRange(variants, e.movement, e.custom ?? e.range, e.originalId),
    machineId: e.machineId,
    note: e.note,
    ...restTarget(e.rest === '' ? undefined : Number(e.rest)),
    sets: e.sets.map((s, index) => ({
      number: index + 1,
      ...recordLoad(s),
      ...restTarget(s.rest === '' ? undefined : Number(s.rest)),
      drops: s.drops.map(recordLoad),
    })),
  }
}

function RestField({
  label,
  value,
  placeholder,
  edit,
}: {
  label: string
  value: string
  placeholder: string
  edit: (value: string) => void
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={maxRest}
        step={1}
        placeholder={placeholder}
        value={value}
        onChange={(e) => edit(e.currentTarget.value)}
      />
    </Field>
  )
}

function LoadFields({
  label,
  load,
  edit,
}: {
  label: string
  load: EditableLoad
  edit: (load: EditableLoad) => void
}) {
  return (
    <>
      <Field label="Reps">
        <input
          aria-label={`Reps for ${label}`}
          data-set-reps
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={load.reps}
          onChange={(e) => edit({ ...load, reps: e.currentTarget.value })}
        />
      </Field>

      <Field label="Load">
        <input
          aria-label={`Load for ${label}`}
          data-set-weight
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          value={load.weight}
          onChange={(e) => edit({ ...load, weight: e.currentTarget.value })}
        />
      </Field>

      <Field label="Unit">
        <select
          aria-label={`Unit for ${label}`}
          data-set-unit
          value={load.unit}
          onChange={(e) => edit({ ...load, unit: e.currentTarget.value })}
        >
          <option>kg</option>

          <option>lb</option>

          {load.unit !== 'kg' && load.unit !== 'lb' && (
            <option>{load.unit}</option>
          )}
        </select>
      </Field>
    </>
  )
}

function TemplateSet({
  set,
  index,
  rest,
  edit,
  remove,
}: {
  set: EditableSet
  index: number
  rest: string
  edit: (next: EditableSet) => void
  remove: () => void
}) {
  const label = `set ${index + 1}`
  function addDrop() {
    const unit = set.drops.at(-1)?.unit || set.unit
    edit({ ...set, drops: [...set.drops, editableLoad(blankSet(unit))] })
  }
  return (
    <div className="plan-set" data-template-set>
      <strong>Set {index + 1}</strong>

      <LoadFields
        label={label}
        load={set}
        edit={(load) => edit({ ...set, ...load })}
      />

      <Action onClick={remove}>
        Remove <span className="sr-only">{label}</span>
      </Action>

      {set.drops.map((drop, i) => (
        <div key={drop.key} className="plan-set plan-drop" data-template-drop>
          <strong>Drop {i + 1}</strong>

          <LoadFields
            label={`drop ${i + 1} of ${label}`}
            load={drop}
            edit={(load) => edit({ ...set, drops: set.drops.with(i, load) })}
          />

          <Action
            onClick={() => edit({ ...set, drops: set.drops.toSpliced(i, 1) })}
          >
            Remove drop{' '}
            <span className="sr-only">
              {i + 1} of {label}
            </span>
          </Action>
        </div>
      ))}

      <div className="plan-set-action">
        <Action onClick={addDrop}>
          Add drop <span className="sr-only">to {label}</span>
        </Action>

        <RestField
          label={`Rest before ${label} (s)`}
          value={set.rest}
          placeholder={rest || 'Default'}
          edit={(value) => edit({ ...set, rest: value })}
        />
      </div>
    </div>
  )
}

function TemplateExercise({
  exercise,
  index,
  variants,
  machines,
  edit,
  remove,
}: {
  exercise: EditableExercise
  index: number
  variants: Variant[]
  machines: Machine[]
  edit: (next: EditableExercise) => void
  remove: () => void
}) {
  const [open, setOpen] = useState(index === 0 || !exercise.movement)
  const target = exercise.custom ?? exercise.range
  function rename(value: string) {
    const { repTarget } = resolveRange(variants, value)
    edit({ ...exercise, movement: value, range: repTarget, custom: undefined })
  }
  function addSet() {
    const unit = exercise.sets.at(-1)?.unit
    edit({ ...exercise, sets: [...exercise.sets, editableSet(blankSet(unit))] })
  }
  return (
    <details
      className="plan-exercise"
      data-template-exercise
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      onInvalidCapture={(event) => {
        if (event.target instanceof HTMLElement)
          event.target.closest('details')?.setAttribute('open', '')
        setOpen(true)
      }}
    >
      <summary>
        <span data-exercise-summary>
          {exercise.movement || `Exercise ${index + 1}`}

          {target && ` · ${target}${target === '1' ? ' rep' : ' reps'}`}
        </span>

        <span className="plan-meta">
          {exercise.sets.length} {exercise.sets.length === 1 ? 'set' : 'sets'}
        </span>
      </summary>

      <div className="plan-exercise-body">
        <div className="plan-form-row">
          <Field label="Movement">
            <input
              data-exercise-name
              list="plan-movements"
              value={exercise.movement}
              placeholder="Choose or add a movement"
              required
              maxLength={180}
              autoComplete="off"
              onChange={(e) => rename(e.currentTarget.value)}
              onBlur={(e) =>
                edit({
                  ...exercise,
                  movement: resolveRange(variants, e.currentTarget.value)
                    .movement,
                })
              }
            />
          </Field>

          <RepRange
            variants={variants}
            movement={exercise.movement}
            repTarget={exercise.range}
            custom={exercise.custom}
            choose={(range, custom) => edit({ ...exercise, range, custom })}
          />
        </div>

        <div className="plan-form-row">
          <RestField
            label="Default rest (seconds)"
            value={exercise.rest}
            placeholder="Optional"
            edit={(rest) => edit({ ...exercise, rest })}
          />

          {machines.length > 0 && (
            <Field label="Machine">
              <select
                data-exercise-machine
                value={exercise.machineId}
                onChange={(e) =>
                  edit({ ...exercise, machineId: e.currentTarget.value })
                }
              >
                <option value="">Any equipment</option>

                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <Field label="Exercise note">
          <textarea
            data-exercise-note
            rows={2}
            value={exercise.note}
            onChange={(e) => edit({ ...exercise, note: e.currentTarget.value })}
          />
        </Field>

        <div className="plan-template-sets">
          {exercise.sets.map((set, i) => (
            <TemplateSet
              key={set.key}
              set={set}
              index={i}
              rest={exercise.rest}
              edit={(next) =>
                edit({ ...exercise, sets: exercise.sets.with(i, next) })
              }
              remove={() =>
                edit({ ...exercise, sets: exercise.sets.toSpliced(i, 1) })
              }
            />
          ))}
        </div>

        <div className="plan-actions">
          <Action onClick={addSet}>Add set</Action>

          <Action onClick={remove}>Remove exercise</Action>
        </div>
      </div>
    </details>
  )
}

type EditorActions = { cancel: () => void; fail: (message: string) => void }

function TemplateEditor({
  initial,
  model,
  gyms,
  machines,
  save,
  cancel,
  fail,
}: Pick<PlansProps, 'model' | 'gyms' | 'machines'> &
  EditorActions & { initial: Template; save: (next: Template) => void }) {
  const [gymId, selectGym] = useState(initial.gymId)
  const [purpose, choose] = useState(initial.purpose)
  const [exercises, setExercises] = useState(() =>
    initial.exercises.map((e) => editableExercise(e, model.variants)),
  )
  const equipment = machines.filter((m) => m.gymId === gymId)
  function changeGym(id: string) {
    selectGym(id)
    setExercises(exercises.map((e) => ({ ...e, machineId: '' })))
  }
  function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const title = String(data.get('title') ?? '').trim()
    const records = exercises.map((e) => recordExercise(e, model.variants))
    if (!title || !records.length || records.some((e) => !e.name)) {
      fail('Enter a template name and name each exercise.')
      return
    }
    save({
      id: initial.id,
      title,
      purpose,
      gymId,
      note: String(data.get('note') ?? ''),
      exercises: records,
    })
  }
  return (
    <Panel title="Workout template">
      <form
        className="plan-form"
        data-plan-form="template"
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
        }}
      >
        <Field label="Template name">
          <input
            id="plan-editor-title"
            required
            name="title"
            defaultValue={initial.title}
            maxLength={120}
          />
        </Field>

        <div className="plan-form-row">
          <Field label="Gym">
            <select
              name="gymId"
              value={gymId}
              onChange={(e) => changeGym(e.currentTarget.value)}
            >
              <option value="">Any gym</option>

              {gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>

          <PurposeField
            label="Default purpose"
            purpose={purpose}
            choose={choose}
          />
        </div>

        <Field label="Workout note">
          <textarea name="note" rows={2} defaultValue={initial.note} />
        </Field>

        <datalist id="plan-movements">
          {model.families.map((f) => (
            <option key={f.id} value={f.name} />
          ))}
        </datalist>

        <div className="plan-stack">
          {exercises.map((exercise, index) => (
            <TemplateExercise
              key={exercise.id}
              exercise={exercise}
              index={index}
              variants={model.variants}
              machines={equipment}
              edit={(next) => setExercises(exercises.with(index, next))}
              remove={() => setExercises(exercises.toSpliced(index, 1))}
            />
          ))}
        </div>

        <div className="plan-actions">
          <Action
            onClick={() =>
              setExercises([
                ...exercises,
                editableExercise(blankExercise(), model.variants),
              ])
            }
          >
            Add exercise
          </Action>
        </div>

        <SaveActions label="Save template" cancel={cancel} />
      </form>
    </Panel>
  )
}

function HistoryPicker({
  workouts,
  copy,
  cancel,
}: {
  workouts: Workout[]
  copy: (source: Workout) => void
  cancel: () => void
}) {
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase().split(/\s+/)
  const records = workouts
    .filter(
      (w) =>
        w.exercises.length &&
        words.every((word) =>
          `${w.title} ${w.date}`.toLowerCase().includes(word),
        ),
    )
    .slice(0, 24)
  const [id, select] = useState('')
  const choice = records.find((w) => w.id === id) ?? records[0]
  return (
    <Panel title="Copy from history">
      <div className="plan-form">
        <Field label="Search workout history">
          <input
            type="search"
            id="plan-history-query"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            placeholder="Workout name or YYYY-MM-DD"
            autoComplete="off"
          />
        </Field>

        <Field label="Workout">
          <select
            id="plan-history-workout"
            value={choice?.id ?? ''}
            onChange={(e) => select(e.currentTarget.value)}
          >
            {records.length ? (
              records.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title} · {w.date}
                </option>
              ))
            ) : (
              <option value="">No matching workouts</option>
            )}
          </select>
        </Field>

        <div className="plan-actions">
          <button
            type="button"
            className="archive-button archive-primary"
            disabled={!choice}
            onClick={() => {
              if (choice) copy(choice)
            }}
          >
            Copy workout
          </button>

          <Action onClick={cancel}>Cancel</Action>
        </div>
      </div>
    </Panel>
  )
}

type Slot = { key: string; day: number; templateId: string }
type SessionDraft = Omit<PlannedSession, 'workoutId' | 'id' | 'status'>
type BlockDraft = {
  startDate: string
  weeks: number
  deloadWeeks: number[]
  slots: Slot[]
}

function scheduleSessions(
  draft: BlockDraft,
  templates: Template[],
): SessionDraft[] {
  if (
    !isDate(draft.startDate) ||
    !Number.isInteger(draft.weeks) ||
    draft.weeks < 1 ||
    draft.weeks > maxWeeks ||
    !isDate(moveDate(draft.startDate, draft.weeks * 7 - 1))
  )
    return []
  const firstDay = dateObject(draft.startDate).getUTCDay()
  const templateIndex = new Map(templates.map((t) => [t.id, t]))
  const slots = draft.slots
    .flatMap((slot) => {
      const template = templateIndex.get(slot.templateId)
      return template
        ? [{ template, offset: (slot.day - firstDay + 7) % 7 }]
        : []
    })
    .sort((a, b) => a.offset - b.offset)
  return Array.from({ length: draft.weeks }, (_, weekIndex) =>
    slots.map(
      ({ template, offset }): SessionDraft => ({
        date: moveDate(draft.startDate, weekIndex * 7 + offset),
        templateId: template.id,
        title: template.title,
        purpose: draft.deloadWeeks.includes(weekIndex + 1)
          ? 'deload'
          : template.purpose,
      }),
    ),
  ).flat()
}

function planned(draft: SessionDraft): PlannedSession {
  return { ...draft, id: newId(), workoutId: '', status: 'planned' }
}

function SchedulePreview({ sessions }: { sessions: SessionDraft[] }) {
  return (
    <div className="plan-preview" data-plan-preview>
      <h3>Schedule preview</h3>

      <p className="plan-meta">
        {sessions.length} planned{' '}
        {sessions.length === 1 ? 'session' : 'sessions'}
        {sessions.length > schedulePreviewSize
          ? ` · first ${schedulePreviewSize} shown`
          : ''}
      </p>

      <ul>
        {sessions.slice(0, schedulePreviewSize).map((s) => (
          <li key={`${s.date}:${s.templateId}`}>
            <DateLabel date={s.date} />

            <span>{s.title}</span>

            <span className="plan-purpose">{purposes[s.purpose]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type CalendarEditorProps = EditorActions & {
  templates: Template[]
  save: (block: TrainingBlock) => void
}

function BlockEditor({
  templates,
  save,
  cancel,
  fail,
  initial,
}: { initial: BlockDraft } & CalendarEditorProps) {
  const [date, setDate] = useState(initial.startDate)
  const [length, setLength] = useState(String(initial.weeks))
  const [slots, setSlots] = useState(initial.slots)
  const [selected, select] = useState(initial.deloadWeeks)
  const weeks = Number(length)
  const valid = Number.isInteger(weeks) && weeks > 0 && weeks <= maxWeeks
  const deloadWeeks = selected
    .filter((week) => week <= weeks)
    .sort((a, b) => a - b)
  const unique = new Map(
    slots.map((slot) => [`${slot.day}:${slot.templateId}`, slot]),
  )
  const duplicate = unique.size !== slots.length
  const sessions = scheduleSessions(
    { startDate: date, weeks, slots: [...unique.values()], deloadWeeks },
    templates,
  )

  function addSlot() {
    const first = templates[0]
    if (!first) return
    const next = slots.at(-1)
    const day = next
      ? (next.day + 1) % 7
      : isDate(date)
        ? dateObject(date).getUTCDay()
        : 0
    setSlots([...slots, { key: newId(), day, templateId: first.id }])
  }
  function submit(form: HTMLFormElement) {
    const title = String(new FormData(form).get('title') ?? '').trim()
    if (!title || !sessions.length || duplicate) {
      fail(
        'Enter a block name and add a valid schedule. Each template can appear once per day.',
      )
      return
    }
    save({
      id: newId(),
      kind: 'block',
      title,
      startDate: date,
      weeks,
      deloadWeeks,
      sessions: sessions.map(planned),
    })
  }

  return (
    <Panel title="Schedule a block">
      <form
        className="plan-form"
        data-plan-form="block"
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
        }}
      >
        <Field label="Block name">
          <input
            id="plan-editor-title"
            name="title"
            placeholder="e.g. 5-week strength block"
            maxLength={120}
            required
          />
        </Field>

        <div className="plan-form-row">
          <Field label="Start date">
            <input
              name="startDate"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.currentTarget.value)}
            />
          </Field>

          <Field label="Weeks">
            <input
              name="weeks"
              type="number"
              min={1}
              max={maxWeeks}
              step={1}
              required
              value={length}
              inputMode="numeric"
              onChange={(e) => setLength(e.currentTarget.value)}
            />
          </Field>
        </div>

        <fieldset className="plan-fieldset">
          <legend>Weekly workouts</legend>

          <p className="plan-meta">
            The first week starts on your chosen date. Add a template for each
            training day.
          </p>

          <div className="plan-stack">
            {slots.map((slot, index) => (
              <div className="plan-slot" key={slot.key} data-plan-slot>
                <Field label="Day">
                  <select
                    data-slot-day
                    value={slot.day}
                    onChange={(e) =>
                      setSlots(
                        slots.with(index, {
                          ...slot,
                          day: Number(e.currentTarget.value),
                        }),
                      )
                    }
                  >
                    {weekdays.map((day, i) => (
                      <option key={day} value={i}>
                        {day}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Template">
                  <select
                    data-slot-template
                    required
                    value={slot.templateId}
                    onChange={(e) =>
                      setSlots(
                        slots.with(index, {
                          ...slot,
                          templateId: e.currentTarget.value,
                        }),
                      )
                    }
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </Field>

                <Action onClick={() => setSlots(slots.toSpliced(index, 1))}>
                  Remove <span className="sr-only">session {index + 1}</span>
                </Action>
              </div>
            ))}
          </div>

          <div className="plan-actions">
            <Action onClick={addSlot}>Add training day</Action>
          </div>
        </fieldset>

        <fieldset className="plan-fieldset">
          <legend>Deload weeks</legend>

          <div className="plan-chips">
            {valid &&
              Array.from({ length: weeks }, (_, i) => i + 1).map((week) => (
                <label className="plan-chip" key={week}>
                  <input
                    data-deload-week
                    type="checkbox"
                    checked={selected.includes(week)}
                    value={week}
                    onChange={(e) =>
                      select(
                        e.currentTarget.checked
                          ? [...selected, week]
                          : selected.filter((w) => w !== week),
                      )
                    }
                  />{' '}
                  Week {week}
                </label>
              ))}
          </div>
        </fieldset>

        <SchedulePreview sessions={sessions} />

        <SaveActions label="Schedule block" cancel={cancel} />
      </form>
    </Panel>
  )
}

type EditingSession = { block: TrainingBlock; session: PlannedSession }

function SessionEditor({
  templates,
  save,
  cancel,
  fail,
  editing,
  date,
}: CalendarEditorProps & {
  editing: EditingSession | undefined
  date: string
}) {
  const [title, setTitle] = useState(editing?.session.title ?? '')
  const [purpose, choose] = useState<WorkoutPurpose>(
    editing?.session.purpose ?? 'one-off',
  )
  const [templateId, select] = useState(editing?.session.templateId ?? '')
  function submit(form: HTMLFormElement) {
    const startDate = String(new FormData(form).get('date') ?? '')
    if (!title.trim() || !isDate(startDate)) {
      fail('Enter a session name and date.')
      return
    }
    const fields = { title: title.trim(), purpose, templateId, date: startDate }
    if (!editing) {
      save({
        id: newId(),
        kind: 'single',
        title: fields.title,
        startDate,
        weeks: 1,
        deloadWeeks: [],
        sessions: [planned(fields)],
      })
      return
    }
    const { block, session } = editing
    save({
      ...block,
      ...(block.kind === 'single' ? { title: fields.title, startDate } : {}),
      sessions: block.sessions.map((s) =>
        s.id === session.id ? { ...s, ...fields } : s,
      ),
    })
  }
  function selectTemplate(id: string) {
    select(id)
    const source = templates.find((t) => t.id === id)
    if (source && !title.trim()) setTitle(source.title)
  }
  return (
    <Panel title={editing ? 'Edit planned session' : 'Schedule a session'}>
      <form
        className="plan-form"
        data-plan-form="session"
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
        }}
      >
        <Field label="Session name">
          <input
            required
            maxLength={120}
            id="plan-editor-title"
            name="title"
            value={title}
            placeholder="e.g. New cable setup"
            onChange={(e) => setTitle(e.currentTarget.value)}
          />
        </Field>

        <Field label="Template">
          <select
            name="templateId"
            value={templateId}
            onChange={(e) => selectTemplate(e.currentTarget.value)}
          >
            <option value="">Start with a blank workout</option>

            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </Field>

        <div className="plan-form-row">
          <Field label="Date">
            <input
              type="date"
              required
              name="date"
              defaultValue={editing?.session.date ?? date}
            />
          </Field>

          <PurposeField label="Purpose" purpose={purpose} choose={choose} />
        </div>

        <SaveActions
          label={editing ? 'Save changes' : 'Schedule session'}
          cancel={cancel}
        />
      </form>
    </Panel>
  )
}

type SessionActions = {
  openWorkout: PlansProps['openWorkout']
  launch: (session: PlannedSession) => void
  edit: (session: PlannedSession) => void
}

function Sessions({
  sessions,
  now,
  actions,
}: {
  sessions: PlannedSession[]
  now: string
  actions: SessionActions
}) {
  return (
    <ul>
      {sessions.map((s) => {
        const complete = s.status === 'completed'
        return (
          <li key={s.id} className="plan-session">
            <div className="plan-session-info">
              <DateLabel date={s.date} />

              <h3>{s.title}</h3>

              <div className="plan-tags">
                <span className="plan-purpose" data-purpose={s.purpose}>
                  {purposes[s.purpose]}
                </span>

                <span
                  className={`plan-status${complete ? ' plan-status-complete' : ''}`}
                >
                  {complete
                    ? 'Completed'
                    : s.date < now
                      ? 'Overdue'
                      : 'Planned'}
                </span>
              </div>
            </div>

            <div className="plan-actions">
              {complete ? (
                s.workoutId && (
                  <Action onClick={() => actions.openWorkout(s.workoutId)}>
                    View workout
                  </Action>
                )
              ) : (
                <>
                  <button
                    type="button"
                    className="archive-button archive-primary"
                    onClick={() => actions.launch(s)}
                  >
                    Log session
                  </button>

                  <Action onClick={() => actions.edit(s)}>Edit</Action>
                </>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

type Editor =
  | { kind: 'history' }
  | { kind: 'template'; template: Template }
  | { kind: 'block'; initial: BlockDraft }
  | { kind: 'session'; editing?: EditingSession }
const sessionOrder = (a: PlannedSession, b: PlannedSession) =>
  a.date.localeCompare(b.date)

export function Plans({
  model,
  planState,
  gyms,
  machines,
  savePlans,
  launchPlannedSession,
  openWorkout,
  notify,
}: PlansProps) {
  const { templates, blocks } = planState
  const [editor, setEditor] = useState<Editor | null>(null)
  const [openedBlock, openBlock] = useState('')
  const [error, fail] = useState('')
  const [saving, setSaving] = useState(false)
  const [now] = useState(() => today(new Date()))
  const defaultGym = gyms.length === 1 ? (gyms[0]?.id ?? '') : ''
  const pending = blocks
    .flatMap((b) => b.sessions)
    .filter((s) => s.status !== 'completed')
  const shown = [
    ...pending.filter((s) => s.date >= now).sort(sessionOrder),
    ...pending.filter((s) => s.date < now).sort((a, b) => sessionOrder(b, a)),
  ].slice(0, 6)

  function open(next: Editor | null) {
    fail('')
    setEditor(next)
  }
  function cancel() {
    open(null)
  }
  function editTemplate(template: Template) {
    open({
      kind: 'template',
      template: withEquipment(template, gyms, machines),
    })
  }
  function beginBlock() {
    const first = templates[0]
    if (!first) {
      notify('Save a workout template before scheduling a block.')
      return
    }
    open({
      kind: 'block',
      initial: {
        startDate: now,
        weeks: 4,
        deloadWeeks: [],
        slots: [
          {
            key: newId(),
            day: dateObject(now).getUTCDay(),
            templateId: first.id,
          },
        ],
      },
    })
  }
  async function commit(next: PlanState, message: string, blockId = '') {
    if (saving) return
    setSaving(true)
    fail('')
    try {
      await savePlans(next)
      setEditor(null)
      openBlock(blockId)
      notify(message)
    } catch {
      fail('Changes could not be saved. Try again.')
    } finally {
      setSaving(false)
    }
  }
  function saveTemplate(template: Template) {
    const next = templates.some((t) => t.id === template.id)
      ? templates.map((t) => (t.id === template.id ? template : t))
      : [template, ...templates]
    void commit({ templates: next, blocks }, 'Workout template saved.')
  }
  function saveBlock(block: TrainingBlock) {
    const editing = blocks.some((b) => b.id === block.id)
    const next = editing
      ? blocks.map((b) => (b.id === block.id ? block : b))
      : [block, ...blocks]
    const message = editing
      ? 'Planned session updated.'
      : block.kind === 'single'
        ? 'Session scheduled.'
        : 'Training block scheduled.'
    void commit({ templates, blocks: next }, message, block.id)
  }
  const actions: SessionActions = {
    openWorkout,
    edit(session) {
      const block = blocks.find((b) =>
        b.sessions.some((s) => s.id === session.id),
      )
      if (block) open({ kind: 'session', editing: { session, block } })
    },
    launch(session) {
      const template = templates.find((t) => t.id === session.templateId)
      launchPlannedSession(
        session,
        template ? withEquipment(template, gyms, machines) : undefined,
      )
    },
  }

  return (
    <section className="plan-shell" aria-labelledby="plans-title">
      <header className="view-head">
        <div>
          <h1 id="plans-title" tabIndex={-1}>
            Workout plans
          </h1>

          <p>Save your workouts as templates and schedule when to train.</p>
        </div>

        {!editor && (
          <div className="plan-actions">
            <Action onClick={() => open({ kind: 'session' })}>
              Schedule a session
            </Action>

            <button
              type="button"
              className="archive-button archive-primary"
              onClick={beginBlock}
            >
              Schedule a block
            </button>
          </div>
        )}
      </header>

      {error && (
        <p role="alert" className="plan-error" data-plan-error>
          {error}
        </p>
      )}

      {editor ? (
        <fieldset disabled={saving} className="min-w-0">
          {editor.kind === 'history' && (
            <HistoryPicker
              workouts={model.workouts}
              copy={(w) => editTemplate(workoutTemplate(w, defaultGym))}
              cancel={cancel}
            />
          )}

          {editor.kind === 'template' && (
            <TemplateEditor
              key={editor.template.id}
              initial={editor.template}
              model={model}
              gyms={gyms}
              machines={machines}
              save={saveTemplate}
              cancel={cancel}
              fail={fail}
            />
          )}

          {editor.kind === 'block' && (
            <BlockEditor
              initial={editor.initial}
              templates={templates}
              save={saveBlock}
              cancel={cancel}
              fail={fail}
            />
          )}

          {editor.kind === 'session' && (
            <SessionEditor
              editing={editor.editing}
              templates={templates}
              date={now}
              save={saveBlock}
              cancel={cancel}
              fail={fail}
            />
          )}
        </fieldset>
      ) : (
        <div className="plan-columns">
          <div className="plan-stack">
            <Panel title="Next sessions">
              {shown.length ? (
                <Sessions sessions={shown} now={now} actions={actions} />
              ) : (
                <p className="plan-meta">No sessions waiting to be logged.</p>
              )}
            </Panel>

            <Panel title="Scheduled plans">
              {blocks.length ? (
                <div className="plan-stack">
                  {blocks.map((block) => (
                    <details
                      key={block.id}
                      className="plan-block"
                      open={block.id === openedBlock}
                    >
                      <summary>
                        <span>{block.title}</span>

                        <span className="plan-meta">
                          {
                            block.sessions.filter(
                              (s) => s.status === 'completed',
                            ).length
                          }{' '}
                          of {block.sessions.length} completed
                        </span>
                      </summary>

                      <Sessions
                        sessions={block.sessions.toSorted(sessionOrder)}
                        now={now}
                        actions={actions}
                      />
                    </details>
                  ))}
                </div>
              ) : (
                <p className="plan-meta">
                  Scheduled blocks and individual sessions appear here.
                </p>
              )}
            </Panel>
          </div>

          <Panel title="Workout templates">
            <div className="plan-actions">
              <Action
                onClick={() =>
                  editTemplate(workoutTemplate(undefined, defaultGym))
                }
              >
                New template
              </Action>

              <Action onClick={() => open({ kind: 'history' })}>
                From history
              </Action>
            </div>

            {templates.length ? (
              <ul>
                {templates.map((t) => (
                  <li key={t.id} className="plan-template">
                    <div>
                      <h3>{t.title}</h3>

                      <p className="plan-meta">
                        {t.exercises.length}{' '}
                        {t.exercises.length === 1 ? 'exercise' : 'exercises'}
                      </p>
                    </div>

                    <div className="plan-actions">
                      <Action
                        onClick={() =>
                          launchPlannedSession(
                            {
                              id: '',
                              date: now,
                              title: t.title,
                              purpose: t.purpose,
                            },
                            withEquipment(t, gyms, machines),
                          )
                        }
                      >
                        Log now
                      </Action>

                      <Action onClick={() => editTemplate(t)}>Edit</Action>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="plan-meta">
                Create a blank template or copy a workout you have already
                logged.
              </p>
            )}
          </Panel>
        </div>
      )}
    </section>
  )
}
