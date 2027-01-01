import { maxRest } from './rest.ts'
import { z } from 'zod'
import {
  blockKinds,
  sessionStatuses,
  workoutPurposes,
  type ArchiveRecords,
} from './model.ts'
import { photoSource } from './photo.ts'

function invalid(section: string): never {
  throw new Error(`The backup contains an invalid ${section}.`)
}

function read<T>(schema: z.ZodType<T>, value: unknown, section: string): T {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  const path = parsed.error.issues[0]?.path ?? []
  if (path.includes('photo'))
    invalid(
      section === 'machine' ? 'machine photo' : 'exercise variation photo',
    )
  if (section === 'training block' && path.includes('sessions'))
    invalid('planned session')
  invalid(section)
}

const dictionary = z.custom<Record<string, unknown>>((value) => {
  if (value === null || typeof value !== 'object') return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
})
const id = z.string().refine((value) => value.trim().length > 0)
const text = z
  .string()
  .nullish()
  .transform((value) => value ?? '')
const purpose = z.enum(workoutPurposes)
const photo = z
  .string()
  .default('')
  .refine(
    (value) =>
      !value || (value === value.trim() && Boolean(photoSource(value))),
  )
const link = text.pipe(
  z.union([z.literal(''), z.url({ protocol: /^https?$/, normalize: true })]),
)
export const csv = z.object({ name: z.string(), text: z.string() }).nullable()

// Exact labels, including "__proto__", are valid keys. Building a plain object
// from entries keeps them as own properties and avoids prototype setters.
function readMap<T>(
  value: unknown,
  schema: z.ZodType<T>,
  section: string,
): Record<string, T> {
  const entries = Object.entries(read(dictionary, value, section))
  return Object.fromEntries(
    entries.map(([key, item]) => [
      read(id, key, section),
      read(schema, item, section),
    ]),
  )
}

function unique(items: { id: string }[]) {
  return new Set(items.map((item) => item.id)).size === items.length
}

const load = z.object({
  reps: z.number().nullable(),
  weight: z.number().nullable(),
  unit: z.string(),
})
const seconds = z.int().min(0).max(maxRest).optional()
const templateFields = load.extend({
  number: z.number().nullable(),
  drops: load.array().default([]),
  restTargetSeconds: seconds,
})
const numberedSet = templateFields
  .extend({
    restSeconds: seconds,
    restNote: z.string().optional(),
  })
  .transform(({ restSeconds, restTargetSeconds, restNote, ...set }) => ({
    ...set,
    ...(restSeconds === undefined ? {} : { restSeconds }),
    ...(restTargetSeconds === undefined ? {} : { restTargetSeconds }),
    ...(restNote === undefined ? {} : { restNote }),
  }))
const templateSet = templateFields
  .partial({ number: true })
  .transform(({ number, restTargetSeconds, ...set }) => ({
    ...set,
    ...(number === undefined ? {} : { number }),
    ...(restTargetSeconds === undefined ? {} : { restTargetSeconds }),
  }))
const exerciseFields = {
  restTargetSeconds: seconds,
  id,
  variantId: id,
  name: id,
  note: text,
  muscleGroup: text,
  machineId: text,
  familyName: text,
  movement: z.string().nullish(),
  repTarget: z.string().nullish(),
}
function exerciseList<SetType>(set: z.ZodType<SetType>) {
  return z
    .object({ ...exerciseFields, sets: set.array() })
    .transform(({ movement, repTarget, restTargetSeconds, ...exercise }) => ({
      ...(restTargetSeconds === undefined ? {} : { restTargetSeconds }),
      ...exercise,
      ...(movement === undefined ? {} : { movement: movement ?? '' }),
      ...(repTarget === undefined ? {} : { repTarget: repTarget ?? '' }),
    }))
    .array()
    .refine(unique)
}
const workouts = z
  .object({
    id,
    date: z.iso.date(),
    title: z.string(),
    note: z.string(),
    source: z.literal('local'),
    durationSeconds: z.number().nullable().default(null),
    purpose: purpose.default('normal'),
    gymId: text,
    plannedSessionId: text,
    link,
    exercises: exerciseList(numberedSet),
  })
  .array()
  .refine(unique)
const gyms = z
  .object({ id, name: id, location: text })
  .array()
  .refine(unique)
  .default([])
const machines = z
  .object({
    id,
    gymId: id,
    name: id,
    description: text,
    type: text,
    cableTension: text,
    photo,
    variationIds: id
      .array()
      .default([])
      .transform((ids) => [...new Set(ids)]),
  })
  .array()
  .refine(unique)
  .default([])
const profile = z.object({
  name: text,
  familyName: text,
  description: text,
  photo,
})
const setup = z.object({
  date: z.string(),
  dateTime: z.string(),
  title: z.string(),
  variantIds: id.array(),
  machineIds: z.string().array(),
  gymId: z.string(),
  purpose: z.union([z.literal(''), purpose]),
})
const templates = z
  .object({
    id,
    title: id,
    gymId: text,
    note: text,
    purpose: purpose.default('normal'),
    exercises: exerciseList(templateSet),
  })
  .array()
  .refine(unique)
  .default([])
const session = z.object({
  id,
  title: id,
  date: z.iso.date(),
  status: z.enum(sessionStatuses),
  purpose: purpose.default('normal'),
  templateId: text,
  workoutId: text,
})
const blocks = z
  .object({
    id,
    title: id,
    startDate: z.iso.date(),
    weeks: z.int().min(1).max(52),
    kind: z.enum(blockKinds).optional(),
    deloadWeeks: z.int().positive().array().default([]),
    sessions: session.array(),
  })
  .refine(({ weeks, deloadWeeks }) =>
    deloadWeeks.every((week) => week <= weeks),
  )
  .transform(({ kind, deloadWeeks, ...block }) => ({
    ...block,
    ...(kind === undefined ? {} : { kind }),
    deloadWeeks: [...new Set(deloadWeeks)],
  }))
  .array()
  .refine(unique)
  .default([])

function readArchive(
  input: Record<string, unknown>,
  legacy: boolean,
): ArchiveRecords {
  const {
    gyms: g,
    machines: m,
    planState,
    variantProfiles = {},
    importedSetups = {},
    lastGymId,
  } = legacy ? {} : input
  const savedGyms = read(gyms, g, 'gym')
  const savedMachines = read(machines, m, 'machine')
  const gymIds = new Set(savedGyms.map((gym) => gym.id))
  const machineGyms = new Map(
    savedMachines.map((machine) => [machine.id, machine.gymId]),
  )
  const setups = readMap(importedSetups, setup, 'historical workout setup')
  for (const [key, { variantIds, machineIds, gymId }] of Object.entries(
    setups,
  )) {
    if (
      !key.startsWith('gym-hero:') ||
      machineIds.length !== variantIds.length ||
      (gymId && !gymIds.has(gymId)) ||
      machineIds.some(
        (machine) => machine && (!gymId || machineGyms.get(machine) !== gymId),
      )
    )
      invalid('historical workout setup')
  }
  const plan = read(dictionary.default({}), planState, 'workout plan')
  const savedBlocks = read(blocks, plan['blocks'], 'training block')
  if (!unique(savedBlocks.flatMap((block) => block.sessions)))
    invalid('planned session')
  return {
    workouts: read(workouts, input['workouts'], 'workout'),
    familyOverrides: readMap(
      input['familyOverrides'],
      z.string(),
      'exercise grouping',
    ),
    gyms: savedGyms,
    machines: savedMachines,
    importedSetups: setups,
    planState: {
      templates: read(templates, plan['templates'], 'workout template'),
      blocks: savedBlocks,
    },
    lastGymId: read(text, lastGymId, 'last gym'),
    variantProfiles: readMap(
      variantProfiles,
      profile,
      'exercise variation profile',
    ),
  }
}

// Sync and IndexedDB omit the CSV when using the bundled seed. An explicit
// null instead means the device deliberately uses no imported archive.
export function validateRecords(value: unknown): ArchiveRecords {
  const input = read(dictionary, value, 'archive')
  const records = readArchive(input, false)
  if (Object.hasOwn(input, 'csv'))
    records.csv = read(csv, input['csv'], 'CSV attachment')
  return records
}

export function validateBackup(
  value: unknown,
): ArchiveRecords & Required<Pick<ArchiveRecords, 'csv'>> {
  const parsed = dictionary.safeParse(value)
  if (
    !parsed.success ||
    (parsed.data['version'] !== 1 && parsed.data['version'] !== 2)
  ) {
    throw new Error('Choose a Workset JSON backup.')
  }
  const input = parsed.data
  return {
    csv: read(csv, input['csv'], 'CSV attachment'),
    ...readArchive(input, input['version'] === 1),
  }
}
