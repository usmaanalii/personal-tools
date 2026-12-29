import './archive.css'
import { profileMarkup } from './variations.ts'
import { parseMovement } from './movements.ts'
import { isWorkoutPurpose, type TrainingModel } from './data.ts'
import type {
  Exercise,
  HistoryEntry,
  TrainingSet,
  Variant,
  Workout,
  WorkoutSetup,
  WorkoutPurpose,
} from './model.ts'
import { restLabel } from './rest.ts'

export type ArchiveViewState = {
  historyQuery?: string
  historyYear?: string
  historyGym?: string
  historyMachine?: string
  historyNotesOnly?: boolean
  historySession?: string | null
  historyShown?: number
  libraryQuery?: string
  libraryGroup?: string
  libraryShown?: number
  libraryFamily?: string | null
  libraryVariant?: string | null
  libraryEquipment?: Map<string, string>
  libraryChartUnits?: Map<string, string>
  notesQuery?: string
  notesType?: string
  notesShown?: number
}
export type ArchiveHandlers = {
  navigate(page: 'history'): void
  repeatWorkout(workout: Workout): void
  logVariation(variant: Variant): void
  editVariation(variant: Variant | null, movement?: string): void
  saveSetup(workout: Workout, setup: WorkoutSetup): Promise<void>
  saveFamily(id: string, name: string | null): void
}
type Equipment = ReturnType<typeof archiveIndex>
type EquipmentGroup = {
  label: string
  machineId: string
  gymId: string
  entries: HistoryEntry[]
}
type SessionMaxima = Map<
  string,
  Pick<HistoryEntry, 'date' | 'title'> & { weight: number }
>
type FilterProps = {
  id: string
  label: string
  all?: string
  value: string | undefined
  options: Array<string | { value: string; label: string }>
}

// These controls are inserted by the template immediately before binding.
function control<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
  kind: { new (): T },
): T {
  const found = root.querySelector(selector)
  if (!(found instanceof kind))
    throw new Error('Missing archive control ' + selector)
  return found
}

const dateFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const monthFormat = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const chartDateFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const numberFormat = new Intl.NumberFormat('en')
const pageSizes = { history: 20, library: 30, notes: 20 }
const unassignedMachine = '__unassigned__'
const purposeNames: Record<WorkoutPurpose, string> = {
  normal: 'Training',
  deload: 'Deload',
  '1rm': '1RM test',
  trial: 'Equipment trial',
  'one-off': 'One-off',
}
const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '\r': '&#13;',
}

function html(value: unknown) {
  return String(value ?? '').replace(
    /[&<>"'\r]/g,
    (character) => entities[character] ?? character,
  )
}

function formatDate(date: string, formatter = dateFormat) {
  const time = new Date(`${date}T00:00:00Z`)
  return Number.isNaN(time.getTime())
    ? 'Date unavailable'
    : formatter.format(time)
}

function count(value: number, singular: string, plural = `${singular}s`) {
  return `${numberFormat.format(value)} ${value === 1 ? singular : plural}`
}

function duration(seconds: Workout['durationSeconds']) {
  if (seconds === null || !Number.isFinite(Number(seconds))) return ''
  const minutes = Math.round(Number(seconds) / 60)
  if (minutes < 60) return `${minutes} min`
  const remainder = minutes % 60
  return remainder
    ? `${Math.floor(minutes / 60)} hr ${remainder} min`
    : `${Math.floor(minutes / 60)} hr`
}

function matches(query: string, ...fields: Array<string | null | undefined>) {
  const haystack = fields
    .filter(Boolean)
    .join(' ')
    .normalize('NFKC')
    .replace(/[–—−]/g, '-')
    .toLowerCase()
  return query
    .normalize('NFKC')
    .replace(/[–—−]/g, '-')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word))
}

function empty(title: string, description: string) {
  return `<div class="archive-empty"><h2>${html(title)}</h2><p>${html(description)}</p></div>`
}

function action(
  label: string,
  name: string,
  value = '',
  classes = 'archive-button',
  symbol = '',
) {
  return `<button class="${classes}" type="button" data-archive-action="${name}" data-value="${html(value)}">${html(label)}${symbol ? ` <span aria-hidden="true">${symbol}</span>` : ''}</button>`
}

function dateMarkup(date: string, formatter?: Intl.DateTimeFormat) {
  return `<time datetime="${html(date)}">${html(formatDate(date, formatter))}</time>`
}

function badge(source: Workout['source'] | undefined) {
  return source === 'local'
    ? '<span class="archive-pill">Logged here</span>'
    : ''
}

function noteText(text: string) {
  return `<p class="archive-note-text">${html(text)}</p>`
}

function movementLabel(
  exercise: Exercise | TrainingModel['notes'][number],
  index: Equipment,
) {
  const variant = index.variants.get(exercise.variantId ?? '')
  if (!variant)
    return 'name' in exercise
      ? exercise.name
      : (exercise.exerciseName ?? exercise.variantId ?? '')
  return variant.repTarget
    ? `${variant.familyName} · ${variant.repTarget} reps`
    : variant.familyName
}

function workoutHasNote(workout: Workout) {
  return (
    Boolean(workout.note) ||
    workout.exercises.some(
      (exercise) => exercise.note || exercise.sets.some((set) => set.restNote),
    )
  )
}

function purposeName(purpose: Workout['purpose']) {
  return purpose ? purposeNames[purpose] : ''
}

function pill(text: string | undefined) {
  return text ? `<span class="archive-pill">${html(text)}</span>` : ''
}

function archiveIndex(model: TrainingModel) {
  return {
    variants: new Map(model.variants.map((variant) => [variant.id, variant])),
    gyms: new Map((model.gyms ?? []).map((gym) => [gym.id, gym])),
    machines: new Map(
      (model.machines ?? []).map((machine) => [machine.id, machine]),
    ),
  }
}

function equipmentLabel(equipment: Equipment, machineId: string, gymId = '') {
  const machine = equipment.machines.get(machineId)
  const gym = equipment.gyms.get(machine?.gymId || gymId)
  const machineName =
    machine?.name || (machineId ? 'Recorded machine' : 'Unassigned machine')
  return gym ? `${machineName} · ${gym.name}` : machineName
}

function safeHref(value: string) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

function setCells(
  reps: number | string | null,
  weight: number | string | null,
  unit: string,
) {
  return `<td>${html(reps === '' ? '—' : (reps ?? '—'))}</td><td>${weight == null || weight === '' ? '—' : html(unit ? `${weight} ${unit}` : weight)}</td>`
}

function setTable(sets: TrainingSet[], defaultTarget?: number) {
  if (!sets.length) return '<p class="archive-muted">No sets recorded.</p>'
  return `<table class="archive-table">
    <thead><tr><th scope="col">Set</th><th scope="col">Reps</th><th scope="col">Load</th></tr></thead>
    <tbody>${sets
      .map((set, index) => {
        const weight = set.raw?.['Weight'] ?? set.weight
        const unit = set.raw?.['Unit'] ?? set.unit
        const reps = set.raw?.['Reps'] ?? set.reps
        const number = set.raw?.['Set #'] ?? set.number
        const parent = `<tr><td>${html(number === '' ? '—' : (number ?? '—'))}</td>${setCells(reps, weight, unit)}</tr>`
        const drops = (set.drops ?? [])
          .map(
            (drop, dropIndex) =>
              `<tr class="archive-drop-row"><td><span class="sr-only">Set ${html(number ?? index + 1)}, </span>Drop ${dropIndex + 1}</td>${setCells(drop.reps, drop.weight, drop.unit)}</tr>`,
          )
          .join('')
        const rest = restLabel(set, index > 0 ? defaultTarget : undefined)
        const detail = rest
          ? `<tr class="archive-rest-row"><td colspan="3"><span class="sr-only">Set ${html(number ?? index + 1)} · </span>${html(rest)}</td></tr>`
          : ''
        return parent + drops + detail
      })
      .join('')}</tbody>
  </table>`
}

function filterSelect({ id, label, all, value, options }: FilterProps) {
  return `<label class="archive-control" for="${id}"><span id="${id}-label">${html(label)}</span>
    <select id="${id}" aria-labelledby="${id}-label">${all ? `<option value="">${html(all)}</option>` : ''}${options
      .map((item) => {
        const selected =
          typeof item === 'string' ? { value: item, label: item } : item
        return `<option value="${html(selected.value)}"${value === selected.value ? ' selected' : ''}>${html(selected.label)}</option>`
      })
      .join('')}</select>
  </label>`
}

const copy = {
  history: {
    title: 'Workout history',
    description: 'Find past sessions by exercise, equipment, or note.',
    search: 'Search workouts',
    placeholder: 'Exercise, machine, workout or note',
  },
  library: {
    title: 'Exercises',
    description: 'Choose a movement and rep range to see your progress.',
    search: 'Search exercises',
    placeholder: 'Movement, rep range or original label',
  },
  notes: {
    title: 'Training notes',
    description:
      'Read the notes you recorded and revisit the sessions they belong to.',
    search: 'Search notes',
    placeholder: 'Search notes, workouts, or exercises',
  },
}

function archiveFrame(
  root: HTMLElement,
  page: keyof typeof copy,
  query: string | undefined,
  filters: string,
  actions = '',
) {
  const labels = copy[page]
  root.innerHTML = `<section class="archive archive-${page}" aria-labelledby="archive-title">
    <header class="archive-header${actions ? ' archive-header-actions' : ''}"><div><h1 id="archive-title" tabindex="-1">${labels.title}</h1><p>${labels.description}</p></div>${actions}</header>
    <div class="archive-toolbar">
      <label class="archive-control archive-control-search" for="archive-search"><span>${labels.search}</span>
        <input class="archive-search" id="archive-search" type="search" placeholder="${labels.placeholder}" value="${html(query)}" autocomplete="off">
      </label>
      ${filters}
      <span class="archive-reset" data-archive-reset></span>
    </div>
    <p class="archive-result-count" data-archive-count role="status"></p>
    <div class="archive-results" data-archive-results></div>
  </section>`
  return {
    search: control(root, '#archive-search', HTMLInputElement),
    reset: control(root, '[data-archive-reset]', HTMLElement),
    count: control(root, '[data-archive-count]', HTMLElement),
    results: control(root, '[data-archive-results]', HTMLElement),
  }
}

function showMore(shown: number, total: number, label: string) {
  return shown < total
    ? `<div class="archive-more">${action(`Show more ${label}`, 'more')} <span class="archive-muted">${numberFormat.format(shown)} of ${numberFormat.format(total)}</span></div>`
    : ''
}

function workoutDetails(
  workout: Workout,
  equipment: Equipment,
  handlers: Partial<ArchiveHandlers>,
) {
  const link = safeHref(workout.link)
  const gym = equipment.gyms.get(workout.gymId ?? '')?.name
  const context = `${pill(gym)}${pill(purposeName(workout.purpose))}`
  const actions = [
    handlers.saveSetup && action('Edit setup', 'edit-setup', workout.id),
    handlers.repeatWorkout &&
      action(
        'Repeat workout',
        'repeat-workout',
        workout.id,
        'archive-button archive-primary',
      ),
  ]
    .filter(Boolean)
    .join('')
  return `<div class="archive-session-content">
    ${context || actions ? `<div class="archive-session-toolbar"><div class="archive-session-context">${context}</div><div class="archive-session-buttons">${actions}</div></div>` : ''}
    ${workout.note ? `<div class="archive-note"><h3>Workout note</h3>${noteText(workout.note)}</div>` : ''}
    ${
      workout.exercises.length
        ? `<div class="archive-exercise-list">${workout.exercises
            .map(
              (exercise) => `<section class="archive-exercise">
      <header><h3 title="${html(exercise.name)}">${html(movementLabel(exercise, equipment))}</h3>
      ${exercise.muscleGroup && exercise.muscleGroup !== 'None' ? `<span class="archive-muted">${html(exercise.muscleGroup)}</span>` : ''}</header>
      ${exercise.machineId ? `<p class="archive-equipment-name">${html(equipmentLabel(equipment, exercise.machineId, workout.gymId))}</p>` : ''}
      ${exercise.note ? noteText(exercise.note) : ''}
      ${setTable(exercise.sets, exercise.restTargetSeconds)}
    </section>`,
            )
            .join('')}</div>`
        : '<p class="archive-muted">No sets were recorded for this session.</p>'
    }
    ${link ? `<a class="archive-link" href="${html(link)}" target="_blank" rel="noopener noreferrer">Open original workout <span aria-hidden="true">↗</span></a>` : ''}
  </div>`
}

function setupMachineFields(
  workout: Workout,
  equipment: Equipment,
  gymId: string,
  selectedMachineIds: Array<string | undefined>,
  preserveCurrent: boolean,
) {
  const options = [...equipment.machines.values()]
    .filter((machine) => machine.gymId === gymId)
    .map((machine) => ({ value: machine.id, label: machine.name }))
  return workout.exercises
    .map((exercise, index) => {
      const value = selectedMachineIds[index] ?? ''
      const available =
        value && options.some((option) => option.value === value)
      const choices =
        preserveCurrent && value && !available
          ? [...options, { value, label: equipmentLabel(equipment, value) }]
          : options
      return filterSelect({
        id: `archive-setup-machine-${index}`,
        label: movementLabel(exercise, equipment),
        all: 'Unassigned',
        value,
        options: choices,
      })
    })
    .join('')
}

function editWorkoutSetup(
  root: HTMLElement,
  workout: Workout,
  equipment: Equipment,
  saveSetup: ArchiveHandlers['saveSetup'],
  opener: HTMLElement,
) {
  const dialog = root.ownerDocument.createElement('dialog')
  dialog.className = 'archive-setup-dialog'
  dialog.setAttribute('aria-labelledby', 'archive-setup-title')
  const gymId = workout.gymId ?? ''
  const gyms = [...equipment.gyms.values()].map((gym) => ({
    value: gym.id,
    label: gym.name,
  }))
  if (gymId && !equipment.gyms.has(gymId))
    gyms.push({ value: gymId, label: 'Previously selected gym' })
  const purpose = workout.purpose ?? ''
  dialog.innerHTML = `<form class="archive-setup-form">
    <header><h2 id="archive-setup-title">Edit setup</h2><p class="archive-muted">${html(workout.title)}</p></header>
    <div class="archive-setup-metadata">
      ${filterSelect({ id: 'archive-setup-gym', label: 'Gym', all: 'Unassigned', value: gymId, options: gyms })}
      ${filterSelect({ id: 'archive-setup-purpose', label: 'Session purpose', all: 'Unmarked', value: purpose, options: Object.entries(purposeNames).map(([value, label]) => ({ value, label })) })}
    </div>
    ${
      workout.exercises.length
        ? `<fieldset class="archive-setup-machines"><legend>Machines by exercise</legend><div data-setup-machines>${setupMachineFields(
            workout,
            equipment,
            gymId,
            workout.exercises.map((exercise) => exercise.machineId),
            true,
          )}</div></fieldset>`
        : ''
    }
    <p class="archive-setup-error" role="alert" hidden></p>
    <footer class="archive-session-buttons"><button class="archive-button" type="button" data-cancel-setup>Cancel</button><button class="archive-button archive-primary" type="submit">Save setup</button></footer>
  </form>`
  const form = control(dialog, 'form', HTMLFormElement)
  const gym = control(form, '#archive-setup-gym', HTMLSelectElement)
  const purposeField = control(
    form,
    '#archive-setup-purpose',
    HTMLSelectElement,
  )
  const fields = form.querySelector('[data-setup-machines]')
  const submit = control(form, '[type="submit"]', HTMLButtonElement)
  const cancel = control(form, '[data-cancel-setup]', HTMLButtonElement)
  const error = control(form, '[role="alert"]', HTMLElement)
  const machineValues = () =>
    [...(fields?.querySelectorAll('select') ?? [])].map((field) => field.value)
  gym.addEventListener('change', () => {
    if (fields)
      fields.innerHTML = setupMachineFields(
        workout,
        equipment,
        gym.value,
        machineValues(),
        false,
      )
  })
  cancel.addEventListener('click', () => dialog.close())
  dialog.addEventListener('cancel', (event) => {
    if (submit.disabled) event.preventDefault()
  })
  dialog.addEventListener('close', () => {
    dialog.remove()
    if (opener.isConnected) opener.focus({ preventScroll: true })
  })
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (submit.disabled) return
    const setup: WorkoutSetup = {
      gymId: gym.value,
      purpose: isWorkoutPurpose(purposeField.value) ? purposeField.value : '',
      machineIds: machineValues(),
    }
    const controls = [
      ...form.querySelectorAll<HTMLButtonElement | HTMLSelectElement>(
        'button, select',
      ),
    ]
    controls.forEach((control) => {
      control.disabled = true
    })
    error.hidden = true
    try {
      await saveSetup(workout, setup)
      dialog.close()
    } catch {
      error.textContent = 'Setup could not be saved. Try again.'
      error.hidden = false
    } finally {
      controls.forEach((control) => {
        control.disabled = false
      })
    }
  })
  root.append(dialog)
  dialog.showModal()
}

function historyRows(
  workouts: Workout[],
  equipment: Equipment,
  firstHeading = '',
) {
  let previousMonth: string | undefined
  return workouts
    .map((workout) => {
      const month = workout.date?.slice(0, 7) ?? ''
      const monthLabel = month !== previousMonth
      previousMonth = month
      const setCount = workout.exercises.reduce(
        (total, exercise) => total + exercise.sets.length,
        0,
      )
      const purpose =
        workout.purpose === 'normal' ? '' : purposeName(workout.purpose)
      return `${monthLabel ? `<h2 class="archive-month">${html(firstHeading || formatDate(workout.date, monthFormat))}</h2>` : ''}
      <details class="archive-card archive-session" data-archive-workout="${html(workout.id)}">
        <summary class="archive-session-summary">
          <span class="archive-session-date">${dateMarkup(workout.date)}</span>
          <span class="archive-session-title">${html(workout.title)}</span>
          <span class="archive-session-meta">
            ${[
              count(workout.exercises.length, 'exercise'),
              count(setCount, 'set'),
              duration(workout.durationSeconds),
              equipment.gyms.get(workout.gymId ?? '')?.name,
            ]
              .filter(Boolean)
              .map((part) => `<span>${html(part)}</span>`)
              .join('')}
          </span>
          <span class="archive-session-badges">${pill(purpose)}${workoutHasNote(workout) ? pill('Note') : ''}${badge(workout.source)}</span>
          <span class="archive-disclosure" aria-hidden="true">⌄</span>
        </summary>
        <div data-archive-session-content></div>
      </details>`
    })
    .join('')
}

function bindSearch(
  frame: ReturnType<typeof archiveFrame>,
  state: ArchiveViewState,
  queryKey: `${keyof typeof copy}Query`,
  update: () => void,
  resetFilters: () => void,
) {
  frame.search.addEventListener('input', () => {
    state[queryKey] = frame.search.value
    update()
  })
  frame.reset.addEventListener('click', () => {
    state[queryKey] = ''
    frame.search.value = ''
    resetFilters()
    update()
    frame.search.focus()
  })
}

function renderHistory(
  root: HTMLElement,
  model: TrainingModel,
  state: ArchiveViewState,
  handlers: ArchiveHandlers,
) {
  const equipment = archiveIndex(model)
  const years = Array.from(
    new Set(
      model.workouts
        .map((workout) => workout.date?.slice(0, 4))
        .filter(Boolean),
    ),
  )
    .sort()
    .reverse()
  const frame = archiveFrame(
    root,
    'history',
    state.historyQuery,
    `
    ${filterSelect({ id: 'archive-year', label: 'Year', all: 'All years', value: state.historyYear, options: years })}
    ${equipment.gyms.size ? filterSelect({ id: 'archive-gym', label: 'Gym', all: 'All gyms', value: state.historyGym, options: [...equipment.gyms.values()].map((gym) => ({ value: gym.id, label: gym.name })) }) : ''}
    ${equipment.machines.size ? filterSelect({ id: 'archive-machine', label: 'Machine', all: 'All machines', value: state.historyMachine, options: [{ value: unassignedMachine, label: 'Unassigned machine' }, ...[...equipment.machines.values()].map((machine) => ({ value: machine.id, label: equipmentLabel(equipment, machine.id) }))] }) : ''}
    <label class="archive-check" for="archive-has-note"><input id="archive-has-note" type="checkbox"${state.historyNotesOnly ? ' checked' : ''}> With notes</label>`,
  )
  const year = control(root, '#archive-year', HTMLSelectElement)
  const gym = root.querySelector<HTMLSelectElement>('#archive-gym')
  const machine = root.querySelector<HTMLSelectElement>('#archive-machine')
  const hasNote = control(root, '#archive-has-note', HTMLInputElement)
  let selectedWorkout: Workout | null | undefined = model.workouts.find(
    (workout) => String(workout.id) === String(state.historySession),
  )

  function refresh() {
    const query = state.historyQuery ?? ''
    const currentOpen = new Set(
      [
        ...frame.results.querySelectorAll<HTMLDetailsElement>('details[open]'),
      ].map((detail) => detail.dataset['archiveWorkout']),
    )
    if (state.historySession) currentOpen.add(String(state.historySession))
    const workouts = model.workouts.filter((workout) => {
      return (
        (!year.value || workout.date?.startsWith(year.value)) &&
        (!hasNote.checked || workoutHasNote(workout)) &&
        (!gym?.value ||
          workout.gymId === gym.value ||
          (!workout.gymId &&
            workout.exercises.some(
              (exercise) =>
                equipment.machines.get(exercise.machineId ?? '')?.gymId ===
                gym.value,
            ))) &&
        (!machine?.value ||
          workout.exercises.some(
            (exercise) =>
              (exercise.machineId || unassignedMachine) === machine.value,
          )) &&
        matches(
          query,
          workout.title,
          workout.date,
          workout.note,
          purposeName(workout.purpose),
          equipment.gyms.get(workout.gymId ?? '')?.name,
          ...workout.exercises.flatMap((exercise) => [
            exercise.name,
            movementLabel(exercise, equipment),
            exercise.note,
            ...exercise.sets.map((set) => set.restNote),
            exercise.machineId
              ? equipmentLabel(equipment, exercise.machineId, workout.gymId)
              : '',
          ]),
        )
      )
    })
    const listed = workouts.slice(0, state.historyShown ?? pageSizes.history)
    const pinned =
      selectedWorkout && !listed.includes(selectedWorkout)
        ? selectedWorkout
        : null
    frame.count.textContent = count(workouts.length, 'workout')
    frame.reset.innerHTML =
      query || year.value || hasNote.checked || gym?.value || machine?.value
        ? action('Clear filters', 'reset', '', 'archive-link')
        : ''
    frame.results.innerHTML =
      listed.length || pinned
        ? `${pinned ? historyRows([pinned], equipment, 'Selected workout') : ''}${historyRows(listed, equipment)}${showMore(listed.length, workouts.length, 'workouts')}`
        : empty(
            'No workouts found',
            'Try a different name or clear your filters.',
          )
    const entries = new Map(
      (pinned ? [pinned, ...listed] : listed).map((workout) => [
        String(workout.id),
        workout,
      ]),
    )
    frame.results.querySelectorAll('details').forEach((detail) => {
      const content = control(
        detail,
        '[data-archive-session-content]',
        HTMLElement,
      )
      const workout = entries.get(detail.dataset['archiveWorkout'] ?? '')
      function fill() {
        if (workout && !content.firstElementChild)
          content.innerHTML = workoutDetails(workout, equipment, handlers)
      }
      if (currentOpen.has(detail.dataset['archiveWorkout'])) {
        fill()
        detail.open = true
      }
      detail.addEventListener('toggle', () => {
        if (detail.open) fill()
      })
    })
  }

  function resetPage() {
    state.historyShown = pageSizes.history
    state.historySession = null
    selectedWorkout = null
    refresh()
  }

  bindSearch(frame, state, 'historyQuery', resetPage, () => {
    year.value = ''
    hasNote.checked = false
    if (gym) gym.value = ''
    if (machine) machine.value = ''
    state.historyYear = ''
    state.historyNotesOnly = false
    state.historyGym = ''
    state.historyMachine = ''
  })
  year.addEventListener('change', () => {
    state.historyYear = year.value
    resetPage()
  })
  hasNote.addEventListener('change', () => {
    state.historyNotesOnly = hasNote.checked
    resetPage()
  })
  gym?.addEventListener('change', () => {
    state.historyGym = gym.value
    resetPage()
  })
  machine?.addEventListener('change', () => {
    state.historyMachine = machine.value
    resetPage()
  })
  frame.results.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const control = event.target.closest<HTMLButtonElement>(
      '[data-archive-action]',
    )
    if (!control) return
    if (
      ['repeat-workout', 'edit-setup'].includes(
        control.dataset['archiveAction'] ?? '',
      )
    ) {
      const workout = model.workouts.find(
        (item) => String(item.id) === control.dataset['value'],
      )
      if (!workout) return
      if (control.dataset['archiveAction'] === 'repeat-workout')
        handlers.repeatWorkout(workout)
      else
        editWorkoutSetup(root, workout, equipment, handlers.saveSetup, control)
    }
    if (control.dataset['archiveAction'] === 'more') {
      const nextIndex = state.historyShown ?? pageSizes.history
      state.historyShown = nextIndex + pageSizes.history
      refresh()
      const summary = [...frame.results.querySelectorAll('summary')]
      summary[
        summary.length > state.historyShown ? nextIndex + 1 : nextIndex
      ]?.focus()
    }
  })
  refresh()
  const target = [...frame.results.querySelectorAll('details')].find(
    (row) => row.dataset['archiveWorkout'] === String(state.historySession),
  )
  if (target) {
    state.historySession = null
    queueMicrotask(() => {
      if (!target.isConnected) return
      target.scrollIntoView?.({ block: 'nearest' })
      target.querySelector('summary')?.focus({ preventScroll: true })
    })
  }
}

function variationLoads(history: HistoryEntry[]) {
  const units = new Map<string, SessionMaxima>()
  for (const session of history) {
    if (!session.date) continue
    for (const { unit, weight } of session.sets.flatMap((set) => [
      set,
      ...(set.drops ?? []),
    ])) {
      if (!unit || weight === null || !Number.isFinite(weight) || weight < 0)
        continue
      const sessions: SessionMaxima = units.get(unit) ?? new Map()
      units.set(unit, sessions)
      const previous = sessions.get(session.workoutId)
      if (!previous || weight > previous.weight) {
        sessions.set(session.workoutId, {
          date: session.date,
          title: session.title,
          weight,
        })
      }
    }
  }
  return units
}

function variationEquipment(history: HistoryEntry[], equipment: Equipment) {
  const groups = new Map<string, EquipmentGroup>()
  for (const entry of history) {
    const machineId = entry.machineId || ''
    const gymId = entry.gymId || ''
    const key = JSON.stringify([machineId, machineId ? '' : gymId])
    if (!groups.has(key)) {
      groups.set(key, {
        label: equipmentLabel(equipment, machineId, gymId),
        machineId,
        gymId,
        entries: [],
      })
    }
    groups.get(key)?.entries.push(entry)
  }
  return groups
}

function variationChartPoints(
  sessions: SessionMaxima | undefined,
  unit: string,
) {
  if (!sessions) return ''
  const points = [...sessions.values()].slice(0, 8).reverse()
  const maximum = Math.max(...points.map(({ weight }) => weight))
  return points
    .map(({ date, title, weight }) => {
      const load = numberFormat.format(weight)
      const label = `${formatDate(date)} · ${title} · ${load} ${unit}`
      const height = maximum ? (weight / maximum) * 100 : 0
      return `<li class="variant-chart-point" title="${html(label)}">
      <span class="sr-only">${html(label)}</span>
      <span class="variant-chart-value" aria-hidden="true">${html(load)}</span>
      <span class="variant-chart-track" aria-hidden="true"><span class="variant-chart-bar" style="--bar-height:${height}%"></span></span>
      <time class="variant-chart-date" datetime="${html(date)}" aria-hidden="true">${html(formatDate(date, chartDateFormat))}</time>
    </li>`
    })
    .join('')
}

function variationChart(
  loads: ReturnType<typeof variationLoads>,
  unit: string | undefined,
) {
  if (!unit) return ''
  return `<section class="variant-chart" aria-labelledby="variant-chart-title">
    <div class="variant-chart-head">
      <div>
        <h4 id="variant-chart-title">Recent loads</h4>
        <p class="archive-muted">Maximum recorded load per session (<span data-chart-unit>${html(unit)}</span>)</p>
      </div>
      ${
        loads.size > 1
          ? `<label class="archive-control" for="variant-chart-unit">
        <span>Unit</span><select class="variant-chart-unit" id="variant-chart-unit">${[...loads.keys()].map((key) => `<option value="${html(key)}"${key === unit ? ' selected' : ''}>${html(key)}</option>`).join('')}</select>
      </label>`
          : ''
      }
    </div>
    <ol class="variant-chart-bars" role="list" aria-label="Sessions with recorded loads, oldest first">${variationChartPoints(loads.get(unit), unit)}</ol>
  </section>`
}

function variationMarkup(
  variant: Variant,
  model: TrainingModel,
  handlers: Partial<ArchiveHandlers>,
  {
    chart,
    equipment,
    history,
    equipmentControl,
    originals,
  }: {
    chart: string
    equipment: Equipment
    history: HistoryEntry[]
    equipmentControl: string
    originals: Variant[]
  },
) {
  const latestEntries = history.slice(0, 8)
  const hasOverride = Boolean(variant.isOverridden)
  const profiles = model.variantProfiles ?? {}
  const profile = Object.hasOwn(profiles, variant.id)
    ? profiles[variant.id]
    : null
  return `<div class="archive-variant-detail" id="archive-variation" tabindex="-1">
    <div class="archive-variation-actions">
      ${handlers.logVariation ? action('Use in workout', 'log', variant.id, 'archive-button archive-primary') : ''}
      ${handlers.editVariation ? action('Edit details', 'edit-variation', variant.id) : ''}
    </div>
    ${profile ? profileMarkup(profile) : ''}
    <details class="archive-family-editor" data-originals>
      <summary>${originals.length > 1 ? 'Original labels' : 'Original label'}</summary>
      <div class="archive-variant-entry-content">
        ${originals.length > 1 ? filterSelect({ id: 'archive-original', label: 'Choose a label to edit or log', value: variant.id, options: originals.map((item) => ({ value: item.id, label: item.name })) }) : `<p>${html(variant.name)}</p>`}
        <p class="archive-muted">${html(count(variant.workoutCount, 'workout'))} · ${html(count(variant.setCount, 'set'))}</p>
      </div>
      ${
        handlers.saveFamily
          ? `
      <form data-archive-family-form data-variant-id="${html(variant.id)}">
        <label class="archive-control" for="archive-new-family"><span>Movement for this label</span>
          <input id="archive-new-family" name="family" list="archive-family-names" value="${html(variant.familyName)}" maxlength="150" required>
        </label>
        <datalist id="archive-family-names">${model.families.map((family) => `<option value="${html(family.name)}"></option>`).join('')}</datalist>
        <div class="archive-actions"><button class="archive-button archive-primary" type="submit">Save movement</button>
        ${hasOverride ? action('Undo correction', 'restore', variant.id, 'archive-link') : ''}</div>
      </form>`
          : ''
      }
    </details>
    ${equipmentControl}${chart}
    <h4>Recent sessions</h4>
    <div class="archive-variant-history">
      ${
        latestEntries.length
          ? latestEntries
              .map(
                (entry) => `<details class="archive-variant-entry">
        <summary><span>${dateMarkup(entry.date)}</span> · <strong>${html(entry.title)}</strong> <span class="archive-muted">(${html(count(entry.sets.length, 'set'))})</span></summary>
        <div class="archive-variant-entry-content">
          <div class="archive-session-context">${pill(entry.machineId ? equipmentLabel(equipment, entry.machineId, entry.gymId) : equipment.gyms.get(entry.gymId)?.name)}${pill(purposeName(entry.purpose))}</div>
          ${setTable(entry.sets)}
          ${entry.note ? noteText(entry.note) : ''}
          ${entry.exerciseNote ? noteText(entry.exerciseNote) : ''}
          ${handlers.navigate ? action('Open workout', 'workout', entry.workoutId, 'archive-link', '↗') : ''}
        </div>
      </details>`,
              )
              .join('')
          : '<p class="archive-muted">No sessions logged for this rep range yet.</p>'
      }
    </div>
  </div>`
}

function renderLibrary(
  root: HTMLElement,
  model: TrainingModel,
  state: ArchiveViewState,
  handlers: ArchiveHandlers,
) {
  const equipment = archiveIndex(model)
  const groups = [
    ...new Set(model.variants.map((variant) => variant.muscleGroup)),
  ]
    .filter((group) => group && group !== 'None')
    .sort()
  const frame = archiveFrame(
    root,
    'library',
    state.libraryQuery,
    filterSelect({
      id: 'archive-group',
      label: 'Muscle group',
      all: 'All muscle groups',
      value: state.libraryGroup,
      options: groups,
    }),
    action(
      'New movement',
      'new-variation',
      '',
      'archive-button archive-primary',
    ),
  )
  const group = control(root, '#archive-group', HTMLSelectElement)
  root
    .querySelector('[data-archive-action="new-variation"]')
    ?.addEventListener('click', () => handlers.editVariation(null))

  function refresh() {
    const query = state.libraryQuery ?? ''
    const chosenVariant = model.variants.find(
      (variant) => variant.id === state.libraryVariant,
    )
    const filtered = model.families
      .map((family) => ({
        family,
        variants: family.variants.filter(
          (variant) =>
            (!group.value || variant.muscleGroup === group.value) &&
            matches(
              query,
              family.name,
              variant.name,
              variant.muscleGroup,
              variant.repTarget,
            ),
        ),
      }))
      .filter((entry) => entry.variants.length)
    const shown = Math.max(
      state.libraryShown ?? pageSizes.library,
      filtered.findIndex(
        (entry) =>
          entry.family.id === (chosenVariant?.familyId ?? state.libraryFamily),
      ) + 1,
    )
    const listed = filtered.slice(0, shown)
    const current =
      listed.find(
        (entry) =>
          entry.family.id === (chosenVariant?.familyId ?? state.libraryFamily),
      ) ?? listed[0]
    frame.count.textContent = count(filtered.length, 'movement')
    frame.reset.innerHTML =
      query || group.value
        ? action('Clear filters', 'reset', '', 'archive-link')
        : ''
    if (!current) {
      frame.results.innerHTML = empty(
        'No exercises found',
        model.variants.length
          ? 'Try a different name or select all muscle groups.'
          : 'Create a movement or import your workout history.',
      )
      return
    }
    const selected =
      current.family.variants.find(
        (variant) => variant.id === state.libraryVariant,
      ) ?? current.variants[0]
    // The range groups all original spellings. Keep a representative ID to
    // edit one label, while the chart includes every matching session.
    if (!selected) return
    const byRange = new Map<string, Variant[]>()
    for (const item of current.family.variants) {
      if (!byRange.has(item.repTarget)) byRange.set(item.repTarget, [])
      byRange.get(item.repTarget)?.push(item)
    }
    const ranges = [...byRange.keys()].sort((a, b) =>
      a.localeCompare(b, 'en', { numeric: true }),
    )
    const originals = byRange.get(selected.repTarget) ?? [selected]
    const allEntries = originals
      .flatMap((item) => item.history)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    const locationGroups = variationEquipment(allEntries, equipment)
    const chartKey = JSON.stringify([selected.familyId, selected.repTarget])

    state.libraryEquipment ??= new Map()
    const preferredEquipment = state.libraryEquipment.get(chartKey)
    const defaultEquipment =
      [...locationGroups].find(([, group]) => group.machineId)?.[0] ??
      locationGroups.keys().next().value
    const equipmentKey =
      preferredEquipment && locationGroups.has(preferredEquipment)
        ? preferredEquipment
        : defaultEquipment
    const selectedEquipment = locationGroups.get(equipmentKey ?? '')
    const history = selectedEquipment?.entries ?? []
    const equipmentControl =
      locationGroups.size > 1
        ? `<div class="archive-equipment-filter">${filterSelect({ id: 'archive-variant-equipment', label: 'Machine', value: equipmentKey, options: [...locationGroups].map(([value, item]) => ({ value, label: item.label })) })}<p class="archive-muted">Loads and recent sessions reflect this equipment.</p></div>`
        : selectedEquipment?.machineId || selectedEquipment?.gymId
          ? `<p class="archive-equipment-name">${html(selectedEquipment.label)}</p>`
          : ''
    const loads = variationLoads(history)
    state.libraryChartUnits ??= new Map()
    const preferredUnit = state.libraryChartUnits.get(chartKey)
    const chartUnit =
      preferredUnit && loads.has(preferredUnit)
        ? preferredUnit
        : loads.keys().next().value
    const movementScroll =
      frame.results.querySelector('.archive-families ul')?.scrollTop ?? 0
    frame.results.innerHTML = `<div class="archive-grid">
      <div class="archive-card archive-families">
        <h2>Movements</h2>
        <ul>${listed
          .map(
            ({ family }) => `<li>
          <button type="button" class="archive-family-row" data-archive-action="family" data-value="${html(family.id)}"${current.family.id === family.id ? ' aria-current="true"' : ''}>
            <span>${html(family.name)}</span><span class="archive-muted">${html(count(family.workoutCount, 'workout'))}</span>
          </button>
        </li>`,
          )
          .join('')}</ul>
        ${showMore(listed.length, filtered.length, 'movements')}
      </div>
      <section class="archive-card archive-detail" aria-labelledby="archive-family-name">
        <header class="archive-detail-header"><div>
          <h2 id="archive-family-name">${html(current.family.name)}</h2>
          <p class="archive-muted">${html(count(current.family.workoutCount, 'workout'))} · ${html(count(current.family.setCount, 'set'))}</p>
        </div>
          ${action('+ Add rep range', 'add-range', current.family.name, 'archive-link')}
        </header>
        ${filterSelect({
          id: 'archive-variant-select',
          label: 'Rep range',
          value: selected.repTarget,
          options: ranges.map((range) => ({
            value: range,
            label: range ? `${range} reps` : 'No target',
          })),
        })}
        ${variationMarkup(selected, model, handlers, { chart: variationChart(loads, chartUnit), equipment, history, equipmentControl, originals })}
      </section>
    </div>`
    const list = control(
      frame.results,
      '.archive-families ul',
      HTMLUListElement,
    )
    list.scrollTop = movementScroll
    const active = list.querySelector<HTMLElement>('[aria-current]')
    if (
      active &&
      (active.offsetTop - list.offsetTop < list.scrollTop ||
        active.offsetTop - list.offsetTop + active.offsetHeight >
          list.scrollTop + list.clientHeight)
    )
      list.scrollTop = active.offsetTop - list.offsetTop
    frame.results
      .querySelector('#archive-variant-select')
      ?.addEventListener('change', (event) => {
        if (!(event.target instanceof HTMLSelectElement)) return
        state.libraryVariant = byRange.get(event.target.value)?.[0]?.id ?? null
        refresh()
        frame.results
          .querySelector<HTMLElement>('#archive-variant-select')
          ?.focus()
      })
    frame.results
      .querySelector('#archive-original')
      ?.addEventListener('change', (event) => {
        if (!(event.target instanceof HTMLSelectElement)) return
        state.libraryVariant = event.target.value
        refresh()
        control(frame.results, '[data-originals]', HTMLDetailsElement).open =
          true
        frame.results.querySelector<HTMLElement>('#archive-original')?.focus()
      })
    frame.results
      .querySelector('#archive-variant-equipment')
      ?.addEventListener('change', (event) => {
        if (!(event.target instanceof HTMLSelectElement)) return
        state.libraryEquipment?.set(chartKey, event.target.value)
        refresh()
        frame.results
          .querySelector<HTMLElement>('#archive-variant-equipment')
          ?.focus()
      })
    frame.results
      .querySelector('#variant-chart-unit')
      ?.addEventListener('change', (event) => {
        if (!(event.target instanceof HTMLSelectElement)) return
        const unit = event.target.value
        state.libraryChartUnits?.set(chartKey, unit)
        control(frame.results, '[data-chart-unit]', HTMLElement).textContent =
          unit
        control(frame.results, '.variant-chart-bars', HTMLElement).innerHTML =
          variationChartPoints(loads.get(unit), unit)
      })
  }

  function resetPage() {
    state.libraryShown = pageSizes.library
    state.libraryFamily = null
    state.libraryVariant = null
    refresh()
  }

  bindSearch(frame, state, 'libraryQuery', resetPage, () => {
    group.value = ''
    state.libraryGroup = ''
  })
  group.addEventListener('change', () => {
    state.libraryGroup = group.value
    resetPage()
  })

  frame.results.addEventListener('submit', (event) => {
    if (!(event.target instanceof HTMLFormElement)) return
    const form = event.target.closest<HTMLFormElement>(
      '[data-archive-family-form]',
    )
    if (!form) return
    event.preventDefault()
    const input = control(form, '#archive-new-family', HTMLInputElement)
    if (!form.dataset['variantId']) return
    const name = input.value.trim()
    if (!name) {
      input.setCustomValidity('Enter a movement name.')
      input.reportValidity()
      return
    }
    const parsed = parseMovement(name)
    if (parsed.repTarget) {
      input.setCustomValidity(
        'Enter just the movement. The rep range stays with this label.',
      )
      input.reportValidity()
      return
    }
    state.libraryVariant = form.dataset['variantId']
    handlers.saveFamily(
      form.dataset['variantId'],
      model.families.find((item) => item.name === name)?.name ??
        parsed.familyName,
    )
  })

  frame.results.addEventListener('input', (event) => {
    if (
      event.target instanceof HTMLInputElement &&
      event.target.id === 'archive-new-family'
    )
      event.target.setCustomValidity('')
  })

  frame.results.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>(
      '[data-archive-action]',
    )
    if (!button) return
    const { archiveAction: type, value = '' } = button.dataset
    if (type === 'family') {
      state.libraryVariant = null
      state.libraryFamily = value
      refresh()
      if (matchMedia('(max-width: 1023px)').matches) {
        frame.results
          .querySelector('.archive-detail')
          ?.scrollIntoView({ block: 'start' })
        frame.results
          .querySelector<HTMLElement>('#archive-variant-select')
          ?.focus({ preventScroll: true })
      } else {
        frame.results
          .querySelector<HTMLElement>('[aria-current="true"]')
          ?.focus()
      }
    }
    if (type === 'more') {
      const nextIndex = frame.results.querySelectorAll(
        '.archive-family-row',
      ).length
      state.libraryShown = nextIndex + pageSizes.library
      refresh()
      frame.results
        .querySelectorAll<HTMLElement>('.archive-family-row')
        [nextIndex]?.focus()
    }
    if (type === 'restore') {
      state.libraryVariant = value
      handlers.saveFamily(value, null)
    }
    if (type === 'log') {
      const variant = model.variants.find((item) => item.id === value)
      if (variant) handlers.logVariation(variant)
    }
    if (type === 'add-range') handlers.editVariation(null, value)
    if (type === 'edit-variation') {
      const variant = model.variants.find((item) => item.id === value)
      if (variant) handlers.editVariation(variant)
    }
    if (type === 'workout') {
      state.historySession = value
      handlers.navigate('history')
    }
  })
  refresh()
}

function renderNotes(
  root: HTMLElement,
  model: TrainingModel,
  state: ArchiveViewState,
  handlers: ArchiveHandlers,
) {
  const index = archiveIndex(model)
  const frame = archiveFrame(
    root,
    'notes',
    state.notesQuery,
    filterSelect({
      id: 'archive-note-type',
      label: 'Note type',
      all: 'All notes',
      value: state.notesType,
      options: ['Workout', 'Exercise'],
    }),
  )
  const type = control(root, '#archive-note-type', HTMLSelectElement)
  const workouts = new Map(
    model.workouts.map((workout) => [String(workout.id), workout]),
  )

  function refresh() {
    const query = state.notesQuery ?? ''
    const notes = model.notes.filter((note) => {
      const workout = workouts.get(String(note.workoutId))
      return (
        (!type.value ||
          type.value === (note.exerciseName ? 'Exercise' : 'Workout')) &&
        matches(
          query,
          note.title,
          note.text,
          note.date,
          note.exerciseName,
          ...(workout?.exercises.flatMap((exercise) => [
            exercise.name,
            movementLabel(exercise, index),
          ]) ?? []),
        )
      )
    })
    const listed = notes.slice(0, state.notesShown ?? pageSizes.notes)
    frame.count.textContent = count(notes.length, 'note')
    frame.reset.innerHTML =
      query || type.value
        ? action('Clear filters', 'reset', '', 'archive-link')
        : ''
    frame.results.innerHTML = listed.length
      ? `<div class="archive-notes-list">${listed
          .map((note) => {
            const workout = workouts.get(String(note.workoutId))
            return `<article class="archive-card archive-note-card">
        <header><div>${dateMarkup(note.date)}${badge(workout?.source)}</div><h2>${html(note.exerciseName ? movementLabel(note, index) : note.title)}</h2>
          ${note.exerciseName ? `<p class="archive-muted">${html(note.title)}</p>` : ''}</header>
        ${noteText(note.text)}
        ${action('Open workout', 'workout', note.workoutId, 'archive-link', '↗')}
      </article>`
          })
          .join('')}</div>${showMore(listed.length, notes.length, 'notes')}`
      : empty(
          'No notes found',
          query || type.value
            ? 'Try a different word or clear your filters.'
            : 'Notes from imported and newly logged workouts appear here.',
        )
  }

  function update() {
    state.notesShown = pageSizes.notes
    refresh()
  }

  bindSearch(frame, state, 'notesQuery', update, () => {
    type.value = ''
    state.notesType = ''
  })
  type.addEventListener('change', () => {
    state.notesType = type.value
    update()
  })
  frame.results.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>(
      '[data-archive-action]',
    )
    if (!button) return
    if (button.dataset['archiveAction'] === 'more') {
      const nextIndex =
        frame.results.querySelectorAll('.archive-note-card').length
      state.notesShown = nextIndex + pageSizes.notes
      refresh()
      frame.results
        .querySelectorAll<HTMLElement>('.archive-note-card button')
        [nextIndex]?.focus()
    }
    if (button.dataset['archiveAction'] === 'workout') {
      state.historySession = button.dataset['value'] ?? null
      handlers.navigate('history')
    }
  })
  refresh()
}

export function renderArchiveView(
  root: HTMLElement,
  page: keyof typeof copy,
  model: TrainingModel,
  state: ArchiveViewState,
  handlers: ArchiveHandlers,
) {
  if (page === 'history') renderHistory(root, model, state, handlers)
  if (page === 'library') renderLibrary(root, model, state, handlers)
  if (page === 'notes') renderNotes(root, model, state, handlers)
}
