import { icon } from './icons.js'
import { profileMarkup } from './variations.js'

const draftKey = 'workset.workout-draft.v1'
const purposeNames = {
  normal: 'Normal',
  deload: 'Deload',
  '1rm': '1RM test',
  trial: 'Equipment trial',
  'one-off': 'One-off',
}
const units = ['kg', 'lb']
let memoryDraft
let draftSequence = 0

function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character],
  )
}

function today(now = new Date()) {
  const pad = (part) => String(part).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function newId(prefix) {
  const id =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${++draftSequence}`
  return `${prefix}:${id}`
}

function text(value, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function draftSet(record = {}, defaultUnit = 'kg') {
  const fallback = units.includes(defaultUnit) ? defaultUnit : 'kg'
  const unit = units.includes(record.unit) ? record.unit : fallback
  return {
    reps: record.reps == null ? '' : String(record.reps),
    weight: record.weight == null ? '' : String(record.weight),
    unit,
    unitEdited: record.unitEdited ?? units.includes(record.unit),
  }
}

function draftExercise(record = {}) {
  const sets = Array.isArray(record.sets) ? record.sets : []
  return {
    name: text(record.name, text(record.variantId)),
    machineId: text(record.machineId),
    fromPlan: Boolean(record.fromPlan),
    folded: Boolean(record.folded),
    familyName: text(record.familyName),
    creating: Boolean(record.creating || record.familyName),
    note: text(record.note),
    sets: (sets.length ? sets : [{}]).map((set) => ({
      ...draftSet(set),
      drops: Array.isArray(set.drops)
        ? set.drops.map((drop) => draftSet(drop, set.unit))
        : [],
    })),
  }
}

function makeDraft(record, defaultGym) {
  const data = record && typeof record === 'object' ? record : {}
  const exercises =
    Array.isArray(data.exercises) && data.exercises.length
      ? data.exercises
      : [{}]
  return {
    id: text(data.id) || newId('local'),
    title: text(data.title),
    date: text(data.date, today()),
    gymId: text(data.gymId, defaultGym),
    purpose: Object.hasOwn(purposeNames, data.purpose)
      ? data.purpose
      : 'normal',
    plannedSessionId: text(data.plannedSessionId),
    note: text(data.note),
    exercises: exercises.map(draftExercise),
  }
}

function readDraft(defaultGym) {
  if (memoryDraft) return makeDraft(memoryDraft, defaultGym)
  try {
    return makeDraft(JSON.parse(localStorage.getItem(draftKey)), defaultGym)
  } catch {
    return makeDraft(null, defaultGym)
  }
}

function keepDraft(draft) {
  memoryDraft = structuredClone(draft)
  try {
    localStorage.setItem(draftKey, JSON.stringify(draft))
    return 'Draft saved on this device'
  } catch {
    return 'Draft kept while this tab is open'
  }
}

export function discardDraft() {
  memoryDraft = undefined
  try {
    localStorage.removeItem(draftKey)
  } catch {
    // This browser may only support in-memory drafts.
  }
}

function clearDraft(id) {
  if (memoryDraft?.id === id) memoryDraft = undefined
  try {
    if (JSON.parse(localStorage.getItem(draftKey))?.id === id)
      localStorage.removeItem(draftKey)
  } catch {
    // Saving can succeed when draft storage becomes unavailable.
  }
}

function hasLoad(set) {
  return set.reps !== '' || set.weight !== ''
}

function hasSetValues(set) {
  return hasLoad(set) || set.drops.some(hasLoad)
}

function useExercise(exercise) {
  return Boolean(
    exercise.name.trim() ||
      exercise.note.trim() ||
      exercise.sets.some(hasSetValues),
  )
}

function hasDraft(draft) {
  return Boolean(
    draft.title ||
      draft.note ||
      draft.plannedSessionId ||
      draft.purpose !== 'normal' ||
      draft.exercises.some(useExercise),
  )
}

function displayDate(date) {
  if (!date) return ''
  const parsed = new Date(`${date}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return parsed.toLocaleDateString('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function safePhoto(photo) {
  return /^data:image\/(?:png|jpe?g|webp|avif|gif);base64,[A-Za-z0-9+/=]+$/i.test(
    photo ?? '',
  )
    ? photo
    : ''
}

function option(value, label, current) {
  return `<option value="${escapeHtml(value)}"${value === current ? ' selected' : ''}>${escapeHtml(label)}</option>`
}

function setDescription(set) {
  return (
    [
      set.reps == null ? '' : `${set.reps} reps`,
      set.weight == null ? '' : `${set.weight} ${set.unit ?? ''}`.trim(),
    ]
      .filter(Boolean)
      .join(' · ') || 'Set recorded'
  )
}

export function renderLog(container, options = {}) {
  const {
    variants = [],
    variantProfiles = {},
    gyms = [],
    machines = [],
    families = [],
    lastGymId = '',
    saveWorkout,
    saveTemplate,
    initialExercise,
    prefill,
    navigate,
  } = options
  const variantById = new Map(variants.map((variant) => [variant.id, variant]))
  const gymById = new Map(gyms.map((gym) => [gym.id, gym]))
  const machineById = new Map(machines.map((machine) => [machine.id, machine]))
  const defaultGym = gymById.has(lastGymId)
    ? lastGymId
    : gyms.length === 1
      ? gyms[0].id
      : ''
  const searchIndex = variants.map((variant) => ({
    variant,
    name: variant.name.toLowerCase(),
  }))
  const recentVariants = [...variants].sort((first, second) =>
    (second.mostRecentDate || '').localeCompare(first.mostRecentDate || ''),
  )
  const familyNames = [...new Set(families.map((family) => family.name))].sort()
  let draft = readDraft(defaultGym)
  if (!hasDraft(draft) && !draft.gymId && gyms.length === 1)
    draft.gymId = defaultGym
  let confirmPrefill = false
  let sending = false

  if (prefill) {
    if (
      prefill.plannedSessionId &&
      prefill.plannedSessionId === draft.plannedSessionId
    ) {
      // Reopening the same plan resumes entered sets.
    } else if (hasDraft(draft)) {
      confirmPrefill = true
    } else {
      draft = makeDraft(prefill, defaultGym)
      keepDraft(draft)
    }
  }

  function exactName(name) {
    return variantById.has(name) ? name : name.trim()
  }

  function lastEntry(exercise) {
    const history = variantById.get(exactName(exercise.name))?.history ?? []
    const machineId = exercise.machineId || ''
    let sameGym
    let legacy
    for (const entry of history) {
      if (
        !entry.date ||
        (draft.date && entry.date > draft.date) ||
        (entry.machineId || '') !== machineId
      )
        continue
      const gymId = entry.gymId || ''
      if (gymId === draft.gymId && (!sameGym || entry.date > sameGym.date))
        sameGym = entry
      if (!machineId && !gymId && (!legacy || entry.date > legacy.date))
        legacy = entry
    }
    return sameGym ?? legacy
  }

  function preferredUnit(exercise) {
    return lastEntry(exercise)?.sets.find(
      (set) => set.weight != null && units.includes(set.unit),
    )?.unit
  }

  function applyPreferredUnit(exercise) {
    const unit = preferredUnit(exercise) || 'kg'
    exercise.sets.forEach((set) => {
      if (!set.unitEdited && !hasSetValues(set)) set.unit = unit
    })
  }

  function blankExercise(record = {}) {
    const exercise = draftExercise(record)
    applyPreferredUnit(exercise)
    return exercise
  }

  if (
    initialExercise &&
    !draft.exercises.some((exercise) => exercise.name === initialExercise)
  ) {
    const emptyIndex = draft.exercises.findIndex(
      (exercise) => !useExercise(exercise),
    )
    const exercise = blankExercise({ name: initialExercise })
    if (emptyIndex < 0) draft.exercises.push(exercise)
    else draft.exercises[emptyIndex] = exercise
  }

  function searchMatches(name, machineId, recent) {
    const query = name.trim().toLowerCase()
    const machine = machineById.get(machineId)
    const attached = (variant) =>
      Number(machine?.variationIds?.includes(variant.id) || false)
    if (variantById.has(name)) return []
    if (recent)
      return [...recentVariants]
        .sort((a, b) => attached(b) - attached(a))
        .slice(0, 4)
    const matches = searchIndex.filter((entry) =>
      query.split(/\s+/).every((term) => entry.name.includes(term)),
    )
    return matches
      .sort(
        (a, b) =>
          Number(b.name.startsWith(query)) - Number(a.name.startsWith(query)) ||
          attached(b.variant) - attached(a.variant),
      )
      .slice(0, 6)
      .map((entry) => entry.variant)
  }

  function suggestionsMarkup(exercise, showRecent = false) {
    const name = exercise.name.trim()
    if (
      (!name && !showRecent) ||
      exercise.creating ||
      variantById.has(exactName(exercise.name))
    )
      return ''
    const matches = searchMatches(exercise.name, exercise.machineId, !name)
    if (!name && !matches.length) return ''
    const label = name ? 'Saved variations' : 'Recent variations'
    return `<div class="log-suggestions">
      ${matches.length ? `<p class="log-label">${label}</p><ul aria-label="${label}">${matches.map((variant) => `<li><button type="button" class="log-suggestion" data-action="use-variation" data-variant="${escapeHtml(variant.id)}">${escapeHtml(variant.name)}</button></li>`).join('')}</ul>` : ''}
      ${name ? `<button type="button" class="log-suggestion log-create" data-action="create-variation">+ Create “${escapeHtml(name)}”</button>` : ''}
    </div>`
  }

  function familyMarkup(exercise, index) {
    if (!exercise.creating || variantById.has(exactName(exercise.name)))
      return ''
    return `<label class="log-field" for="log-family-${index}"><span class="log-label">Exercise family <span class="log-optional">Optional</span></span>
      <input type="text" id="log-family-${index}" list="log-families" data-field="familyName" autocomplete="off" placeholder="Choose or create a family" value="${escapeHtml(exercise.familyName)}">
    </label>`
  }

  function machineMarkup(exercise, index) {
    if (!draft.gymId && !exercise.machineId) return ''
    const options = machines.filter((machine) => machine.gymId === draft.gymId)
    const selected = machineById.get(exercise.machineId)
    const offCatalog =
      exercise.machineId &&
      !options.some((machine) => machine.id === exercise.machineId)
    const attached = (machine) =>
      Number(machine.variationIds?.includes(exactName(exercise.name)) || false)
    options.sort(
      (first, second) =>
        attached(second) - attached(first) ||
        first.name.localeCompare(second.name),
    )
    const photo = safePhoto(selected?.photo)
    return `<div class="log-machine">
      <label class="log-field" for="log-machine-${index}"><span class="log-label">Machine${!options.length ? ' <span class="log-optional">Optional</span>' : ''}</span>
        <select id="log-machine-${index}" data-field="machineId" ${options.length || offCatalog ? '' : 'disabled'}>
          ${option('', options.length ? 'No machine selected' : draft.gymId ? 'No machines at this gym' : 'Choose a gym to see machines', exercise.machineId)}
          ${offCatalog ? option(exercise.machineId, selected?.name ?? 'Previously selected machine', exercise.machineId) : ''}
          ${options.map((machine) => option(machine.id, machine.name, exercise.machineId)).join('')}
        </select>
      </label>
      ${
        selected
          ? `<details class="log-machine-detail">
        <summary>Machine details${selected.cableTension ? ` <span class="log-ratio">${escapeHtml(selected.cableTension)}</span>` : ''}</summary>
        ${photo ? `<img src="${escapeHtml(photo)}" alt="${escapeHtml(selected.name)}" loading="lazy">` : ''}
        ${selected.type ? `<p><strong>Type</strong> ${escapeHtml(selected.type)}</p>` : ''}
        ${selected.cableTension ? `<p><strong>Cable tension</strong> ${escapeHtml(selected.cableTension)}</p>` : ''}
        ${selected.description ? `<p class="log-machine-note">${escapeHtml(selected.description)}</p>` : ''}
        ${!photo && !selected.type && !selected.cableTension && !selected.description ? '<p>Machine details are available in Gyms &amp; equipment.</p>' : ''}
      </details>`
          : ''
      }
    </div>`
  }

  function lastEntryMarkup(exercise) {
    const name = exactName(exercise.name)
    const entry = lastEntry(exercise)
    const machine = machineById.get(exercise.machineId)
    if (!entry)
      return machine && variantById.has(name)
        ? '<p class="log-context-empty">No previous sets for this variation on this machine.</p>'
        : ''
    const canCopy = entry.sets.some(validHistoricalSet)
    const note = entry.exerciseNote || entry.note
    const purpose = purposeNames[entry.purpose]
    const equipment =
      machine?.name ??
      (exercise.machineId
        ? 'Previously selected machine'
        : entry.gymId
          ? 'Machine unassigned'
          : 'Gym and machine unassigned')
    const context = [
      displayDate(entry.date),
      equipment,
      purpose && entry.purpose !== 'normal' ? purpose : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return `<aside class="log-context" aria-label="Previous entry for ${escapeHtml(name)}">
      <div class="log-section-head">
        <p><strong>Last logged</strong> <span class="log-context-date">${escapeHtml(context)}</span></p>
        ${canCopy && !exercise.sets.some(hasSetValues) ? `<button type="button" class="button secondary" data-action="copy-sets">Copy sets</button>` : ''}
      </div>
      ${entry.sets.length && !exercise.sets.some(hasSetValues) ? `<ul class="log-context-sets" aria-label="Previous sets">${entry.sets.map((set) => `<li>#${escapeHtml(set.number)} · ${escapeHtml(setDescription(set))}${set.drops?.length ? ` <span>Drop · ${set.drops.map((drop) => escapeHtml(setDescription(drop))).join(' / ')}</span>` : ''}</li>`).join('')}</ul>` : ''}
      ${note ? `<p class="log-context-note"><strong>${entry.exerciseNote ? 'Exercise note' : 'Workout note'}</strong> <span>${escapeHtml(note)}</span></p>` : ''}
    </aside>`
  }

  function variationDetails(exercise) {
    const key = exactName(exercise.name)
    if (!Object.hasOwn(variantProfiles, key)) return ''
    const profile = variantProfiles[key]
    if (!profile.description && !profile.photo) return ''
    return `<details class="log-machine-detail"><summary>Variation details</summary>${profileMarkup(profile)}</details>`
  }

  function validHistoricalSet(set) {
    return (
      set.reps != null ||
      set.weight != null ||
      Boolean(set.drops?.some(validHistoricalSet))
    )
  }

  function rowMarkup(set, exerciseIndex, setIndex, setCount, dropIndex) {
    const drop = dropIndex != null
    const dropAttr = drop ? ` data-drop-index="${dropIndex}"` : ''
    const context = drop
      ? `Drop ${dropIndex + 1} for set ${setIndex + 1}`
      : `Set ${setIndex + 1}`
    const key = [
      exerciseIndex + 1,
      setIndex + 1,
      ...(drop ? [dropIndex + 1] : []),
    ].join('-')
    return `<div class="log-set${drop ? ' log-drop' : ''}" role="group" aria-label="${context}"${dropAttr}>
      <span class="log-set-number" aria-hidden="true">${drop ? `D${dropIndex + 1}` : String(setIndex + 1).padStart(2, '0')}</span>
      <label class="log-field" for="log-reps-${key}"><span class="log-label">Reps</span>
        <input type="number" min="0" step="1" inputmode="numeric" enterkeyhint="next" id="log-reps-${key}" data-field="reps" placeholder="—" value="${escapeHtml(set.reps)}">
      </label>
      <label class="log-field" for="log-weight-${key}"><span class="log-label">Load</span>
        <input type="number" min="0" step="any" inputmode="decimal" enterkeyhint="next" id="log-weight-${key}" data-field="weight" placeholder="—" value="${escapeHtml(set.weight)}">
      </label>
      <label class="log-field" for="log-unit-${key}"><span class="log-label">Unit</span>
        <select id="log-unit-${key}" data-field="unit">${units.map((unit) => option(unit, unit, set.unit)).join('')}</select>
      </label>
      <button type="button" class="button ghost log-remove-set" data-action="${drop ? 'remove-drop' : 'remove-set'}" aria-label="Remove ${context.toLowerCase()} from exercise ${exerciseIndex + 1}"${!drop && setCount === 1 && !hasSetValues(set) ? ' disabled' : ''}>×</button>
    </div>`
  }

  function lastSetMarkup(exercise, index) {
    const previous = lastEntry(exercise)?.sets[index]
    if (!previous || !validHistoricalSet(previous)) return ''
    const label =
      previous.weight == null || previous.reps == null
        ? setDescription(previous)
        : `${previous.reps} × ${previous.weight} ${previous.unit || ''}`
    return `Last time <strong>${escapeHtml(label)}</strong>`
  }

  function exerciseSummary(exercise) {
    const count = exercise.sets.filter(hasSetValues).length
    const machine = machineById.get(exercise.machineId)?.name
    return `<span class="log-folded-name">${escapeHtml(exercise.name || 'Exercise')}<small>${escapeHtml([count + (count === 1 ? ' set' : ' sets'), machine].filter(Boolean).join(' · '))}</small></span>`
  }

  function exerciseMarkup(exercise, index) {
    return `<section class="log-card log-exercise" aria-labelledby="log-exercise-${index}" data-exercise-index="${index}">
      <div class="log-exercise-head log-section-head">
        <h3 id="log-exercise-${index}"><button class="log-toggle" type="button" data-action="toggle-exercise" aria-expanded="${!exercise.folded}" aria-controls="log-body-${index}">
          <span class="log-order">${String(index + 1).padStart(2, '0')}</span>
          <span class="log-expanded-name">Exercise</span>
          <span class="log-folded-caption">${exerciseSummary(exercise)}</span>${icon('arrow', 16)}
        </button></h3>
        <button type="button" class="button ghost" data-action="remove-exercise" aria-label="Remove exercise ${index + 1}"${draft.exercises.length === 1 && !useExercise(exercise) ? ' disabled' : ''}>${icon('trash', 18)}</button>
      </div>
      <div id="log-body-${index}" class="log-exercise-body"${exercise.folded ? ' hidden' : ''}>
      <label class="log-field" for="log-name-${index}"><span class="sr-only">Exercise variation</span>
        <input id="log-name-${index}" data-field="name" type="text" autocomplete="off" spellcheck="false" enterkeyhint="next" placeholder="Find or create a variation" value="${escapeHtml(exercise.name)}">
      </label>
      <div data-suggestions>${suggestionsMarkup(exercise)}</div>
      <div data-family>${familyMarkup(exercise, index)}</div>
      <div data-profile>${variationDetails(exercise)}</div>
      <div data-machine>${machineMarkup(exercise, index)}</div>
      <div data-context aria-live="polite">${lastEntryMarkup(exercise)}</div>
      <div class="log-set-list">
        ${exercise.sets
          .map(
            (
              set,
              setIndex,
            ) => `<div class="log-set-block" data-set-index="${setIndex}">
          ${rowMarkup(set, index, setIndex, exercise.sets.length)}
          ${set.drops.length ? `<div class="log-drop-stack">${set.drops.map((drop, dropIndex) => rowMarkup(drop, index, setIndex, exercise.sets.length, dropIndex)).join('')}</div>` : ''}
          <div class="log-set-tools"><button type="button" class="button ghost log-add-drop" data-action="add-drop" aria-label="Add drop to set ${setIndex + 1}">${icon('drop', 15)} Add drop</button>
          <span class="log-last-set">${lastSetMarkup(exercise, setIndex)}</span>
          <button class="button ghost" data-action="duplicate-set" type="button" aria-label="Repeat set ${setIndex + 1}"${hasSetValues(set) ? '' : ' disabled'}>${icon('copy', 15)} Repeat set</button></div>
        </div>`,
          )
          .join('')}
      </div>
      <button type="button" class="button secondary" data-action="add-set">+ Add set</button>
      <details class="log-exercise-note"${exercise.note ? ' open' : ''}>
        <summary>Exercise note</summary>
        <label class="log-field" for="log-note-${index}">
          <textarea id="log-note-${index}" aria-label="Exercise note for exercise ${index + 1}" data-field="exercise-note" rows="2" placeholder="Setup, tempo or something to remember">\n${escapeHtml(exercise.note)}</textarea>
        </label>
      </details>
      </div>
    </section>`
  }

  function summary() {
    return [
      draft.title.trim(),
      draft.title.trim()
        ? displayDate(draft.date).replace(/, \d{4}$/, '')
        : displayDate(draft.date),
    ]
      .filter(Boolean)
      .join(' · ')
  }

  container.innerHTML = `<form class="log-form">
    ${draft.plannedSessionId ? '<p class="log-notice" role="status">Saving this workout completes the scheduled session.</p>' : ''}
    <section class="log-card" aria-label="Workout setup"><div class="log-session-settings">
      ${
        gyms.length || draft.gymId
          ? `
      <label class="log-field" for="log-gym"><span class="log-label">Gym</span>
        <select id="log-gym" data-field="gymId">${option('', 'Choose gym', draft.gymId)}${draft.gymId && !gymById.has(draft.gymId) ? option(draft.gymId, 'Previously selected gym', draft.gymId) : ''}${gyms.map((gym) => option(gym.id, gym.name, draft.gymId)).join('')}</select>
      </label>
      `
          : `<div class="log-field"><span class="log-label">Gym</span><button type="button" class="button secondary log-add-gym" data-action="equipment">${icon('plus', 16)} Add gym</button></div>`
      }
      <label class="log-field" for="log-purpose"><span class="log-label">Session purpose</span>
        <select id="log-purpose" data-field="purpose">${Object.entries(
          purposeNames,
        )
          .map(([id, label]) => option(id, label, draft.purpose))
          .join('')}</select>
      </label>
    </div>
    <details class="log-workout-details"${draft.note ? ' open' : ''}>
      <summary class="log-details-summary"><span>Workout details</span> <span class="log-details-date" data-workout-summary>${escapeHtml(summary())}</span></summary>
      <div class="log-meta">
        <label class="log-field" for="log-title"><span class="log-label">Workout name</span><input type="text" id="log-title" data-field="title" placeholder="Workout" value="${escapeHtml(draft.title)}"></label>
        <label class="log-field" for="log-date"><span class="log-label">Date</span><input type="date" id="log-date" data-field="date" required value="${escapeHtml(draft.date)}"></label>
      </div>
      <label class="log-field" for="log-workout-note"><span class="log-label">Workout note <span class="log-optional">Optional</span></span>
        <textarea id="log-workout-note" data-field="note" rows="3" placeholder="How did the workout go?">\n${escapeHtml(draft.note)}</textarea>
      </label>
      ${gyms.length ? '<button type="button" class="button ghost log-equipment-link" data-action="equipment">Manage gyms &amp; machines</button>' : ''}
      <button type="button" class="button ghost" data-action="discard">Discard draft</button>
    </details>
    </section>
    <p class="log-notice" data-log-notice role="status" hidden></p>
    <div class="log-exercises">${draft.exercises.map(exerciseMarkup).join('')}</div>
    <datalist id="log-families">${familyNames.map((name) => `<option value="${escapeHtml(name)}"></option>`).join('')}</datalist>
    <p class="log-error" role="alert" hidden></p>
    <div class="log-footer">
      <button type="button" class="button secondary" data-action="add-exercise">+ Add exercise</button>
      <p class="log-draft-status" role="status"></p>
      <button type="submit" class="button primary" data-save>Save workout</button>
    </div>
    ${saveTemplate ? '<button type="button" class="button ghost log-template-link" data-action="template">Save as template</button>' : ''}
  </form>
  <dialog class="log-dialog" data-discard-dialog aria-labelledby="log-discard-title">
    <form method="dialog" class="log-dialog-form">
      <h2 id="log-discard-title">Discard this draft?</h2>
      <p>This clears your unsaved sets. Any scheduled session stays in Plans.</p>
      <div class="log-dialog-actions"><button class="button secondary" value="cancel" autofocus>Keep draft</button><button class="button primary" value="discard">Discard draft</button></div>
    </form>
  </dialog>
  <dialog class="log-dialog" data-prefill-dialog aria-labelledby="log-prefill-title">
    <form method="dialog" class="log-dialog-form">
      <h2 id="log-prefill-title">Replace this draft?</h2>
      <p>You have a workout in progress. Starting this session replaces that draft.</p>
      <div class="log-dialog-actions"><button class="button secondary" value="cancel" autofocus>Keep draft</button><button class="button primary" value="replace">Start session</button></div>
    </form>
  </dialog>
  ${
    saveTemplate
      ? `<dialog class="log-dialog" data-template-dialog aria-labelledby="log-template-title">
    <form class="log-dialog-form">
      <h2 id="log-template-title">Save as template</h2>
      <label class="log-field" for="log-template-name"><span class="log-label">Template name</span><input id="log-template-name" required></label>
      <p class="log-error" data-template-error role="alert" hidden></p>
      <div class="log-dialog-actions"><button type="button" class="button secondary" data-template-cancel>Cancel</button><button class="button primary" data-template-save>Save template</button></div>
    </form>
  </dialog>`
      : ''
  }
  `

  const form = container.querySelector('.log-form')
  const exercisesElement = form.querySelector('.log-exercises')
  const draftStatus = form.querySelector('.log-draft-status')
  const error = form.querySelector('.log-error')
  const notice = form.querySelector('[data-log-notice]')
  const saveButton = form.querySelector('[data-save]')

  function persistDraft() {
    const shortcut = container.parentElement.querySelector('[data-shortcut]')
    if (shortcut && hasDraft(draft)) shortcut.hidden = true
    const message = keepDraft(draft)
    if (draftStatus.textContent !== message) draftStatus.textContent = message
  }

  function fold(card, collapsed) {
    if (!card) return
    const exercise = draft.exercises[Number(card.dataset.exerciseIndex)]
    exercise.folded = collapsed
    card.querySelector('.log-folded-caption').innerHTML =
      exerciseSummary(exercise)
    card
      .querySelector('.log-toggle')
      .setAttribute('aria-expanded', String(!collapsed))
    card.querySelector('.log-exercise-body').hidden = collapsed
  }

  function focusField(selector) {
    const target = form.querySelector(selector)
    fold(target?.closest('[data-exercise-index]'), false)
    target?.focus()
  }

  function showMessage(element, message, focusSelector) {
    element.hidden = !message
    element.textContent = message
    if (focusSelector) focusField(focusSelector)
  }

  function refreshExercises(focusSelector) {
    exercisesElement.innerHTML = draft.exercises.map(exerciseMarkup).join('')
    focusField(focusSelector)
  }

  function refreshContext(card, exercise, updateUnits = false) {
    if (updateUnits) {
      applyPreferredUnit(exercise)
      exercise.sets.forEach((set, index) => {
        const select = card.querySelector(
          `[data-set-index="${index}"] .log-set select`,
        )
        if (select) select.value = set.unit
      })
    }

    card.querySelectorAll('.log-last-set').forEach((element, index) => {
      const value = lastSetMarkup(exercise, index)
      if (element.innerHTML !== value) element.innerHTML = value
    })
    const context = card.querySelector('[data-context]')
    const markup = lastEntryMarkup(exercise)
    if (context.dataset.markup !== markup) {
      context.innerHTML = markup
      context.dataset.markup = markup
    }
    card.querySelector('[data-action="remove-exercise"]').disabled =
      draft.exercises.length === 1 && !useExercise(exercise)
  }

  function readPosition(target) {
    const card = target.closest('[data-exercise-index]')
    const exerciseIndex = Number(card?.dataset.exerciseIndex)
    const row = target.closest('[data-set-index]')
    const setIndex = Number(row?.dataset.setIndex)
    const dropIndex = Number(
      target.closest('[data-drop-index]')?.dataset.dropIndex,
    )
    const exercise = draft.exercises[exerciseIndex]
    const set = exercise?.sets[setIndex]
    return {
      card,
      row,
      exerciseIndex,
      setIndex,
      dropIndex,
      exercise,
      set,
      load: set?.drops[dropIndex] ?? set,
    }
  }

  function selectMachine(position, machineId) {
    const { exercise, exerciseIndex } = position
    if (exercise.machineId === machineId) return
    if (exercise.fromPlan) {
      // Untouched template loads belong to the planned equipment only.
      // A fresh row lets the new machine supply its own previous sets.
      const replacement = blankExercise({
        name: exercise.name,
        familyName: exercise.familyName,
        machineId,
        note: exercise.note,
      })
      draft.exercises[exerciseIndex] = replacement
      refreshExercises(`#log-machine-${exerciseIndex}`)
      showMessage(
        notice,
        'Planned loads cleared. Use the history for the selected machine.',
      )
    } else if (exercise.sets.some(hasSetValues) || exercise.note.trim()) {
      draft.exercises.splice(
        exerciseIndex + 1,
        0,
        blankExercise({
          name: exercise.name,
          familyName: exercise.familyName,
          creating: exercise.creating,
          machineId,
        }),
      )
      refreshExercises(`#log-reps-${exerciseIndex + 2}-1`)
      showMessage(
        notice,
        'Opened a new exercise for this machine. Your earlier sets stay with their original equipment.',
      )
    } else {
      exercise.machineId = machineId
      applyPreferredUnit(exercise)
      refreshExercises(`#log-machine-${exerciseIndex}`)
    }
  }

  if (hasDraft(draft)) persistDraft()

  if (confirmPrefill) {
    const dialog = container.querySelector('[data-prefill-dialog]')
    dialog.addEventListener(
      'close',
      () => {
        if (dialog.returnValue !== 'replace') return
        keepDraft(makeDraft(prefill, defaultGym))
        renderLog(container, {
          ...options,
          initialExercise: undefined,
          prefill: undefined,
        })
        container.querySelector('#log-name-0')?.focus()
      },
      { once: true },
    )
    dialog.showModal()
  }

  form.addEventListener(
    'invalid',
    (event) => {
      fold(event.target.closest('[data-exercise-index]'), false)
      const disclosure = event.target.closest('details')
      if (disclosure) disclosure.open = true
    },
    true,
  )

  form.addEventListener('focusin', (event) => {
    const input = event.target
    if (input.dataset.field !== 'name' || input.value.trim()) return
    const { card, exercise } = readPosition(input)
    card.querySelector('[data-suggestions]').innerHTML = suggestionsMarkup(
      exercise,
      true,
    )
  })

  form.addEventListener('focusout', (event) => {
    const { card, exercise } = readPosition(event.target)
    if (card && !card.contains(event.relatedTarget) && !exercise.name.trim()) {
      card.querySelector('[data-suggestions]').innerHTML = ''
    }
  })

  form.addEventListener('keydown', (event) => {
    const field = event.target.dataset.field
    const { card, row } = readPosition(event.target)
    if (!card || event.isComposing) return
    if (field === 'name' && event.key === 'ArrowDown') {
      const choice = card.querySelector('[data-suggestions] button')
      if (choice) {
        event.preventDefault()
        choice.focus()
      }
    }
    if (event.key !== 'Enter' || !['name', 'reps', 'weight'].includes(field))
      return
    event.preventDefault()
    if (field === 'name') {
      card.querySelector('[data-suggestions]').innerHTML = ''
      card.querySelector('[data-field="reps"]').focus()
    } else {
      const loadRow = event.target.closest('.log-set')
      const next =
        field === 'reps'
          ? loadRow.querySelector('[data-field="weight"]')
          : loadRow.nextElementSibling?.querySelector('[data-field="reps"]') ||
            row.nextElementSibling?.querySelector('[data-field="reps"]') ||
            card.querySelector('[data-action="add-set"]')
      next.focus()
    }
  })

  form.addEventListener('input', (event) => {
    const input = event.target
    const field = input.dataset.field
    if (!field || sending) return
    showMessage(error, '')
    showMessage(notice, '')
    const position = readPosition(input)
    const { card, row, exerciseIndex, exercise, set, load } = position

    if (field === 'gymId') {
      if (
        draft.exercises.some(
          (item) =>
            !item.fromPlan &&
            item.machineId &&
            (item.sets.some(hasSetValues) || item.note.trim()),
        )
      ) {
        input.value = draft.gymId
        showMessage(
          error,
          'Save this workout or remove its machine entries before switching gyms.',
        )
        return
      }
      draft.gymId = input.value
      for (const item of draft.exercises) {
        if (item.fromPlan && item.machineId) {
          item.sets = [{ ...draftSet(), drops: [] }]
          item.fromPlan = false
          showMessage(notice, 'Machine-specific loads cleared for the new gym.')
        }
        item.machineId = ''
        applyPreferredUnit(item)
      }
      refreshExercises('#log-gym')
    } else if (!exercise) {
      draft[field] = input.value
      if (field === 'title' || field === 'date')
        form.querySelector('[data-workout-summary]').textContent = summary()
      if (field === 'date') {
        exercisesElement
          .querySelectorAll('[data-exercise-index]')
          .forEach((element, index) => {
            refreshContext(element, draft.exercises[index], true)
          })
      }
    } else if (field === 'name') {
      exercise.name = input.value
      if (!input.value.trim() || variantById.has(exactName(input.value))) {
        exercise.creating = false
        exercise.familyName = ''
      }
      card.querySelector('[data-suggestions]').innerHTML = suggestionsMarkup(
        exercise,
        true,
      )
      card.querySelector('[data-family]').innerHTML = familyMarkup(
        exercise,
        exerciseIndex,
      )
      card.querySelector('[data-profile]').innerHTML =
        variationDetails(exercise)
      card.querySelector('[data-machine]').innerHTML = machineMarkup(
        exercise,
        exerciseIndex,
      )
      refreshContext(card, exercise, true)
    } else if (field === 'machineId') {
      selectMachine(position, input.value)
    } else if (field === 'familyName') {
      exercise.familyName = input.value
    } else if (field === 'exercise-note') {
      exercise.note = input.value
      refreshContext(card, exercise)
    } else if (load) {
      exercise.fromPlan = false
      load[field] = input.value
      if (field === 'unit') load.unitEdited = true
      row.querySelector('[data-action="duplicate-set"]').disabled =
        !hasSetValues(set)
      row.querySelector('[data-action="remove-set"]').disabled =
        exercise.sets.length === 1 && !hasSetValues(set)
      refreshContext(card, exercise)
    }
    persistDraft()
  })

  form.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]')
    if (!button || sending) return
    const action = button.dataset.action
    showMessage(error, '')
    showMessage(notice, '')
    const { card, exerciseIndex, setIndex, dropIndex, exercise, set } =
      readPosition(button)
    const setKey = `${exerciseIndex + 1}-${setIndex + 1}`
    if (
      exercise &&
      [
        'add-set',
        'remove-set',
        'add-drop',
        'remove-drop',
        'copy-sets',
        'duplicate-set',
      ].includes(action)
    )
      exercise.fromPlan = false
    if (action === 'toggle-exercise') {
      fold(card, !exercise.folded)
      persistDraft()
      return
    }
    if (action === 'discard') {
      const dialog = container.querySelector('[data-discard-dialog]')
      dialog.returnValue = 'cancel'
      dialog.addEventListener(
        'close',
        () => {
          if (dialog.returnValue !== 'discard') return
          clearDraft(draft.id)
          if (navigate) navigate('log')
          else
            renderLog(container, {
              ...options,
              initialExercise: undefined,
              prefill: undefined,
            })
          window.scrollTo(0, 0)
        },
        { once: true },
      )
      dialog.showModal()
      return
    }
    if (action === 'equipment') {
      persistDraft()
      if (navigate) navigate('equipment')
      else location.hash = 'equipment'
      return
    }
    if (action === 'template') {
      openTemplate()
      return
    }
    if (action === 'add-exercise') {
      draft.exercises.push(blankExercise())
      refreshExercises(`#log-name-${draft.exercises.length - 1}`)
    } else if (action === 'use-variation') {
      exercise.name = button.dataset.variant
      exercise.familyName = ''
      exercise.creating = false
      refreshExercises(`#log-name-${exerciseIndex}`)
      refreshContext(
        exercisesElement.querySelector(
          `[data-exercise-index="${exerciseIndex}"]`,
        ),
        exercise,
        true,
      )
    } else if (action === 'create-variation') {
      exercise.creating = true
      card.querySelector('[data-suggestions]').innerHTML = ''
      card.querySelector('[data-family]').innerHTML = familyMarkup(
        exercise,
        exerciseIndex,
      )
      card.querySelector('[data-field="familyName"]').focus()
    } else if (action === 'remove-exercise') {
      draft.exercises.splice(exerciseIndex, 1)
      if (!draft.exercises.length) draft.exercises.push(blankExercise())
      refreshExercises(
        `#log-name-${Math.min(exerciseIndex, draft.exercises.length - 1)}`,
      )
    } else if (action === 'add-set') {
      exercise.sets.push({
        ...draftSet({}, exercise.sets.at(-1)?.unit),
        drops: [],
      })
      refreshExercises(`#log-reps-${exerciseIndex + 1}-${exercise.sets.length}`)
    } else if (action === 'duplicate-set') {
      exercise.sets.splice(setIndex + 1, 0, structuredClone(set))
      refreshExercises(`#log-reps-${exerciseIndex + 1}-${setIndex + 2}`)
      form
        .querySelector(`#log-reps-${exerciseIndex + 1}-${setIndex + 2}`)
        .select()
    } else if (action === 'remove-set') {
      const [removed] = exercise.sets.splice(setIndex, 1)
      if (!exercise.sets.length)
        exercise.sets.push({ ...draftSet({}, removed.unit), drops: [] })
      refreshExercises(
        `#log-reps-${exerciseIndex + 1}-${Math.min(setIndex + 1, exercise.sets.length)}`,
      )
    } else if (action === 'add-drop') {
      set.drops.push(draftSet({}, set.drops.at(-1)?.unit ?? set.unit))
      refreshExercises(`#log-reps-${setKey}-${set.drops.length}`)
    } else if (action === 'remove-drop') {
      set.drops.splice(dropIndex, 1)
      const focus = set.drops.length
        ? `-${Math.min(dropIndex + 1, set.drops.length)}`
        : ''
      refreshExercises(`#log-reps-${setKey}${focus}`)
    } else if (action === 'copy-sets') {
      const entry = lastEntry(exercise)
      if (!entry || exercise.sets.some(hasSetValues)) return
      exercise.sets = draftExercise({
        sets: entry.sets.filter(validHistoricalSet),
      }).sets
      refreshExercises(`#log-reps-${exerciseIndex + 1}-1`)
    }
    persistDraft()
  })

  function buildRecord() {
    const incompleteIndex = draft.exercises.findIndex(
      (exercise) => useExercise(exercise) && !exercise.name.trim(),
    )
    if (incompleteIndex >= 0) {
      showMessage(
        error,
        'Name the exercise to save its sets or note.',
        `#log-name-${incompleteIndex}`,
      )
      return null
    }

    const number = (value) => (value === '' ? null : Number(value))
    const loadRecord = ({ reps, weight, unit }) => ({
      reps: number(reps),
      weight: number(weight),
      unit,
    })
    return {
      title: draft.title.trim() || 'Workout',
      gymId: draft.gymId,
      purpose: draft.purpose,
      note: draft.note,
      exercises: draft.exercises.filter(useExercise).map((exercise, index) => {
        const name = exactName(exercise.name)
        return {
          id: `${draft.id}:exercise:${index + 1}`,
          name,
          variantId: name,
          muscleGroup: variantById.get(name)?.muscleGroup || '',
          machineId: exercise.machineId,
          familyName: exercise.familyName.trim(),
          note: exercise.note,
          sets: exercise.sets.filter(hasSetValues).map((set, setIndex) => ({
            ...loadRecord(set),
            number: setIndex + 1,
            drops: set.drops.filter(hasLoad).map(loadRecord),
          })),
        }
      }),
    }
  }

  function openTemplate() {
    if (!form.reportValidity()) return
    const record = buildRecord()
    if (!record) return
    if (!record.exercises.length) {
      showMessage(
        error,
        'Add an exercise to save this template.',
        '#log-name-0',
      )
      return
    }
    const dialog = container.querySelector('[data-template-dialog]')
    dialog.querySelector('#log-template-name').value = record.title
    showMessage(dialog.querySelector('[data-template-error]'), '')
    dialog.showModal()
  }

  if (saveTemplate) {
    const dialog = container.querySelector('[data-template-dialog]')
    const name = dialog.querySelector('#log-template-name')
    const button = dialog.querySelector('[data-template-save]')
    const templateError = dialog.querySelector('[data-template-error]')
    dialog
      .querySelector('[data-template-cancel]')
      .addEventListener('click', () => dialog.close())
    dialog.querySelector('form').addEventListener('submit', async (event) => {
      event.preventDefault()
      if (button.disabled) return
      if (!name.value.trim()) {
        showMessage(templateError, 'Enter a name for the template.')
        name.focus()
        return
      }
      const record = buildRecord()
      if (!record) return
      button.disabled = true
      try {
        await saveTemplate({
          ...record,
          id: newId('template'),
          title: name.value.trim(),
        })
        dialog.close()
      } catch {
        showMessage(templateError, 'Couldn’t save the template. Try again.')
      } finally {
        button.disabled = false
      }
    })
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (sending) return
    const record = buildRecord()
    if (!record) return
    if (!record.exercises.length && !record.note.trim()) {
      showMessage(
        error,
        'Add an exercise or write a workout note.',
        '#log-name-0',
      )
      return
    }

    const workout = {
      ...record,
      id: draft.id,
      date: draft.date,
      durationSeconds: null,
      link: '',
      source: 'local',
      plannedSessionId: draft.plannedSessionId,
    }
    sending = true
    const enabledControls = Array.from(form.elements).filter(
      (control) => !control.disabled,
    )
    for (const control of enabledControls) control.disabled = true
    saveButton.textContent = 'Saving…'
    try {
      await saveWorkout(workout)
      clearDraft(draft.id)
      draftStatus.textContent = 'Workout saved'
      saveButton.textContent = 'Saved'
    } catch {
      sending = false
      for (const control of enabledControls) control.disabled = false
      saveButton.textContent = 'Save workout'
      showMessage(
        error,
        'Couldn’t save this workout. Your draft is still here. Try again.',
        '[data-save]',
      )
    }
  })
}
