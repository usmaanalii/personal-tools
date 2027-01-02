// Gyms and equipment are independent of a movement. A particular exercise
// references the station that supplied its loads.
export type Gym = { id: string; name: string; location?: string }
export type Machine = {
  id: string
  gymId: string
  name: string
  description?: string
  type?: string
  cableTension?: string
  photo?: string
  variationIds?: string[]
}

export const workoutPurposes = [
  'normal',
  'deload',
  '1rm',
  'trial',
  'one-off',
] as const
export type WorkoutPurpose = (typeof workoutPurposes)[number]
export type SourceRow = Record<string, string>
export type Load = { reps: number | null; weight: number | null; unit: string }
export type TrainingSet = Load & {
  // Rest is measured immediately before this set. Drops share their parent.
  restTargetSeconds?: number
  restSeconds?: number
  restNote?: string
  number?: number | null
  drops?: Load[]
  raw?: SourceRow
}

export type Exercise = {
  restTargetSeconds?: number
  id: string
  variantId: string
  name: string
  movement?: string
  repTarget?: string
  familyName?: string
  muscleGroup?: string
  machineId?: string
  note?: string
  sets: TrainingSet[]
}

export type Workout = {
  id: string
  title: string
  date: string
  note: string
  source: 'local' | 'imported'
  exercises: Exercise[]
  durationSeconds: number | null
  link: string
  purpose?: WorkoutPurpose | ''
  gymId?: string
  plannedSessionId?: string
  dateTime?: string
  gymHeroId?: string
  raw?: SourceRow | null
}
export type HistoryEntry = Pick<
  Workout,
  'title' | 'date' | 'note' | 'source'
> & {
  workoutId: string
  exerciseId: string
  exerciseNote: string
  gymId: string
  machineId: string
  purpose: WorkoutPurpose | ''
  sets: TrainingSet[]
}
export type VariantProfile = {
  name: string
  familyName?: string
  description?: string
  photo?: string
}
export type Variant = {
  id: string
  name: string
  familyId: string
  familyName: string
  defaultFamilyName: string
  isOverridden: boolean
  muscleGroup: string
  workoutCount: number
  setCount: number
  mostRecentDate: string
  history: HistoryEntry[]
  units: string[]
  repTarget: string
  setupTags: string[]
}
export type Family = {
  id: string
  name: string
  variants: Variant[]
  setCount: number
  workoutCount: number
  muscleGroups: string[]
}
export type Template = {
  id: string
  title: string
  gymId: string
  note: string
  purpose: WorkoutPurpose
  exercises: Exercise[]
}
export const sessionStatuses = ['planned', 'completed'] as const
export const blockKinds = ['single', 'block'] as const
export type PlannedSession = {
  id: string
  title: string
  date: string
  status: (typeof sessionStatuses)[number]
  purpose: WorkoutPurpose
  templateId: string
  workoutId: string
}
export type TrainingBlock = {
  id: string
  title: string
  startDate: string
  weeks: number
  kind?: (typeof blockKinds)[number]
  deloadWeeks: number[]
  sessions: PlannedSession[]
}
export type PlanState = {
  templates: Template[]
  blocks: TrainingBlock[]
}
export type WorkoutSetup = {
  gymId: string
  purpose: WorkoutPurpose | ''
  machineIds: string[]
}
export type ImportedSetup = WorkoutSetup & {
  date: string
  dateTime: string
  title: string
  variantIds: string[]
}
export type Prefill = {
  date?: string
  title: string
  purpose: WorkoutPurpose
  plannedSessionId: string
  gymId?: string
  note: string
  exercises: Array<{
    restTargetSeconds?: number
    name: string
    familyName: string
    machineId: string
    note: string
    fromPlan: boolean
    folded: boolean
    sets: TrainingSet[]
  }>
}

export type ArchiveRecords = {
  csv?: { name: string; text: string } | null
  workouts: Workout[]
  importedSetups: Record<string, ImportedSetup>
  familyOverrides: Record<string, string>
  variantProfiles: Record<string, VariantProfile>
  gyms: Gym[]
  machines: Machine[]
  lastGymId: string
  planState: PlanState
}
export type ArchiveState = ArchiveRecords & {
  sync?: {
    revision: number
    dirty: boolean
    base?: ArchiveRecords
  }
}
