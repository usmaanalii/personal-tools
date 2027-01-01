import { maxRest } from './rest.ts'
import { z } from 'zod'
import {
  workoutPurposes,
  type WorkoutPurpose,
  type Variant,
  type TrainingSet,
  type Prefill,
  type Template,
  type Load,
} from './model.ts'
import { resolveRange } from './ranges.ts'

const defaultDraftKey = 'workset.workout-draft.v1'
let draftKey = defaultDraftKey
export const purposes: Record<WorkoutPurpose, string> = {
  normal: 'Normal',
  deload: 'Deload',
  '1rm': '1RM test',
  trial: 'Equipment trial',
  'one-off': 'One-off',
}
const id = () => crypto.randomUUID()
const loadSchema = z.object({
  key: z.string().default(id),
  reps: z.string(),
  weight: z.string(),
  unit: z.enum(['kg', 'lb']),
  unitEdited: z.boolean().default(false),
})
const seconds = z.int().min(0).max(maxRest).optional()
const setSchema = loadSchema.extend({
  restTargetSeconds: seconds,
  restSeconds: seconds,
  restNote: z.string().optional(),
  timer: z.object({ started: z.number(), extension: seconds }).optional(),
  drops: z.array(loadSchema).default([]),
})
const exerciseSchema = z.object({
  restTargetSeconds: seconds,
  key: z.string().default(id),
  name: z.string(),
  machineId: z.string().default(''),
  familyName: z.string().default(''),
  fromPlan: z.boolean().default(false),
  folded: z.boolean().default(false),
  note: z.string().default(''),
  sets: z.array(setSchema).min(1),
  custom: z.string().optional(),
  search: z.string().optional(),
})
export const draftSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  gymId: z.string(),
  purpose: z.enum(workoutPurposes),
  plannedSessionId: z.string(),
  note: z.string(),
  exercises: z.array(exerciseSchema).min(1),
})
export type Draft = z.infer<typeof draftSchema>
export type DraftExercise = z.infer<typeof exerciseSchema>
export type DraftSet = z.infer<typeof setSchema>
export type DraftLoad = z.infer<typeof loadSchema>
let memory: Draft | undefined

// Bind the draft to the same owner as IndexedDB before mounting the logger.
export function setDraftOwner(ownerId?: string) {
  const key = ownerId ? defaultDraftKey + ':' + ownerId : defaultDraftKey
  if (draftKey !== key) memory = undefined
  draftKey = key
}

export function today(now: Date) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

export function newLoad(unit = 'kg', load?: Load): DraftLoad {
  return {
    key: id(),
    reps: String(load?.reps ?? ''),
    weight: String(load?.weight ?? ''),
    unit: (load?.unit || unit) === 'lb' ? 'lb' : 'kg',
    unitEdited: Boolean(load?.unit),
  }
}
export function newSet(unit = 'kg', set?: TrainingSet): DraftSet {
  return {
    ...newLoad(unit, set),
    restTargetSeconds: set?.restTargetSeconds,
    drops: set?.drops?.map((d) => newLoad(set.unit, d)) ?? [],
  }
}
export function newExercise(name = '', machineId = ''): DraftExercise {
  return {
    key: id(),
    name,
    machineId,
    familyName: '',
    note: '',
    folded: false,
    fromPlan: false,
    sets: [newSet()],
  }
}
export function createDraft(gymId: string, plan?: Prefill): Draft {
  return {
    id: 'local:' + id(),
    title: plan?.title ?? '',
    date: plan?.date || today(new Date()),
    purpose: plan?.purpose ?? 'normal',
    plannedSessionId: plan?.plannedSessionId ?? '',
    gymId: plan?.gymId ?? gymId,
    note: plan?.note ?? '',
    exercises: plan?.exercises.length
      ? plan.exercises.map((e) => ({
          ...newExercise(),
          ...e,
          sets: e.sets.length
            ? e.sets.map((s) => newSet(s.unit, s))
            : [newSet()],
        }))
      : [newExercise()],
  }
}

export function readDraft() {
  if (memory) return memory
  try {
    const parsed = draftSchema.safeParse(
      JSON.parse(localStorage.getItem(draftKey) ?? 'null'),
    )
    return parsed.data
  } catch {
    return undefined
  }
}
export function storeDraft(value: Draft) {
  memory = value
  try {
    localStorage.setItem(draftKey, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
export function discardDraft() {
  memory = undefined
  try {
    localStorage.removeItem(draftKey)
  } catch {
    /* Memory-only session. */
  }
}

export const hasLoad = (row: DraftLoad) => row.weight !== '' || row.reps !== ''
export const hasValues = (set: DraftSet) =>
  hasLoad(set) || set.drops.some(hasLoad)
export const started = (e: DraftExercise) =>
  Boolean(e.name || e.note.trim() || e.sets.some(hasValues))
export const hasDraft = (d: Draft) =>
  Boolean(
    d.title.trim() ||
      d.note.trim() ||
      d.purpose !== 'normal' ||
      d.plannedSessionId ||
      d.exercises.some(started),
  )

export function identity(e: DraftExercise, variants: Variant[]) {
  const raw = variants.find((v) => v.id === e.name)
  if (raw) return { movement: raw.familyName, repTarget: raw.repTarget }
  const parsed = resolveRange(variants, e.name)
  return {
    movement: e.familyName || parsed.movement,
    repTarget: parsed.repTarget,
  }
}
export function lastEntry(e: DraftExercise, d: Draft, variants: Variant[]) {
  if (!e.name) return
  const { movement, repTarget } = identity(e, variants)
  const entries = variants
    .filter((v) => v.familyName === movement && v.repTarget === repTarget)
    .flatMap((v) => v.history)
    .filter((h) => h.date && h.date <= d.date && h.machineId === e.machineId)
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    entries.find((h) => h.gymId === d.gymId) ??
    entries.find((h) => !h.gymId && !e.machineId)
  )
}

export function applyUnit(e: DraftExercise, d: Draft, variants: Variant[]) {
  const unit = lastEntry(e, d, variants)?.sets.find(
    (s) => s.weight !== null,
  )?.unit
  const preferred = unit === 'lb' ? 'lb' : 'kg'
  return {
    ...e,
    sets: e.sets.map(
      (s): DraftSet =>
        s.unitEdited || hasValues(s) ? s : { ...s, unit: preferred },
    ),
  }
}

function recordLoad(l: DraftLoad): Load {
  return {
    reps: l.reps === '' ? null : Number(l.reps),
    weight: l.weight === '' ? null : Number(l.weight),
    unit: l.unit,
  }
}
export function draftRecord(
  d: Draft,
  variants: Variant[],
  kind: 'workout' | 'template' = 'workout',
): Template {
  return {
    id: d.id,
    title: d.title.trim() || 'Workout',
    gymId: d.gymId,
    purpose: d.purpose,
    note: d.note,
    exercises: d.exercises.filter(started).map((e) => ({
      ...(e.restTargetSeconds === undefined
        ? {}
        : { restTargetSeconds: e.restTargetSeconds }),
      id: d.id + ':exercise:' + e.key,
      name: e.name,
      variantId: e.name,
      ...identity(e, variants),
      muscleGroup: variants.find((v) => v.id === e.name)?.muscleGroup || '',
      machineId: e.machineId,
      familyName: e.familyName,
      note: e.note,
      sets: e.sets
        .filter((s) => hasValues(s) || kind === 'template')
        .map((s, index) => {
          const target =
            s.restTargetSeconds ?? (index > 0 ? e.restTargetSeconds : undefined)
          return {
            ...recordLoad(s),
            number: index + 1,
            drops: s.drops.filter(hasLoad).map(recordLoad),
            ...(target === undefined ? {} : { restTargetSeconds: target }),
            ...(kind === 'workout' && s.restSeconds !== undefined
              ? { restSeconds: s.restSeconds }
              : {}),
            ...(kind === 'workout' && s.restNote?.trim()
              ? { restNote: s.restNote.trim() }
              : {}),
          }
        }),
    })),
  }
}
