import { photoSource } from './photo.js'

const purposeCodes = new Set(['normal', 'deload', '1rm', 'trial', 'one-off'])
const sessionStatuses = new Set(['planned', 'completed'])

function isRecord(value) {
  if (value === null || typeof value !== 'object') return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function invalid(section) {
  throw new Error(`The backup contains an invalid ${section}.`)
}

function needRecord(value, section) {
  if (!isRecord(value)) invalid(section)
  return value
}

function needArray(value, section) {
  if (!Array.isArray(value)) invalid(section)
  return value
}

function text(value) {
  return typeof value === 'string'
}

function identifier(value) {
  return text(value) && Boolean(value.trim())
}

function optionalText(value, section) {
  if (value == null) return ''
  if (!text(value)) invalid(section)
  return value
}

function nullableNumber(value) {
  return value === null || Number.isFinite(value)
}

function validDate(value) {
  if (!text(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

function readPurpose(value, section) {
  if (value === undefined) return 'normal'
  if (!purposeCodes.has(value)) invalid(section)
  return value
}

function readPhoto(value, section) {
  if (value === undefined || value === '') return ''
  if (!text(value) || value !== value.trim() || !photoSource(value))
    invalid(section)
  return value
}

function readLink(value, section) {
  const link = optionalText(value, section)
  if (!link) return ''
  let url
  try {
    url = new URL(link)
  } catch {
    invalid(section)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') invalid(section)
  return url.href
}

function uniqueRecords(value, clean, section) {
  const ids = new Set()
  return needArray(value, section).map((item) => {
    const record = clean(item)
    if (ids.has(record.id)) invalid(section)
    ids.add(record.id)
    return record
  })
}

function readCsv(value) {
  if (value === null) return null
  if (!isRecord(value) || !text(value.name) || !text(value.text)) {
    invalid('CSV attachment')
  }
  return { name: value.name, text: value.text }
}

function readLoad(value, section) {
  const { reps, weight, unit } = needRecord(value, section)
  if (!nullableNumber(reps) || !nullableNumber(weight) || !text(unit)) {
    invalid(section)
  }
  return { reps, weight, unit }
}

function readSet(value, section, requireNumber) {
  const load = readLoad(value, section)
  const { number, drops = [] } = value
  if ((requireNumber || number !== undefined) && !nullableNumber(number)) {
    invalid(section)
  }
  return {
    ...load,
    ...(number === undefined ? {} : { number }),
    drops: needArray(drops, section).map((drop) => readLoad(drop, section)),
  }
}

function readExercise(value, section, isWorkout) {
  const { id, variantId, name, sets } = needRecord(value, section)
  if (!identifier(id) || !identifier(variantId) || !identifier(name)) {
    invalid(section)
  }
  return {
    id,
    variantId,
    name,
    ...(value.movement === undefined
      ? {}
      : { movement: optionalText(value.movement, section) }),
    ...(value.repTarget === undefined
      ? {}
      : { repTarget: optionalText(value.repTarget, section) }),
    note: optionalText(value.note, section),
    muscleGroup: optionalText(value.muscleGroup, section),
    machineId: optionalText(value.machineId, section),
    familyName: optionalText(value.familyName, section),
    sets: needArray(sets, section).map((set) =>
      readSet(set, section, isWorkout),
    ),
  }
}

function readWorkout(value) {
  const section = 'workout'
  const {
    id,
    date,
    title,
    note,
    source,
    exercises,
    durationSeconds = null,
  } = needRecord(value, section)
  if (
    !identifier(id) ||
    !validDate(date) ||
    !text(title) ||
    !text(note) ||
    source !== 'local' ||
    !nullableNumber(durationSeconds)
  ) {
    invalid(section)
  }
  return {
    id,
    date,
    title,
    note,
    source,
    durationSeconds,
    purpose: readPurpose(value.purpose, section),
    gymId: optionalText(value.gymId, section),
    plannedSessionId: optionalText(value.plannedSessionId, section),
    link: readLink(value.link, section),
    exercises: uniqueRecords(
      exercises,
      (exercise) => readExercise(exercise, section, true),
      section,
    ),
  }
}

function readFamilyOverrides(value) {
  const section = 'exercise grouping'
  return Object.fromEntries(
    Object.entries(needRecord(value, section)).map(([id, name]) => {
      if (!identifier(id) || !text(name)) invalid(section)
      return [id, name]
    }),
  )
}

function readGym(value) {
  const section = 'gym'
  const { id, name, location } = needRecord(value, section)
  if (!identifier(id) || !identifier(name)) invalid(section)
  return { id, name, location: optionalText(location, section) }
}

function readMachine(value) {
  const section = 'machine'
  const { id, gymId, name, variationIds = [] } = needRecord(value, section)
  if (!identifier(id) || !identifier(gymId) || !identifier(name))
    invalid(section)
  const assignments = needArray(variationIds, section)
  if (!assignments.every(identifier)) invalid(section)
  return {
    id,
    gymId,
    name,
    description: optionalText(value.description, section),
    type: optionalText(value.type, section),
    cableTension: optionalText(value.cableTension, section),
    photo: readPhoto(value.photo, 'machine photo'),
    variationIds: [...new Set(assignments)],
  }
}

function readProfileMap(value) {
  const section = 'exercise variation profile'
  return Object.fromEntries(
    Object.entries(needRecord(value, section)).map(([id, profile]) => {
      if (!identifier(id)) invalid(section)
      needRecord(profile, section)
      return [
        id,
        {
          name: optionalText(profile.name, section),
          familyName: optionalText(profile.familyName, section),
          description: optionalText(profile.description, section),
          photo: readPhoto(profile.photo, 'exercise variation photo'),
        },
      ]
    }),
  )
}

function readImportedSetups(value, gyms, machines) {
  const section = 'historical workout setup'
  const gymIds = new Set(gyms.map((gym) => gym.id))
  const machineGyms = new Map(
    machines.map((machine) => [machine.id, machine.gymId]),
  )
  return Object.fromEntries(
    Object.entries(needRecord(value, section)).map(([id, record]) => {
      const { date, dateTime, title, variantIds, machineIds, gymId, purpose } =
        needRecord(record, section)
      if (
        !id.startsWith('gym-hero:') ||
        !text(date) ||
        !text(dateTime) ||
        !text(title) ||
        !needArray(variantIds, section).every(identifier) ||
        needArray(machineIds, section).length !== variantIds.length ||
        (gymId !== '' && !gymIds.has(gymId)) ||
        !machineIds.every(
          (machine) =>
            machine === '' || (gymId && machineGyms.get(machine) === gymId),
        ) ||
        (purpose !== '' && !purposeCodes.has(purpose))
      )
        invalid(section)
      return [
        id,
        {
          date,
          dateTime,
          title,
          variantIds: [...variantIds],
          machineIds: [...machineIds],
          gymId,
          purpose,
        },
      ]
    }),
  )
}

function readTemplate(value) {
  const section = 'workout template'
  const { id, title, exercises } = needRecord(value, section)
  if (!identifier(id) || !identifier(title)) invalid(section)
  return {
    id,
    title,
    gymId: optionalText(value.gymId, section),
    note: optionalText(value.note, section),
    purpose: readPurpose(value.purpose, section),
    exercises: uniqueRecords(
      exercises,
      (exercise) => readExercise(exercise, section, false),
      section,
    ),
  }
}

function readSession(value, sessionIds) {
  const section = 'planned session'
  const { id, title, date, status } = needRecord(value, section)
  if (
    !identifier(id) ||
    !identifier(title) ||
    !validDate(date) ||
    !sessionStatuses.has(status) ||
    sessionIds.has(id)
  ) {
    invalid(section)
  }
  sessionIds.add(id)
  return {
    id,
    title,
    date,
    status,
    purpose: readPurpose(value.purpose, section),
    templateId: optionalText(value.templateId, section),
    workoutId: optionalText(value.workoutId, section),
  }
}

function readBlock(value, sessionIds) {
  const section = 'training block'
  const {
    id,
    title,
    startDate,
    weeks,
    kind,
    deloadWeeks = [],
    sessions,
  } = needRecord(value, section)
  if (
    !identifier(id) ||
    !identifier(title) ||
    !validDate(startDate) ||
    !Number.isInteger(weeks) ||
    weeks < 1 ||
    weeks > 52 ||
    (kind !== undefined && kind !== 'single' && kind !== 'block')
  ) {
    invalid(section)
  }
  if (
    !needArray(deloadWeeks, section).every(
      (week) => Number.isInteger(week) && week > 0 && week <= weeks,
    )
  ) {
    invalid(section)
  }
  return {
    id,
    title,
    startDate,
    weeks,
    ...(kind === undefined ? {} : { kind }),
    deloadWeeks: [...new Set(deloadWeeks)],
    sessions: needArray(sessions, section).map((session) =>
      readSession(session, sessionIds),
    ),
  }
}

function readPlans(value) {
  const section = 'workout plan'
  const { templates = [], blocks = [] } = needRecord(value, section)
  const sessionIds = new Set()
  return {
    templates: uniqueRecords(templates, readTemplate, section),
    blocks: uniqueRecords(
      blocks,
      (block) => readBlock(block, sessionIds),
      section,
    ),
  }
}

export function validateBackup(backup) {
  if (!isRecord(backup) || ![1, 2].includes(backup.version)) {
    throw new Error('Choose a Workset JSON backup.')
  }
  const {
    gyms = [],
    machines = [],
    planState = {},
    lastGymId,
    variantProfiles = {},
    importedSetups = {},
  } = backup.version === 2 ? backup : {}
  const savedGyms = uniqueRecords(gyms, readGym, 'gym')
  const savedMachines = uniqueRecords(machines, readMachine, 'machine')
  return {
    csv: readCsv(backup.csv),
    workouts: uniqueRecords(backup.workouts, readWorkout, 'workout'),
    familyOverrides: readFamilyOverrides(backup.familyOverrides),
    gyms: savedGyms,
    machines: savedMachines,
    importedSetups: readImportedSetups(
      importedSetups,
      savedGyms,
      savedMachines,
    ),
    planState: readPlans(planState),
    lastGymId: optionalText(lastGymId, 'last gym'),
    variantProfiles: readProfileMap(variantProfiles),
  }
}
