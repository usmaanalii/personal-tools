import './plans.css'
import { inferFamily, labelParts } from './data.js'
import { rangeOptions, rangePattern, resolveRange } from './ranges.js'

const purposes = {
  normal: 'Training',
  deload: 'Deload',
  '1rm': '1RM test',
  trial: 'Equipment trial',
  'one-off': 'One-off',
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
const entities = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '\r': '&#13;',
}
const maxWeeks = 52
const schedulePreviewSize = 8
let fallbackSequence = 0

function html(value) {
  return String(value ?? '').replace(
    /[&<>"'\r]/g,
    (character) => entities[character],
  )
}

function newId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `plan:${Date.now().toString(36)}-${++fallbackSequence}-${Math.random().toString(36).slice(2)}`
  )
}

function today() {
  const date = new Date()
  const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  return parts.map((part) => String(part).padStart(2, '0')).join('-')
}

function dateObject(date) {
  return new Date(`${date}T00:00:00Z`)
}

function isDate(value) {
  const date = dateObject(value)
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  )
}

function dateLabel(date) {
  if (!isDate(date)) return ''
  return `<time datetime="${html(date)}">${html(formatDate.format(dateObject(date)))}</time>`
}

function moveDate(date, days) {
  const result = dateObject(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

function option(value, label, selected) {
  return `<option value="${html(value)}"${String(selected) === String(value) ? ' selected' : ''}>${html(label)}</option>`
}

function options(items, selected) {
  return items.map(({ id, name }) => option(id, name, selected)).join('')
}

function purposeOptions(purpose) {
  return Object.entries(purposes)
    .map(([code, label]) => option(code, label, purpose))
    .join('')
}

function purposeLabel(purpose) {
  return Object.hasOwn(purposes, purpose) ? purposes[purpose] : purposes.normal
}

function field(label, control, classes = '') {
  return `<label class="archive-control ${classes}"><span>${label}</span>${control}</label>`
}

function button(label, action, id = '', primary = false) {
  return `<button type="button" class="archive-button${primary ? ' archive-primary' : ''}" data-plan-action="${action}" data-id="${html(id)}">${label}</button>`
}

function blankSet() {
  return { reps: null, weight: null, unit: 'kg', drops: [] }
}

function blankExercise() {
  return {
    id: newId(),
    variantId: '',
    name: '',
    note: '',
    machineId: '',
    sets: [blankSet()],
  }
}

function workoutTemplate(workout, defaultGymId) {
  return {
    id: newId(),
    title: workout?.title ?? '',
    gymId: workout?.gymId || defaultGymId,
    purpose: workout?.purpose ?? 'normal',
    note: workout?.note ?? '',
    exercises: workout?.exercises?.map((exercise) => ({
      id: newId(),
      variantId: exercise.variantId,
      name: exercise.name,
      movement: exercise.movement,
      repTarget: exercise.repTarget,
      familyName: exercise.familyName,
      machineId: exercise.machineId ?? '',
      note: exercise.note ?? '',
      sets: exercise.sets.map(({ reps, weight, unit, drops }) => ({
        reps,
        weight,
        unit,
        drops: drops?.map((drop) => ({ ...drop })) ?? [],
      })),
    })) ?? [blankExercise()],
  }
}

function loadFields(set, label) {
  return `    ${field('Reps', `<input aria-label="Reps for ${label}" data-set-reps type="number" min="0" step="1" inputmode="numeric" value="${html(set.reps)}">`)}
    ${field('Load', `<input aria-label="Load for ${label}" data-set-weight type="number" min="0" step="any" inputmode="decimal" value="${html(set.weight)}">`)}
    ${field('Unit', `<select aria-label="Unit for ${label}" data-set-unit>${option('kg', 'kg', set.unit || 'kg')}${option('lb', 'lb', set.unit)}</select>`)}
`
}

function readLoad(row) {
  const reps = row.querySelector('[data-set-reps]').value
  const weight = row.querySelector('[data-set-weight]').value
  return {
    reps: reps === '' ? null : Number(reps),
    weight: weight === '' ? null : Number(weight),
    unit: row.querySelector('[data-set-unit]').value,
  }
}

function templateSet(set, exerciseIndex, setIndex) {
  const label = `set ${setIndex + 1}`
  const key = `${exerciseIndex}:${setIndex}`
  const drops = (set.drops ?? []).map((drop, index) => {
    const dropLabel = `drop ${index + 1} of ${label}`
    return `<div class="plan-set plan-drop" data-template-drop>
      <strong>Drop ${index + 1}</strong>
      ${loadFields(drop, dropLabel)}
      ${button(`Remove drop <span class="sr-only">${index + 1} of ${label}</span>`, 'remove-drop', `${key}:${index}`)}
    </div>`
  })
  return `<div class="plan-set" data-template-set>
    <strong>Set ${setIndex + 1}</strong>
    ${loadFields(set, label)}
    ${button(`Remove <span class="sr-only">${label}</span>`, 'remove-set', key)}
    ${drops.join('')}
    <div class="plan-set-action">${button(`Add drop <span class="sr-only">to ${label}</span>`, 'add-drop', key)}</div>
  </div>`
}

function exerciseTarget(exercise, variants) {
  const known = variants.find((variant) => variant.id === exercise.variantId)
  return {
    movement:
      known?.familyName ||
      exercise.movement ||
      exercise.familyName ||
      (exercise.name ? inferFamily(exercise.name) : ''),
    repTarget:
      known?.repTarget ??
      exercise.repTarget ??
      labelParts(exercise.name).repTarget,
  }
}

function exerciseSummary(movement, repTarget, index) {
  return [
    movement || `Exercise ${index + 1}`,
    repTarget && `${repTarget} ${repTarget === '1' ? 'rep' : 'reps'}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

function templateExercise(exercise, index, open, machines, variants) {
  const { movement, repTarget } = exerciseTarget(exercise, variants)
  return `<details class="plan-exercise" data-template-exercise${open ? ' open' : ''}>
    <summary><span data-exercise-summary data-index="${index}">${html(exerciseSummary(movement, repTarget, index))}</span><span class="plan-meta">${exercise.sets.length} ${exercise.sets.length === 1 ? 'set' : 'sets'}</span></summary>
    <div class="plan-exercise-body">
      <div class="plan-form-row">
        ${field('Movement', `<input id="plan-exercise-${index}" data-exercise-name list="plan-movements" value="${html(movement)}" placeholder="Choose or add a movement" required maxlength="180" autocomplete="off">`)}
        ${field('Rep range', `<select data-exercise-range>${rangeOptions(variants, movement, repTarget)}</select>`)}
      </div>
      <div data-custom-row hidden>${field('Custom rep range', `<input data-exercise-custom pattern="${html(rangePattern)}" title="Enter a range such as 6-8" placeholder="e.g. 6-8" required disabled>`)}</div>
      ${machines.length ? field('Machine', `<select data-exercise-machine>${option('', 'Any equipment', exercise.machineId)}${options(machines, exercise.machineId)}</select>`, 'plan-machine-field') : ''}
      ${field('Exercise note', `<textarea data-exercise-note rows="2">${html(exercise.note)}</textarea>`)}
      <div class="plan-template-sets">${exercise.sets.map((set, setIndex) => templateSet(set, index, setIndex)).join('')}</div>
      <div class="plan-actions">${button('Add set', 'add-set', index)}${button('Remove exercise', 'remove-exercise', index)}</div>
    </div>
  </details>`
}

function selectedRange(element) {
  const value = element.querySelector('[data-exercise-range]').value
  return value === 'custom'
    ? element.querySelector('[data-exercise-custom]').value.trim()
    : value
}

function updateTarget(input, variants) {
  const card = input.closest('[data-template-exercise]')
  const name = card.querySelector('[data-exercise-name]')
  const range = card.querySelector('[data-exercise-range]')
  const custom = card.querySelector('[data-exercise-custom]')
  let movement = name.value.trim()
  if (input === name) {
    // A pasted historical label should populate both controls in one go.
    const target = resolveRange(variants, movement)
    movement = target.movement
    range.innerHTML = rangeOptions(variants, movement, target.repTarget)
  }
  custom.disabled = range.value !== 'custom'
  card.querySelector('[data-custom-row]').hidden = custom.disabled
  if (input === range && !custom.disabled) custom.focus()
  const summary = card.querySelector('[data-exercise-summary]')
  summary.textContent = exerciseSummary(
    movement,
    selectedRange(card),
    Number(summary.dataset.index),
  )
}

function buildDraftTemplate(form, snapshot, variants, machines) {
  const gymId = form.elements.gymId.value
  const exercises = [...form.querySelectorAll('[data-template-exercise]')].map(
    (element, index) => {
      const previous = snapshot.exercises[index]
      const inputName = element.querySelector('[data-exercise-name]').value
      const selected = resolveRange(
        variants,
        inputName.trim(),
        selectedRange(element),
        previous.name,
      )
      const selectedMachineId = element.querySelector(
        '[data-exercise-machine]',
      )?.value
      return {
        id: previous.id,
        ...selected,
        machineId: machines.some(
          (machine) =>
            machine.gymId === gymId && machine.id === selectedMachineId,
        )
          ? selectedMachineId
          : '',
        note: element.querySelector('[data-exercise-note]').value,
        sets: [...element.querySelectorAll('[data-template-set]')].map(
          (set, setIndex) => ({
            number: setIndex + 1,
            ...readLoad(set),
            drops: [...set.querySelectorAll('[data-template-drop]')].map(
              readLoad,
            ),
          }),
        ),
      }
    },
  )
  return {
    id: snapshot.id,
    title: form.elements.title.value.trim(),
    purpose: form.elements.purpose.value,
    gymId,
    note: form.elements.note.value,
    exercises,
  }
}

function templateEditor(draft, openExercises, model, gyms, machines) {
  const gymMachines = machines.filter(
    (machine) => machine.gymId === draft.gymId,
  )
  return `<form class="plan-form" data-plan-form="template">
    ${field('Template name', `<input id="plan-editor-title" required name="title" value="${html(draft.title)}" maxlength="120">`)}
    <div class="plan-form-row">
      ${field('Gym', `<select name="gymId">${option('', 'Any gym', draft.gymId)}${options(gyms, draft.gymId)}</select>`)}
      ${field('Default purpose', `<select name="purpose">${purposeOptions(draft.purpose)}</select>`)}
    </div>
    ${field('Workout note', `<textarea name="note" rows="2">${html(draft.note)}</textarea>`)}
    <datalist id="plan-movements">${[...new Set(model.variants.map((variant) => variant.familyName))].map((name) => `<option value="${html(name)}"></option>`).join('')}</datalist>
    <div class="plan-stack">${draft.exercises.map((exercise, index) => templateExercise(exercise, index, openExercises.has(exercise.id), gymMachines, model.variants)).join('')}</div>
    <div class="plan-actions">${button('Add exercise', 'add-exercise')}</div>
    <p class="plan-error" data-plan-error role="alert" hidden></p>
    <div class="plan-actions"><button class="archive-button archive-primary" type="submit">Save template</button>${button('Cancel', 'cancel')}</div>
  </form>`
}

function historyOptions(workouts, query) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/)
  return workouts
    .filter((workout) => {
      const name = `${workout.title} ${workout.date}`.toLocaleLowerCase()
      return (
        workout.exercises.length && words.every((word) => name.includes(word))
      )
    })
    .slice(0, 24)
    .map((workout) => option(workout.id, `${workout.title} · ${workout.date}`))
    .join('')
}

function sourcePicker(model) {
  return `<div class="plan-form">
    ${field('Search workout history', '<input id="plan-history-query" type="search" placeholder="Workout name or YYYY-MM-DD" autocomplete="off">')}
    ${field('Workout', `<select id="plan-history-workout">${historyOptions(model.workouts, '') || option('', 'No matching workouts')}</select>`)}
    <div class="plan-actions">${button('Copy workout', 'copy-workout', '', true)}${button('Cancel', 'cancel')}</div>
  </div>`
}

function slotsMarkup(draft, templates) {
  return draft.slots
    .map(
      (slot, index) => `<div class="plan-slot" data-plan-slot>
    ${field('Day', `<select data-slot-day>${weekdays.map((day, value) => option(value, day, slot.day)).join('')}</select>`)}
    ${field(
      'Template',
      `<select data-slot-template required>${options(
        templates.map(({ id, title }) => ({ id, name: title })),
        slot.templateId,
      )}</select>`,
    )}
    ${button(`Remove <span class="sr-only">session ${index + 1}</span>`, 'remove-slot', index)}
  </div>`,
    )
    .join('')
}

function deloadChoices(weeks, chosen) {
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > maxWeeks) return ''
  return Array.from({ length: weeks }, (_, index) => {
    const week = index + 1
    return `<label class="plan-chip"><input type="checkbox" data-deload-week value="${week}"${chosen.includes(week) ? ' checked' : ''}> Week ${week}</label>`
  }).join('')
}

function blockEditor(draft, templates) {
  return `<form class="plan-form" data-plan-form="block">
    ${field('Block name', `<input id="plan-editor-title" name="title" value="${html(draft.title)}" placeholder="e.g. 5-week strength block" maxlength="120" required>`)}
    <div class="plan-form-row">
      ${field('Start date', `<input type="date" name="startDate" value="${html(draft.startDate)}" required>`)}
      ${field('Weeks', `<input type="number" name="weeks" value="${html(draft.weeks)}" min="1" max="${maxWeeks}" step="1" inputmode="numeric" required>`)}
    </div>
    <fieldset class="plan-fieldset">
      <legend>Weekly workouts</legend>
      <p class="plan-meta">The first week starts on your chosen date. Add a template for each training day.</p>
      <div class="plan-stack">${slotsMarkup(draft, templates)}</div>
      <div class="plan-actions">${button('Add training day', 'add-slot')}</div>
    </fieldset>
    <fieldset class="plan-fieldset">
      <legend>Deload weeks</legend>
      <div class="plan-chips" data-deload-choices>${deloadChoices(draft.weeks, draft.deloadWeeks)}</div>
    </fieldset>
    <div class="plan-preview" data-plan-preview></div>
    <p class="plan-error" data-plan-error role="alert" hidden></p>
    <div class="plan-actions"><button class="archive-button archive-primary" type="submit">Schedule block</button>${button('Cancel', 'cancel')}</div>
  </form>`
}

function readBlock(form) {
  return {
    title: form.elements.title.value.trim(),
    startDate: form.elements.startDate.value,
    weeks: Number(form.elements.weeks.value),
    slots: [...form.querySelectorAll('[data-plan-slot]')].map((slot) => ({
      day: Number(slot.querySelector('[data-slot-day]').value),
      templateId: slot.querySelector('[data-slot-template]').value,
    })),
    deloadWeeks: [...form.querySelectorAll('[data-deload-week]:checked')].map(
      (checkbox) => Number(checkbox.value),
    ),
  }
}

function scheduleSessions(draft, templates) {
  if (
    !isDate(draft.startDate) ||
    !Number.isInteger(draft.weeks) ||
    draft.weeks < 1 ||
    draft.weeks > maxWeeks ||
    !isDate(moveDate(draft.startDate, draft.weeks * 7 - 1))
  )
    return []
  const firstDay = dateObject(draft.startDate).getUTCDay()
  const templateIndex = new Map(
    templates.map((template) => [template.id, template]),
  )
  const slots = draft.slots
    .map((slot) => ({
      template: templateIndex.get(slot.templateId),
      offset: (slot.day - firstDay + 7) % 7,
    }))
    .filter((slot) => slot.template)
    .sort((a, b) => a.offset - b.offset)
  return Array.from({ length: draft.weeks }, (_, weekIndex) =>
    slots.map(({ template, offset }) => ({
      date: moveDate(draft.startDate, weekIndex * 7 + offset),
      templateId: template.id,
      title: template.title,
      purpose: draft.deloadWeeks.includes(weekIndex + 1)
        ? 'deload'
        : template.purpose || 'normal',
      status: 'planned',
    })),
  ).flat()
}

function schedulePreview(element, sessions) {
  element.innerHTML = `<h3>Schedule preview</h3>
    <p class="plan-meta">${sessions.length} planned ${sessions.length === 1 ? 'session' : 'sessions'}${sessions.length > schedulePreviewSize ? ` · first ${schedulePreviewSize} shown` : ''}</p>
    <ul>${sessions
      .slice(0, schedulePreviewSize)
      .map(
        (session) =>
          `<li>${dateLabel(session.date)}<span>${html(session.title)}</span><span class="plan-purpose">${html(purposeLabel(session.purpose))}</span></li>`,
      )
      .join('')}</ul>`
}

function singleEditor(session, templates, editing) {
  const templateOptions = templates.map(({ id, title }) => ({
    id,
    name: title,
  }))
  return `<form class="plan-form" data-plan-form="session">
    ${field('Session name', `<input id="plan-editor-title" name="title" value="${html(session.title)}" placeholder="e.g. New cable setup" required maxlength="120">`)}
    ${field('Template', `<select name="templateId">${option('', 'Start with a blank workout', session.templateId)}${options(templateOptions, session.templateId)}</select>`)}
    <div class="plan-form-row">
      ${field('Date', `<input type="date" name="date" value="${html(session.date)}" required>`)}
      ${field('Purpose', `<select name="purpose">${purposeOptions(session.purpose)}</select>`)}
    </div>
    <p class="plan-error" data-plan-error role="alert" hidden></p>
    <div class="plan-actions"><button class="archive-button archive-primary" type="submit">${editing ? 'Save changes' : 'Schedule session'}</button>${button('Cancel', 'cancel')}</div>
  </form>`
}

function sessionMarkup(session, hasWorkoutLink) {
  const completed = session.status === 'completed'
  const state = completed
    ? 'Completed'
    : session.date < today()
      ? 'Overdue'
      : 'Planned'
  return `<li class="plan-session">
    <div class="plan-session-info">
      ${dateLabel(session.date)}
      <h3>${html(session.title)}</h3>
      <div class="plan-tags"><span class="plan-purpose" data-purpose="${html(session.purpose)}">${html(purposeLabel(session.purpose))}</span><span class="plan-status${completed ? ' plan-status-complete' : ''}">${state}</span></div>
    </div>
    <div class="plan-actions">${
      completed
        ? hasWorkoutLink && session.workoutId
          ? button('View workout', 'view-workout', session.workoutId)
          : ''
        : button('Log session', 'launch-session', session.id, true) +
          button('Edit', 'edit-session', session.id)
    }</div>
  </li>`
}

function blockMarkup(block, open, hasWorkoutLink) {
  const completed = block.sessions.filter(
    (session) => session.status === 'completed',
  ).length
  const sessions = [...block.sessions].sort((a, b) =>
    a.date.localeCompare(b.date),
  )
  return `<details class="plan-block"${open ? ' open' : ''}>
    <summary><span>${html(block.title)}</span><span class="plan-meta">${completed} of ${sessions.length} completed</span></summary>
    <ul>${sessions.map((session) => sessionMarkup(session, hasWorkoutLink)).join('')}</ul>
  </details>`
}

function panel(title, contents, extras = '') {
  return `<section class="archive-card plan-panel"><header><h2>${title}</h2>${extras}</header>${contents}</section>`
}

function sortScheduled(a, b) {
  return a.date.localeCompare(b.date)
}

export function renderPlans(
  root,
  {
    model,
    planState = { templates: [], blocks: [] },
    savePlans,
    launchPlannedSession,
    openWorkout,
    gyms = [],
    machines = [],
    notify = () => {},
  },
) {
  let { templates = [], blocks = [] } = planState
  let editor = null
  let draft
  let editingSession
  let openEditorExercises = new Set()
  let saving = false
  const defaultGymId = gyms.length === 1 ? gyms[0].id : ''
  const gymIds = new Set(gyms.map((gym) => gym.id))
  const machineById = new Map(machines.map((machine) => [machine.id, machine]))
  root.innerHTML = `<section class="plan-shell" aria-labelledby="plans-title"></section>`
  const shell = root.querySelector('.plan-shell')

  function templateWithEquipment(template) {
    if (!template) return template
    const assignedGyms = new Set(
      template.exercises
        .map((exercise) => machineById.get(exercise.machineId)?.gymId)
        .filter((id) => gymIds.has(id)),
    )
    const gymId = gymIds.has(template.gymId)
      ? template.gymId
      : assignedGyms.size === 1
        ? [...assignedGyms][0]
        : ''
    return {
      ...template,
      gymId,
      exercises: template.exercises.map((exercise) =>
        gymId && machineById.get(exercise.machineId)?.gymId === gymId
          ? exercise
          : { ...exercise, machineId: '' },
      ),
    }
  }

  function findSession(id) {
    for (const block of blocks) {
      const session = block.sessions.find((item) => item.id === id)
      if (session) return { block, session }
    }
    return null
  }

  function draw(focus, openedBlock) {
    let editorPanel = ''
    if (editor === 'history')
      editorPanel = panel('Copy from history', sourcePicker(model))
    if (editor === 'template')
      editorPanel = panel(
        'Workout template',
        templateEditor(draft, openEditorExercises, model, gyms, machines),
      )
    if (editor === 'block')
      editorPanel = panel('Schedule a block', blockEditor(draft, templates))
    if (editor === 'session')
      editorPanel = panel(
        editingSession ? 'Edit planned session' : 'Schedule a session',
        singleEditor(draft, templates, editingSession),
      )
    const pending = blocks
      .flatMap((block) => block.sessions)
      .filter((session) => session.status !== 'completed')
    const now = today()
    const upcoming = pending
      .filter((session) => session.date >= now)
      .sort(sortScheduled)
    const overdue = pending
      .filter((session) => session.date < now)
      .sort((a, b) => sortScheduled(b, a))
    const shown = [...upcoming, ...overdue].slice(0, 6)
    const templateRows = templates
      .map(
        (template) => `<li class="plan-template">
      <div><h3>${html(template.title)}</h3><p class="plan-meta">${template.exercises.length} ${template.exercises.length === 1 ? 'exercise' : 'exercises'}</p></div>
      <div class="plan-actions">${button('Log now', 'launch-template', template.id)}${button('Edit', 'edit-template', template.id)}</div>
    </li>`,
      )
      .join('')
    shell.innerHTML = `<header class="view-head">
      <div><h1 id="plans-title" tabindex="-1">Workout plans</h1><p>Save your workouts as templates and schedule when to train.</p></div>
      <div class="plan-actions">${button('Schedule a session', 'new-session')}${button('Schedule a block', 'new-block', '', true)}</div>
    </header>
    ${editorPanel}
    <div class="plan-columns">
      <div class="plan-stack">
        ${panel(
          'Next sessions',
          shown.length
            ? `<ul>${shown.map((session) => sessionMarkup(session, Boolean(openWorkout))).join('')}</ul>`
            : '<p class="plan-meta">No sessions waiting to be logged.</p>',
        )}
        ${panel(
          'Scheduled plans',
          blocks.length
            ? `<div class="plan-stack">${blocks.map((block) => blockMarkup(block, block.id === openedBlock, Boolean(openWorkout))).join('')}</div>`
            : '<p class="plan-meta">Scheduled blocks and individual sessions appear here.</p>',
        )}
      </div>
      ${panel(
        'Workout templates',
        `<div class="plan-actions">${button('New template', 'new-template')}${button('From history', 'copy-history')}</div>
        ${templateRows ? `<ul>${templateRows}</ul>` : '<p class="plan-meta">Create a blank template or copy a workout you have already logged.</p>'}`,
      )}
    </div>`
    if (editor === 'block')
      updatePreview(shell.querySelector('[data-plan-form]'))
    if (focus) shell.querySelector(focus)?.focus()
  }

  function showError(message) {
    const error = shell.querySelector('[data-plan-error]')
    if (!error) {
      notify(message)
      return
    }
    error.textContent = message
    error.hidden = false
  }

  function resetEditor() {
    editor = null
    draft = null
    editingSession = null
  }

  function startTemplate(template) {
    editor = 'template'
    draft = templateWithEquipment(template)
    openEditorExercises = new Set(
      template.exercises.slice(0, 1).map((exercise) => exercise.id),
    )
    draw('#plan-editor-title')
  }

  function captureTemplate(removedIndex = -1) {
    const form = shell.querySelector('[data-plan-form="template"]')
    const cards = form.querySelectorAll('[data-template-exercise]')
    // Don't turn a partially entered custom range into part of the movement
    // when adding another set or changing equipment redraws the editor.
    for (const [index, card] of cards.entries()) {
      if (
        index !== removedIndex &&
        !card.querySelector('[data-exercise-custom]').reportValidity()
      )
        return false
    }
    openEditorExercises = new Set(
      draft.exercises
        .filter((_, index) => cards[index].open)
        .map((exercise) => exercise.id),
    )
    draft = buildDraftTemplate(form, draft, model.variants, machines)
    return true
  }

  function startBlock() {
    if (!templates.length) {
      notify('Save a workout template before scheduling a block.')
      shell.querySelector('[data-plan-action="new-template"]')?.focus()
      return
    }
    editor = 'block'
    draft = {
      title: '',
      startDate: today(),
      weeks: 4,
      deloadWeeks: [],
      slots: [
        { day: dateObject(today()).getUTCDay(), templateId: templates[0].id },
      ],
    }
    draw('#plan-editor-title')
  }

  function startSession(found) {
    editor = 'session'
    editingSession = found
    draft = found
      ? { ...found.session }
      : { date: today(), templateId: '', title: '', purpose: 'one-off' }
    draw('#plan-editor-title')
  }

  function updatePreview(form) {
    schedulePreview(
      form.querySelector('[data-plan-preview]'),
      scheduleSessions(readBlock(form), templates),
    )
  }

  async function commit(next, success, openedBlock) {
    if (saving) return
    saving = true
    const submit = shell.querySelector('[type="submit"]')
    if (submit) submit.disabled = true
    try {
      await savePlans(next)
      templates = next.templates
      blocks = next.blocks
      resetEditor()
      draw('#plans-title', openedBlock)
      notify(success)
    } catch {
      showError('Changes could not be saved. Try again.')
    } finally {
      saving = false
      if (submit) submit.disabled = false
    }
  }

  shell.addEventListener('click', (event) => {
    const control = event.target.closest('[data-plan-action]')
    if (!control || saving) return
    const { planAction: action, id } = control.dataset
    if (action === 'new-template')
      startTemplate(workoutTemplate(null, defaultGymId))
    if (action === 'edit-template') {
      const template = templates.find((item) => item.id === id)
      if (template) startTemplate(template)
    }
    if (action === 'copy-history') {
      editor = 'history'
      draw('#plan-history-query')
    }
    if (action === 'copy-workout') {
      const source = model.workouts.find(
        (workout) =>
          String(workout.id) ===
          shell.querySelector('#plan-history-workout').value,
      )
      if (source) startTemplate(workoutTemplate(source, defaultGymId))
      else showError('Choose a workout to copy.')
    }
    if (action === 'new-block') startBlock()
    if (action === 'new-session') startSession(null)
    if (action === 'edit-session') {
      const found = findSession(id)
      if (found) startSession(found)
    }
    if (action === 'cancel') {
      const focus = {
        history: 'copy-history',
        template: 'new-template',
        block: 'new-block',
        session: 'new-session',
      }[editor]
      resetEditor()
      draw(`[data-plan-action="${focus}"]`)
    }
    if (action === 'launch-template') {
      const template = templates.find((item) => item.id === id)
      if (template)
        launchPlannedSession(
          {
            id: '',
            date: today(),
            title: template.title,
            purpose: template.purpose,
          },
          templateWithEquipment(template),
        )
    }
    if (action === 'launch-session') {
      const found = findSession(id)
      if (found && found.session.status !== 'completed') {
        const template = templates.find(
          (item) => item.id === found.session.templateId,
        )
        launchPlannedSession(found.session, templateWithEquipment(template))
      }
    }
    if (action === 'view-workout') openWorkout(id)

    if (
      [
        'add-exercise',
        'remove-exercise',
        'add-set',
        'remove-set',
        'add-drop',
        'remove-drop',
      ].includes(action)
    ) {
      if (!captureTemplate(action === 'remove-exercise' ? Number(id) : -1))
        return
      if (action === 'add-exercise') {
        const exercise = blankExercise()
        draft.exercises.push(exercise)
        openEditorExercises.add(exercise.id)
        draw(`#plan-exercise-${draft.exercises.length - 1}`)
      }
      if (action === 'remove-exercise') {
        draft.exercises.splice(Number(id), 1)
        draw('[data-plan-action="add-exercise"]')
      }
      if (action === 'add-set') {
        const sets = draft.exercises[Number(id)].sets
        sets.push({ ...blankSet(), unit: sets.at(-1)?.unit ?? 'kg' })
        draw(`[data-plan-action="add-set"][data-id="${Number(id)}"]`)
      }
      if (action === 'add-drop' || action === 'remove-drop') {
        const [exerciseIndex, setIndex, dropIndex] = id.split(':').map(Number)
        const parent = draft.exercises[exerciseIndex].sets[setIndex]
        if (action === 'add-drop') {
          parent.drops.push({
            reps: null,
            weight: null,
            unit: parent.drops.at(-1)?.unit || parent.unit,
          })
        } else {
          parent.drops.splice(dropIndex, 1)
        }
        draw(
          `[data-plan-action="add-drop"][data-id="${exerciseIndex}:${setIndex}"]`,
        )
      }
      if (action === 'remove-set') {
        const [exerciseIndex, setIndex] = id.split(':').map(Number)
        draft.exercises[exerciseIndex].sets.splice(setIndex, 1)
        draw(`[data-plan-action="add-set"][data-id="${exerciseIndex}"]`)
      }
    }

    if (action === 'add-slot' || action === 'remove-slot') {
      draft = readBlock(shell.querySelector('[data-plan-form="block"]'))
      if (action === 'add-slot') {
        const day =
          (draft.slots.at(-1)?.day ?? dateObject(today()).getUTCDay()) + 1
        draft.slots.push({ day: day % 7, templateId: templates[0].id })
      } else draft.slots.splice(Number(id), 1)
      draw('[data-plan-action="add-slot"]')
    }
  })

  shell.addEventListener('input', (event) => {
    if (
      event.target.matches(
        '[data-exercise-name], [data-exercise-range], [data-exercise-custom]',
      )
    ) {
      updateTarget(event.target, model.variants)
    }
    if (event.target.id === 'plan-history-query') {
      shell.querySelector('#plan-history-workout').innerHTML =
        historyOptions(model.workouts, event.target.value) ||
        option('', 'No matching workouts')
    }
  })

  shell.addEventListener('change', (event) => {
    const form = event.target.form
    if (!form) return
    if (event.target.matches('[data-exercise-name]')) {
      event.target.value = resolveRange(
        model.variants,
        event.target.value.trim(),
      ).movement
    }
    if (form.dataset.planForm === 'block') {
      if (event.target.name === 'weeks') {
        const snapshot = readBlock(form)
        form.querySelector('[data-deload-choices]').innerHTML = deloadChoices(
          snapshot.weeks,
          snapshot.deloadWeeks,
        )
      }
      updatePreview(form)
    }
    if (form.dataset.planForm === 'template' && event.target.name === 'gymId') {
      if (!captureTemplate()) {
        event.target.value = draft.gymId
        return
      }
      draw('[name="gymId"]')
    }
    if (
      form.dataset.planForm === 'session' &&
      event.target.name === 'templateId'
    ) {
      const template = templates.find((item) => item.id === event.target.value)
      if (!form.elements.title.value.trim() && template)
        form.elements.title.value = template.title
    }
  })

  shell.addEventListener(
    'invalid',
    (event) => {
      const exercise = event.target.closest('[data-template-exercise]')
      if (exercise) exercise.open = true
    },
    true,
  )

  shell.addEventListener('submit', (event) => {
    event.preventDefault()
    if (saving) return
    const form = event.target
    if (form.dataset.planForm === 'template') {
      if (!captureTemplate()) return
      if (
        !draft.title ||
        !draft.exercises.length ||
        draft.exercises.some((exercise) => !exercise.name)
      ) {
        showError('Enter a template name and name each exercise.')
        return
      }
      const next = templates.some((template) => template.id === draft.id)
        ? templates.map((template) =>
            template.id === draft.id ? draft : template,
          )
        : [draft, ...templates]
      commit({ templates: next, blocks }, 'Workout template saved.')
    }
    if (form.dataset.planForm === 'block') {
      const block = readBlock(form)
      const slots = new Set(
        block.slots.map((slot) => `${slot.day}:${slot.templateId}`),
      )
      const sessions = scheduleSessions(block, templates)
      if (
        !block.title ||
        !sessions.length ||
        slots.size !== block.slots.length
      ) {
        showError(
          'Enter a block name and add a valid schedule. Each template can appear once per day.',
        )
        return
      }
      const newBlock = {
        id: newId(),
        title: block.title,
        startDate: block.startDate,
        weeks: block.weeks,
        deloadWeeks: block.deloadWeeks,
        sessions: sessions.map((session) => ({ ...session, id: newId() })),
      }
      commit(
        { templates, blocks: [newBlock, ...blocks] },
        'Training block scheduled.',
        newBlock.id,
      )
    }
    if (form.dataset.planForm === 'session') {
      const title = form.elements.title.value.trim()
      const date = form.elements.date.value
      if (!title || !isDate(date)) {
        showError('Enter a session name and date.')
        return
      }
      const session = {
        id: editingSession?.session.id ?? newId(),
        title,
        date,
        status: 'planned',
        templateId: form.elements.templateId.value,
        purpose: form.elements.purpose.value,
      }
      if (editingSession) {
        const id = editingSession.block.id
        const updated = blocks.map((block) => {
          if (block.id !== id) return block
          return {
            ...block,
            title: block.kind === 'single' ? session.title : block.title,
            startDate: block.kind === 'single' ? session.date : block.startDate,
            sessions: block.sessions.map((previous) =>
              previous.id === session.id ? session : previous,
            ),
          }
        })
        commit({ templates, blocks: updated }, 'Planned session updated.', id)
        return
      }
      const block = {
        id: newId(),
        kind: 'single',
        title,
        startDate: date,
        weeks: 1,
        deloadWeeks: [],
        sessions: [session],
      }
      commit(
        { templates, blocks: [block, ...blocks] },
        'Session scheduled.',
        block.id,
      )
    }
  })

  draw()
}
