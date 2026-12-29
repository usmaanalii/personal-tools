import { parseMovement } from './movements.js'

export { inferFamily, labelParts, nameForRange } from './movements.js'

const requiredColumns = [
  'Workout #',
  'Date',
  'Workout',
  'Exercise',
  'Set #',
  'Reps',
  'Weight',
  'Unit',
]

const monthNames = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const workoutPurposes = new Set(['normal', 'deload', '1rm', 'trial', 'one-off'])

export function isWorkoutPurpose(value) {
  return workoutPurposes.has(value)
}

function readCsv(text) {
  const records = []
  let record = []
  let field = ''
  let quoted = false
  let quoteClosed = false

  function finishField() {
    record.push(field)
    field = ''
    quoteClosed = false
  }

  function finishRecord() {
    finishField()
    records.push(record)
    record = []
  }

  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"'
        index++
      } else if (character === '"') {
        quoted = false
        quoteClosed = true
      } else {
        field += character
      }
      continue
    }

    if (character === ',') {
      finishField()
    } else if (character === '\r' || character === '\n') {
      if (character === '\r' && text[index + 1] === '\n') {
        index++
      }
      finishRecord()
    } else if (character === '"' && !field && !quoteClosed) {
      quoted = true
    } else if (character === '"' || quoteClosed) {
      throw new Error(`Unexpected quoting in CSV record ${records.length + 1}.`)
    } else {
      field += character
    }
  }

  if (quoted) {
    throw new Error(
      `CSV record ${records.length + 1} contains an unclosed quote.`,
    )
  }
  if (record.length || field || quoteClosed) {
    finishRecord()
  }
  return records
}

function calendarDate(year, month, day) {
  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const date = new Date(`${key}T00:00:00Z`)
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === key
    ? key
    : ''
}

function dateKey(value) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(value)
  if (iso) {
    return calendarDate(iso[1], iso[2], iso[3])
  }

  const verbose = /^[A-Za-z]{3}\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})\b/.exec(
    value,
  )
  if (verbose) {
    const month = monthNames.indexOf(verbose[1]) + 1
    if (month) {
      return calendarDate(verbose[3], month, verbose[2])
    }
  }

  const short = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(value)
  if (short) {
    return calendarDate(short[3], short[1], short[2])
  }

  return ''
}

function asNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value !== 'string' || !value.trim()) {
    return null
  }
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function hasExercise(row) {
  return Boolean(row.Exercise.trim())
}

function setFromRow(row) {
  return {
    number: asNumber(row['Set #']),
    reps: asNumber(row.Reps),
    weight: asNumber(row.Weight),
    unit: row.Unit.trim(),
    raw: row,
  }
}

function buildWorkout(gymHeroId, rows) {
  const header = rows.find((row) => !hasExercise(row))
  const datedRow = header?.Date ? header : rows.find((row) => row.Date)
  const dateTime = datedRow?.Date ?? ''
  const workout = {
    id: `gym-hero:${gymHeroId}`,
    gymHeroId,
    title:
      header?.Workout ||
      rows.find((row) => row.Workout)?.Workout ||
      `Workout ${gymHeroId}`,
    date: dateKey(dateTime),
    dateTime,
    durationSeconds: asNumber(header?.['Workout duration']),
    note: header?.['Workout note'] ?? '',
    link: header?.Link ?? '',
    exercises: [],
    source: 'imported',
    raw: header ?? null,
  }
  // Only an explicit session label is evidence about the entire workout.
  if (/\bdeload\b/i.test(workout.title)) workout.purpose = 'deload'
  else if (/\b1\s*rm\b/i.test(workout.title)) workout.purpose = '1rm'

  let exercise
  for (const row of rows) {
    if (!hasExercise(row)) {
      exercise = null
      continue
    }
    const set = setFromRow(row)
    if (
      !exercise ||
      exercise.name !== row.Exercise ||
      (set.number === 1 && exercise.sets.length > 0)
    ) {
      exercise = {
        id: `${workout.id}:exercise:${workout.exercises.length + 1}`,
        variantId: row.Exercise,
        name: row.Exercise,
        muscleGroup: row['Muscle group'] ?? '',
        sets: [],
      }
      workout.exercises.push(exercise)
    }
    exercise.sets.push(set)
  }
  return workout
}

export function parseGymHeroCsv(text, name = 'gym-hero-export.csv') {
  if (typeof text !== 'string') {
    throw new Error('Choose a Gym Hero CSV file.')
  }
  const records = readCsv(text.replace(/^\uFEFF/, ''))
  const firstRow = records.findIndex((cells) =>
    cells.some((cell) => cell.trim()),
  )
  if (firstRow < 0) {
    throw new Error('This CSV is empty.')
  }
  const headers = records[firstRow].map((header) => header.trim())
  const missing = requiredColumns.filter((column) => !headers.includes(column))
  if (missing.length > 0 || new Set(headers).size !== headers.length) {
    throw new Error(
      'This file does not have the expected Gym Hero CSV columns.',
    )
  }

  const workoutRows = new Map()
  const rawRows = []
  for (let index = firstRow + 1; index < records.length; index++) {
    const cells = records[index]
    if (!cells.some((cell) => cell !== '')) {
      continue
    }
    if (cells.length !== headers.length) {
      throw new Error(
        `CSV record ${index + 1} has an unexpected number of fields.`,
      )
    }

    const row = Object.fromEntries(
      headers.map((header, position) => [header, cells[position]]),
    )
    const id = row['Workout #'].trim()
    if (!id) {
      throw new Error(`CSV record ${index + 1} is missing a workout number.`)
    }
    rawRows.push(row)
    if (!workoutRows.has(id)) {
      workoutRows.set(id, [])
    }
    workoutRows.get(id).push(row)
  }

  if (workoutRows.size === 0) {
    throw new Error('This CSV has no workouts to import.')
  }

  return {
    workouts: [...workoutRows].map(([id, rows]) => buildWorkout(id, rows)),
    source: { name, headers, rows: rawRows.length, rawRows },
  }
}

function familyKey(name) {
  const key = name
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return key || encodeURIComponent(name)
}

function newestFirst(a, b) {
  let order = b.date.localeCompare(a.date)
  if (order || !a.date) {
    return order
  }
  if (a.dateTime && b.dateTime) {
    order = Date.parse(b.dateTime) - Date.parse(a.dateTime)
  }
  return order || 0
}

function meaningfulGroup(group) {
  return group && group.trim().toLowerCase() !== 'none'
}

function addJournalNotes(notes, workout, exercise) {
  const text = exercise ? exercise.note : workout.note
  if (!text?.trim()) {
    return
  }
  notes.push({
    id: exercise ? `${workout.id}:${exercise.id}:note` : `${workout.id}:note`,
    workoutId: workout.id,
    title: workout.title,
    date: workout.date,
    text,
    source: workout.source,
    exerciseName: exercise?.name ?? null,
    variationId: exercise?.variantId ?? null,
    variantId: exercise?.variantId ?? null,
  })
}

function createVariant(id, name, familyOverrides, profile) {
  const override = Object.hasOwn(familyOverrides, id)
    ? familyOverrides[id]?.trim()
    : ''
  const movement = parseMovement(name)
  const defaultFamilyName = profile?.familyName?.trim() || movement.familyName
  const familyName = override || defaultFamilyName
  return {
    id,
    name,
    familyId: familyKey(familyName),
    familyName,
    defaultFamilyName,
    isOverridden: Boolean(override),
    muscleGroup: '',
    workoutCount: 0,
    setCount: 0,
    mostRecentDate: '',
    history: [],
    units: [],
    repTarget: movement.repTarget,
    setupTags: movement.setupTags,
  }
}

function addExercise(variants, exercise, workout, familyOverrides) {
  const variantId = exercise.variantId ?? exercise.name
  let variant = variants.get(variantId)
  if (!variant) {
    variant = createVariant(variantId, exercise.name, familyOverrides)
    variants.set(variantId, variant)
  }
  if (!variant.mostRecentDate) variant.mostRecentDate = workout.date
  if (!variant.muscleGroup && meaningfulGroup(exercise.muscleGroup)) {
    variant.muscleGroup = exercise.muscleGroup
  }
  if (variant.history.at(-1)?.workoutId !== workout.id) {
    variant.workoutCount++
  }
  variant.setCount += exercise.sets.length
  variant.history.push({
    workoutId: workout.id,
    exerciseId: exercise.id,
    title: workout.title,
    date: workout.date,
    note: workout.note,
    exerciseNote: exercise.note ?? '',
    gymId: workout.gymId ?? '',
    machineId: exercise.machineId ?? '',
    purpose: workout.purpose ?? '',
    source: workout.source,
    sets: exercise.sets,
  })
  for (const { unit } of exercise.sets) {
    if (unit && !variant.units.includes(unit)) {
      variant.units.push(unit)
    }
  }
}

function collectFamilies(variants) {
  const groups = new Map()
  for (const variant of variants) {
    let group = groups.get(variant.familyId)
    if (!group) {
      group = {
        id: variant.familyId,
        name: variant.familyName,
        variants: [],
        setCount: 0,
        workoutIds: new Set(),
        muscleGroups: new Set(),
      }
      groups.set(group.id, group)
    }
    group.variants.push(variant)
    group.setCount += variant.setCount
    for (const entry of variant.history) {
      group.workoutIds.add(entry.workoutId)
    }
    if (variant.muscleGroup) {
      group.muscleGroups.add(variant.muscleGroup)
    }
    variant.familyName = group.name
  }

  return [...groups.values()]
    .map(({ workoutIds, muscleGroups, ...group }) => ({
      ...group,
      workoutCount: workoutIds.size,
      muscleGroups: [...muscleGroups].sort(),
      variants: group.variants.sort(
        (a, b) => b.setCount - a.setCount || a.name.localeCompare(b.name),
      ),
    }))
    .sort((a, b) => b.setCount - a.setCount || a.name.localeCompare(b.name))
}

function applySetup(workout, { gymId, purpose, machineIds }) {
  return {
    ...workout,
    gymId,
    purpose,
    exercises: workout.exercises.map((exercise, index) => ({
      ...exercise,
      machineId: machineIds[index],
    })),
  }
}

function matchesImportedSetup(workout, setup) {
  return (
    setup.date === workout.date &&
    setup.dateTime === (workout.dateTime ?? '') &&
    setup.title === workout.title &&
    setup.variantIds.length === workout.exercises.length &&
    workout.exercises.every(
      (exercise, index) => exercise.variantId === setup.variantIds[index],
    )
  )
}

export function updateSetup(
  state,
  workout,
  { gymId = '', purpose = '', machineIds },
) {
  const local = workout.source === 'local'
  const current = local
    ? state.workouts.find((record) => record.id === workout.id)
    : workout
  if (!current || (!local && workout.source !== 'imported')) {
    throw new Error('This workout could not be found.')
  }
  if (
    typeof gymId !== 'string' ||
    (gymId && !(state.gyms ?? []).some((gym) => gym.id === gymId))
  ) {
    throw new Error('Choose a saved gym or clear the gym field.')
  }
  if (purpose !== '' && !isWorkoutPurpose(purpose)) {
    throw new Error('Choose a valid workout purpose.')
  }
  if (
    !Array.isArray(machineIds) ||
    machineIds.length !== current.exercises.length ||
    (local &&
      !current.exercises.every(
        (exercise, index) => exercise.id === workout.exercises[index]?.id,
      ))
  ) {
    throw new Error('The workout changed. Reopen it to edit its setup.')
  }
  const availableMachines = new Set(
    gymId
      ? (state.machines ?? [])
          .filter((machine) => machine.gymId === gymId)
          .map((machine) => machine.id)
      : [],
  )
  for (const id of machineIds) {
    if (id !== '' && !availableMachines.has(id)) {
      throw new Error('Choose machines at the selected gym or clear them.')
    }
  }

  if (local) {
    const updated = applySetup(current, {
      gymId,
      purpose: purpose || 'normal',
      machineIds,
    })
    return {
      ...state,
      workouts: state.workouts.map((record) =>
        record.id === current.id ? updated : record,
      ),
    }
  }

  return {
    ...state,
    importedSetups: {
      ...state.importedSetups,
      [workout.id]: {
        date: workout.date,
        dateTime: workout.dateTime ?? '',
        title: workout.title,
        variantIds: workout.exercises.map((exercise) => exercise.variantId),
        gymId,
        purpose,
        machineIds: [...machineIds],
      },
    },
  }
}

export function buildModel(
  imported,
  {
    workouts: localWorkouts = [],
    planState,
    familyOverrides = {},
    variantProfiles = {},
    gyms = [],
    machines = [],
    importedSetups = {},
  } = {},
) {
  const importedWorkouts = (imported?.workouts ?? []).map((workout) => {
    const setup = Object.hasOwn(importedSetups, workout.id)
      ? importedSetups[workout.id]
      : null
    return setup && matchesImportedSetup(workout, setup)
      ? applySetup(workout, setup)
      : workout
  })
  const workouts = [...localWorkouts, ...importedWorkouts].sort(newestFirst)
  const variantIndex = new Map()
  for (const [id, profile] of Object.entries(variantProfiles)) {
    variantIndex.set(
      id,
      createVariant(id, profile.name, familyOverrides, profile),
    )
  }
  const notes = []
  let setCount = 0
  for (const workout of workouts) {
    addJournalNotes(notes, workout)
    for (const exercise of workout.exercises) {
      setCount += exercise.sets.length
      addExercise(variantIndex, exercise, workout, familyOverrides)
      addJournalNotes(notes, workout, exercise)
    }
  }

  // A range created in Plans can be selected before its first workout.
  for (const template of planState?.templates ?? []) {
    for (const exercise of template.exercises) {
      const id = exercise.variantId ?? exercise.name
      if (id && !variantIndex.has(id))
        variantIndex.set(
          id,
          createVariant(id, exercise.name, familyOverrides, exercise),
        )
    }
  }
  const variants = [...variantIndex.values()].sort(
    (a, b) => b.setCount - a.setCount || a.name.localeCompare(b.name),
  )
  const families = collectFamilies(variants)
  return {
    workouts,
    source: imported?.source ?? null,
    families,
    variants,
    variantProfiles,
    gyms,
    machines,
    notes,
    stats: {
      workoutCount: workouts.length,
      setCount,
      variantCount: variants.length,
      familyCount: families.length,
      noteCount: notes.length,
      firstDate: workouts.findLast((workout) => workout.date)?.date ?? '',
      lastDate: workouts.find((workout) => workout.date)?.date ?? '',
    },
  }
}
