import { z } from 'zod'
import { csv } from '../backup.ts'
import { parseGymHeroCsv } from '../data.ts'
import { equal } from '../sync.ts'
import type { ArchiveRecords, Workout } from '../model.ts'

type Attachment = NonNullable<ArchiveRecords['csv']>

export const storedImportSchema = z.strictObject({
  id: z.string().min(1),
  position: z.int(),
  record: z.record(z.string(), z.json()),
})

const decisionSchema = z.strictObject({
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  workoutId: z.string().min(1),
  base: z.int().nonnegative(),
  include: z.boolean(),
  pendingDuplicate: z.literal(true).optional(),
  mappings: z.record(z.string(), z.string().trim().min(1)),
})

export const receiptSchema = z.object({
  file: csv.unwrap(),
  digest: decisionSchema.shape.digest,
  decisions: decisionSchema.array(),
})

async function readSource(file: Attachment) {
  const bytes = new TextEncoder().encode(file.text)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const digest = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

  const decisions: z.output<typeof decisionSchema>[] = []

  return {
    file,
    digest,
    decisions,
    ...parseGymHeroCsv(file.text, file.name),
  }
}

type Source = Awaited<ReturnType<typeof readSource>>

export function reviewImport(
  sources: readonly Source[],
  input: z.input<typeof decisionSchema>,
) {
  const decision = decisionSchema.parse(input)
  const receipt = sources.find(({ digest }) => digest === decision.digest)
  const revisions = receipt?.decisions.filter(
    ({ workoutId }) => workoutId === decision.workoutId,
  )

  if (revisions?.length !== decision.base)
    throw new Error('Stale import review')

  const workout = receipt?.workouts.find(({ id }) => id === decision.workoutId)

  if (!workout) throw new Error('Missing source workout')

  const ids = new Set(workout.exercises.map(({ id }) => id))

  if (Object.keys(decision.mappings).some((id) => !ids.has(id))) {
    throw new Error('Exercise does not belong to this workout')
  }

  return sources.map((source) =>
    source.digest === decision.digest
      ? { ...source, decisions: [...source.decisions, decision] }
      : source,
  )
}

export async function restoreSource({
  file,
  digest,
  decisions,
}: z.output<typeof receiptSchema>) {
  const source = await readSource(file)

  if (source.digest !== digest) throw new Error('Import digest mismatch')

  return decisions.reduce(
    (previous, decision) => reviewImport(previous, decision),
    [source],
  )
}

function getContents({ source }: Source) {
  const groups = new Map<string, string[]>()
  const columns = source.headers.filter((key) => key !== 'Workout #').sort()

  for (const row of source.rawRows) {
    const id = row['Workout #']?.trim()

    if (!id) throw new Error('Missing source workout number')

    const rows = groups.get(id) ?? []
    rows.push(JSON.stringify(columns.map((key) => [key, row[key]])))
    groups.set(id, rows)
  }

  return new Map(Array.from(groups, ([id, rows]) => [id, JSON.stringify(rows)]))
}

function getOriginalIds(history: readonly Map<string, string>[]) {
  const original = new Map<string, string | null>()

  for (const contents of history) {
    const ids = new Map<string, string | null>()

    for (const [id, rows] of contents) {
      if (original.has(rows)) continue

      ids.set(rows, ids.has(rows) ? null : id)
    }

    for (const [rows, id] of ids) original.set(rows, id)
  }

  return original
}

export async function reconcileSource(
  records: Pick<ArchiveRecords, 'csv'>,
  seed: Attachment,
  sources: readonly Source[] = [],
  stored: readonly (Workout | z.output<typeof storedImportSchema>)[] = [],
) {
  if (records.csv === null) return { active: null, sources, unmatched: stored }

  const source = await readSource(records.csv ?? seed)
  const index = sources.findIndex((item) => item.digest === source.digest)
  const earlier = index < 0 ? sources : sources.slice(0, index)
  const current = sources[index] ?? source
  const contents = getContents(current)
  const history = earlier.map(getContents)
  const originalIds = getOriginalIds([...history, contents])
  const possibleDuplicates = new Map<string, string>()

  for (const [id, rows] of contents) {
    const original = originalIds.get(rows)

    if (original && original !== id) possibleDuplicates.set(id, original)
  }

  const saved = new Map(
    stored.map((item) => [item.id, 'record' in item ? item.record : item]),
  )

  if (saved.size !== stored.length) throw new Error('Duplicate stored workout')

  const decisions = new Map(
    current.decisions.map((item) => [item.workoutId, item]),
  )
  const excluded = current.workouts.filter(
    ({ id }) => decisions.get(id)?.include === false,
  )
  const candidates = current.workouts.filter(
    ({ id }) => decisions.get(id)?.include !== false,
  )
  const review = candidates.filter((workout) => {
    const { gymHeroId } = workout
    const existing = saved.get(workout.id)

    if (existing && !equal(existing, workout)) return true

    const decision = decisions.get(workout.id)

    if (decision?.include) return decision.pendingDuplicate === true

    const rows = gymHeroId && contents.get(gymHeroId)

    if (!gymHeroId || !rows) throw new Error('Missing import rows')

    if (originalIds.get(rows) !== gymHeroId) return true

    return history.some(
      (group) => group.has(gymHeroId) && group.get(gymHeroId) !== rows,
    )
  })
  const workouts = candidates
    .filter((item) => !review.includes(item))
    .map((workout) => {
      const decision = decisions.get(workout.id)

      if (!decision) return workout

      return {
        ...workout,
        exercises: workout.exercises.map((exercise) => ({
          ...exercise,
          variantId: decision.mappings[exercise.id] ?? exercise.variantId,
        })),
      }
    })

  const ids = new Set(current.workouts.map(({ id }) => id))

  return {
    active: { ...current, workouts, review, excluded, possibleDuplicates },
    unmatched: stored.filter(({ id }) => !ids.has(id)),
    sources: index < 0 ? [...sources, current] : sources,
  }
}
