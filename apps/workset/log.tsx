import { Button, Icon, IconButton } from '@scratch-pages/ui'
import { useEffect, useRef, useState } from 'react'
import { isWorkoutPurpose, workoutPurposes } from './data.ts'
import {
  type Draft,
  type DraftExercise,
  applyUnit,
  createDraft,
  discardDraft,
  draftRecord,
  hasDraft,
  hasValues,
  identity,
  lastEntry,
  newExercise,
  newSet,
  purposes,
  readDraft,
  started,
  storeDraft,
  today,
} from './draft.ts'
import type {
  Variant,
  VariantProfile,
  Gym,
  Machine,
  Family,
  Workout,
  Template,
  Prefill,
} from './model.ts'
import { MovementPicker, RepRange } from './movement-picker.tsx'
import { SetEditor } from './set-editor.tsx'
import { SecondInput } from './rest-controls.tsx'
import { resolveRange } from './ranges.ts'
import { photoSource } from './photo.ts'

export type WorkoutLogProps = {
  variants: Variant[]
  variantProfiles: Record<string, VariantProfile>
  gyms: Gym[]
  machines: Machine[]
  families: Family[]
  lastGymId: string
  saveWorkout: (workout: Workout) => Promise<void>
  saveTemplate: (template: Template) => Promise<void>
  initialExercise?: string | undefined
  prefill?: Prefill | undefined
  navigate: (page: 'equipment' | 'log') => void
}

function initialState(
  { initialExercise, prefill, variants }: WorkoutLogProps,
  gym: string,
) {
  const stored = readDraft()
  const replacing = Boolean(
    prefill &&
      stored &&
      hasDraft(stored) &&
      (!prefill.plannedSessionId ||
        stored.plannedSessionId !== prefill.plannedSessionId),
  )
  const draft =
    prefill && (!stored || !hasDraft(stored))
      ? createDraft(gym, prefill)
      : (stored ?? createDraft(gym))
  if (
    initialExercise &&
    !draft.exercises.some((e) => e.name === initialExercise)
  ) {
    const next = applyUnit(newExercise(initialExercise), draft, variants)
    const blank = draft.exercises.findIndex((e) => !started(e))
    return {
      draft: {
        ...draft,
        exercises:
          blank < 0
            ? [...draft.exercises, next]
            : draft.exercises.with(blank, next),
      },
      replacing,
    }
  }
  return { draft, replacing }
}

function ExerciseCard({
  exercise,
  index,
  draft,
  options,
  change,
  remove,
  selectMachine,
}: {
  exercise: DraftExercise
  index: number
  draft: Draft
  options: WorkoutLogProps
  change: (e: DraftExercise) => void
  remove: () => void
  selectMachine: (id: string) => void
}) {
  const { variants, families, machines, variantProfiles } = options
  const { movement, repTarget } = identity(exercise, variants)
  const picking = !exercise.name || exercise.search !== undefined
  const last = lastEntry(exercise, draft, variants)
  const savedProfile = variantProfiles[exercise.name]
  const matches = new Set(
    variants.filter((v) => v.familyName === movement).map((v) => v.id),
  )
  const attached = (m: Machine) =>
    Number(m.variationIds?.some((id) => matches.has(id)) ?? false)
  const stations = machines
    .filter((m) => m.gymId === draft.gymId)
    .sort((a, b) => attached(b) - attached(a) || a.name.localeCompare(b.name))
  const selected = stations.find((m) => m.id === exercise.machineId)
  const empty = !exercise.sets.some(hasValues)
  const title = exercise.name ? movement : 'Add exercise'
  const count = exercise.sets.filter(hasValues).length
  function select(name: string, range?: string, custom?: string) {
    const choice = resolveRange(variants, name, range, exercise.name)
    const next = applyUnit(
      {
        ...exercise,
        name: choice.variantId,
        familyName: choice.familyName,
        custom,
        search: undefined,
        folded: false,
      },
      draft,
      variants,
    )
    change(next)
  }
  return (
    <section
      aria-label={'Exercise ' + (index + 1)}
      className="log-card log-exercise"
    >
      <div className="log-exercise-head log-section-head">
        <h3>
          {exercise.name ? (
            <button
              type="button"
              className="log-toggle"
              aria-expanded={!exercise.folded}
              onClick={() => change({ ...exercise, folded: !exercise.folded })}
            >
              <span className="log-order shrink-0">{index + 1}</span>

              <span className="log-folded-name">
                {title}

                {exercise.folded && (
                  <small>
                    {[
                      repTarget && repTarget + ' reps',
                      count + ' ' + (count === 1 ? 'set' : 'sets'),
                      selected?.name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                )}
              </span>

              <Icon name="next" />
            </button>
          ) : (
            <span>{title}</span>
          )}
        </h3>

        {exercise.name && !picking && !exercise.folded && (
          <IconButton
            icon="edit"
            label="Change movement"
            onClick={() => change({ ...exercise, search: '' })}
          />
        )}

        {(draft.exercises.length > 1 || exercise.name) && (
          <IconButton
            icon="close"
            label={'Remove exercise ' + (index + 1)}
            onClick={remove}
          />
        )}
      </div>

      <div className="log-exercise-body" hidden={exercise.folded}>
        {picking ? (
          <MovementPicker
            exercise={exercise}
            families={families}
            change={change}
            select={(name) => select(name)}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <RepRange
                variants={variants}
                movement={movement}
                repTarget={repTarget}
                custom={exercise.custom}
                choose={(target, custom) => select(movement, target, custom)}
              />

              <SecondInput
                label="Rest target (s)"
                seconds={exercise.restTargetSeconds}
                change={(restTargetSeconds) =>
                  change({ ...exercise, restTargetSeconds })
                }
              />
            </div>

            {savedProfile &&
              (savedProfile.description || savedProfile.photo) && (
                <details className="log-machine-detail">
                  <summary>Exercise setup</summary>

                  {photoSource(savedProfile.photo) && (
                    <img src={savedProfile.photo} alt={title} />
                  )}

                  <p>{savedProfile.description}</p>
                </details>
              )}

            {(stations.length > 0 || exercise.machineId) && (
              <label className="log-field">
                <span className="sr-only">Machine</span>

                <select
                  value={exercise.machineId}
                  onChange={(event) => selectMachine(event.currentTarget.value)}
                >
                  <option value="">Choose machine</option>

                  {exercise.machineId && !selected && (
                    <option value={exercise.machineId}>
                      Previously selected machine
                    </option>
                  )}

                  {stations.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}

                      {m.cableTension ? ' · ' + m.cableTension : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {selected && (
              <details className="log-machine-detail">
                <summary>Machine details</summary>

                {photoSource(selected.photo) && (
                  <img src={selected.photo} alt={selected.name} />
                )}

                <p>
                  {[selected.type, selected.cableTension]
                    .filter(Boolean)
                    .join(' · ')}
                </p>

                <p>{selected.description}</p>
              </details>
            )}

            {last && empty && last.sets.length > 0 && (
              <div className="flex items-center justify-between gap-1 text-sm text-muted">
                <span>
                  Last logged{' '}
                  {new Date(last.date + 'T12:00:00').toLocaleDateString(
                    'en-GB',
                    { day: 'numeric', month: 'short', year: 'numeric' },
                  )}
                </span>

                <button
                  type="button"
                  className="button ghost"
                  onClick={() =>
                    change({
                      ...exercise,
                      sets: last.sets.map((s) => newSet(s.unit, s)),
                      fromPlan: false,
                    })
                  }
                >
                  Copy sets
                </button>
              </div>
            )}

            {last && (last.exerciseNote || last.note) && (
              <details className="log-machine-detail">
                <summary>Previous note</summary>

                <p>{last.exerciseNote || last.note}</p>
              </details>
            )}

            {selected && !last && (
              <p className="log-context-empty">
                No previous sets on this machine at this rep range.
              </p>
            )}

            <SetEditor
              sets={exercise.sets}
              previous={last?.sets ?? []}
              restTargetSeconds={exercise.restTargetSeconds}
              update={(sets) => change({ ...exercise, sets, fromPlan: false })}
            />

            <details className="log-exercise-note">
              <summary>Exercise note</summary>

              <label className="log-field">
                <span className="sr-only">Exercise note</span>

                <textarea
                  rows={2}
                  value={exercise.note}
                  placeholder="Setup, tempo or something to remember"
                  onChange={(e) =>
                    change({ ...exercise, note: e.currentTarget.value })
                  }
                />
              </label>
            </details>
          </>
        )}
      </div>
    </section>
  )
}

export function WorkoutLog(props: WorkoutLogProps) {
  const {
    gyms,
    variants,
    lastGymId,
    prefill,
    saveWorkout,
    saveTemplate,
    navigate,
  } = props
  const gym = gyms.some((g) => g.id === lastGymId)
    ? lastGymId
    : gyms.length === 1
      ? (gyms[0]?.id ?? '')
      : ''
  const [initial] = useState(() => initialState(props, gym))
  const [draft, setDraft] = useState(initial.draft)
  const [notice, message] = useState('')
  const [memoryOnly, setMemoryOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<
    'discard' | 'replace' | 'template' | null
  >(initial.replacing ? 'replace' : null)
  const [templateName, setTemplateName] = useState('')
  const popup = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const pendingFocus = useRef(false)
  const name = gyms.find((g) => g.id === draft.gymId)?.name
  const details = [
    draft.title,
    name,
    draft.purpose === 'normal' ? '' : purposes[draft.purpose],
    draft.date === today(new Date()) ? 'Today' : draft.date,
  ]
    .filter(Boolean)
    .join(' · ')
  useEffect(() => {
    if (hasDraft(draft) || draft.gymId || draft.exercises.some((e) => e.search))
      setMemoryOnly(!storeDraft(draft))
    else discardDraft()
    if (pendingFocus.current) {
      pendingFocus.current = false
      form.current
        ?.querySelector<HTMLInputElement>(
          'section:last-child input[type="search"]',
        )
        ?.focus()
    }
  }, [draft])
  useEffect(() => {
    if (confirm) popup.current?.showModal()
    else if (popup.current?.open) popup.current.close()
  }, [confirm])
  function edit(change: Partial<Draft>) {
    message('')
    setDraft({ ...draft, ...change })
  }
  function gymChanged(gymId: string) {
    if (
      draft.exercises.some(
        (e) => !e.fromPlan && e.machineId && (e.note || e.sets.some(hasValues)),
      )
    ) {
      message(
        'Finish this workout before changing gyms. Your sets are linked to this gym’s equipment.',
      )
      return
    }
    const changed = draft.exercises.some((e) => e.fromPlan && e.machineId)
    edit({
      gymId,
      exercises: draft.exercises.map((e) =>
        applyUnit(
          {
            ...e,
            machineId: '',
            ...(e.fromPlan && e.machineId
              ? { sets: [newSet()], fromPlan: false }
              : {}),
          },
          { ...draft, gymId },
          variants,
        ),
      ),
    })
    if (changed) message('Planned machine loads cleared for the new gym.')
  }
  function changeMachine(e: DraftExercise, index: number, machineId: string) {
    if (machineId === e.machineId) return
    if (!e.fromPlan && (e.sets.some(hasValues) || e.note)) {
      const next = applyUnit(
        {
          ...newExercise(e.name, machineId),
          familyName: e.familyName,
          restTargetSeconds: e.restTargetSeconds,
        },
        draft,
        variants,
      )
      edit({
        exercises: draft.exercises.toSpliced(
          index,
          1,
          { ...e, folded: true },
          next,
        ),
      })
      message('Earlier sets stayed on the original machine.')
    } else {
      const next = applyUnit(
        {
          ...e,
          machineId,
          fromPlan: false,
          sets: e.fromPlan ? [newSet()] : e.sets,
        },
        draft,
        variants,
      )
      edit({ exercises: draft.exercises.with(index, next) })
      if (e.fromPlan)
        message('Planned loads cleared. Check the selected machine’s history.')
    }
  }
  function ready() {
    if (!form.current?.reportValidity()) return false
    if (
      draft.exercises.some((e) => e.search?.trim() || (!e.name && started(e)))
    ) {
      message('Choose a movement or clear the search before saving.')
      return false
    }
    if (
      draft.exercises.some((e) =>
        e.sets.some(
          (s) =>
            s.timer ||
            (!hasValues(s) &&
              (s.restSeconds !== undefined || s.restNote?.trim())),
        ),
      )
    ) {
      message('Finish the rest timer and log the next set, or remove that set.')
      return false
    }
    return true
  }
  async function save(template = false) {
    if (busy || !ready()) return
    const record = draftRecord(
      draft,
      variants,
      template ? 'template' : 'workout',
    )
    if (!record.exercises.length && (template || !record.note.trim())) {
      message('Add an exercise before saving.')
      return
    }
    setBusy(true)
    try {
      if (template)
        await saveTemplate({
          ...record,
          title: templateName.trim(),
          id: 'template:' + crypto.randomUUID(),
        })
      else {
        await saveWorkout({
          ...record,
          source: 'local',
          link: '',
          durationSeconds: null,
          date: draft.date,
          plannedSessionId: draft.plannedSessionId,
        })
        discardDraft()
      }
    } catch {
      message('Couldn’t save. Your draft is still here. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <form
        className="log-form"
        ref={form}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
        onInvalid={(e) => {
          const target = e.target
          if (target instanceof HTMLElement) {
            const disclosure = target.closest('details')
            if (disclosure) disclosure.open = true
            const card = target.closest('section')
            if (card) {
              const i = draft.exercises.findIndex(
                (_, idx) =>
                  card.getAttribute('aria-label') === 'Exercise ' + (idx + 1),
              )
              const item = draft.exercises[i]
              if (item?.folded)
                edit({
                  exercises: draft.exercises.with(i, {
                    ...item,
                    folded: false,
                  }),
                })
            }
          }
        }}
        onKeyDown={(e) => {
          if (
            e.key === 'Enter' &&
            e.target instanceof HTMLInputElement &&
            e.target.type === 'number'
          ) {
            e.preventDefault()
            const fields = Array.from(
              e.currentTarget.querySelectorAll<HTMLInputElement>(
                'input[type=number]',
              ),
            ).filter((f) => f.getClientRects().length)
            fields[fields.indexOf(e.target) + 1]?.focus()
          }
        }}
      >
        <details className="log-card log-workout-details">
          <summary className="log-details-summary">
            <span>Workout details</span>

            <span className="log-details-date">{details}</span>
          </summary>

          <div className="log-session-settings">
            {gyms.length ? (
              <label className="log-field">
                <span className="log-label">Gym</span>

                <select
                  value={draft.gymId}
                  onChange={(e) => gymChanged(e.currentTarget.value)}
                >
                  <option value="">Choose gym</option>

                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <button
                type="button"
                className="button secondary"
                onClick={() => navigate('equipment')}
              >
                Add gym
              </button>
            )}

            <label className="log-field">
              <span className="log-label">Session purpose</span>

              <select
                value={draft.purpose}
                onChange={(e) => {
                  const purpose = e.currentTarget.value
                  if (isWorkoutPurpose(purpose)) edit({ purpose })
                }}
              >
                {workoutPurposes.map((p) => (
                  <option key={p} value={p}>
                    {purposes[p]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="log-meta">
            <label className="log-field">
              <span className="log-label">Workout name</span>

              <input
                placeholder="Workout"
                value={draft.title}
                onChange={(e) => edit({ title: e.currentTarget.value })}
              />
            </label>

            <label className="log-field">
              <span className="log-label">Date</span>

              <input
                type="date"
                required
                value={draft.date}
                onChange={(e) => edit({ date: e.currentTarget.value })}
              />
            </label>
          </div>

          <label className="log-field">
            <span className="log-label">Workout note</span>

            <textarea
              rows={2}
              value={draft.note}
              onChange={(e) => edit({ note: e.currentTarget.value })}
            />
          </label>

          <div className="flex flex-wrap gap-1">
            {gyms.length > 0 && (
              <button
                type="button"
                className="button ghost"
                onClick={() => navigate('equipment')}
              >
                Manage equipment
              </button>
            )}

            <button
              type="button"
              className="button ghost"
              disabled={!draft.exercises.some(started)}
              onClick={() => {
                if (ready()) {
                  setTemplateName(draft.title || 'Workout')
                  setConfirm('template')
                }
              }}
            >
              Save as template
            </button>

            <button
              type="button"
              className="button ghost"
              disabled={!hasDraft(draft)}
              onClick={() => setConfirm('discard')}
            >
              Discard draft
            </button>
          </div>
        </details>

        {memoryOnly && (
          <p role="alert" className="log-notice">
            Draft kept while this tab is open.
          </p>
        )}

        {draft.plannedSessionId && (
          <p className="text-sm text-muted">
            Saving completes the planned session.
          </p>
        )}

        <div className="log-exercises">
          {draft.exercises.map((exercise, index) => (
            <ExerciseCard
              key={exercise.key}
              {...{ exercise, index, draft, options: props }}
              change={(e) =>
                edit({ exercises: draft.exercises.with(index, e) })
              }
              selectMachine={(id) => changeMachine(exercise, index, id)}
              remove={() => {
                const list = draft.exercises.toSpliced(index, 1)
                edit({ exercises: list.length ? list : [newExercise()] })
              }}
            />
          ))}
        </div>

        {notice && (
          <p className="log-notice" role="status">
            {notice}
          </p>
        )}

        {(draft.exercises.some(started) || draft.note.trim()) && (
          <div className="log-footer">
            <Button
              variant="outline"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                pendingFocus.current = true
                const list = draft.exercises
                  .filter(started)
                  .map((e) => ({ ...e, folded: !e.sets.some((s) => s.timer) }))
                edit({ exercises: [...list, newExercise()] })
              }}
            >
              + Add exercise
            </Button>

            <span className="hidden md:block" />

            <Button type="submit" className="button primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save workout'}
            </Button>
          </div>
        )}
      </form>

      <dialog
        ref={popup}
        aria-labelledby="log-confirm"
        className="log-dialog"
        onCancel={() => setConfirm(null)}
      >
        <form
          className="log-dialog-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (confirm === 'template') void save(true)
            if (confirm === 'replace') setDraft(createDraft(gym, prefill))
            if (confirm === 'discard') {
              discardDraft()
              setDraft(createDraft(gym))
            }
            setConfirm(null)
          }}
        >
          <h2 id="log-confirm">
            {confirm === 'replace'
              ? 'Replace this draft?'
              : confirm === 'template'
                ? 'Save as template'
                : 'Discard this draft?'}
          </h2>

          {confirm === 'template' ? (
            <label className="log-field">
              Template name
              <input
                required
                pattern=".*\\S.*"
                value={templateName}
                onChange={(e) => setTemplateName(e.currentTarget.value)}
              />
            </label>
          ) : (
            <p>Unsaved sets will be cleared. Your plans stay in place.</p>
          )}

          <div className="log-dialog-actions">
            <Button
              variant="outline"
              className="button secondary"
              onClick={() => setConfirm(null)}
            >
              {confirm === 'template' ? 'Cancel' : 'Keep draft'}
            </Button>

            <Button type="submit" className="button primary">
              {confirm === 'template'
                ? 'Save template'
                : confirm === 'replace'
                  ? 'Start session'
                  : 'Discard draft'}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  )
}
