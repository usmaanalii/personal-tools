import { parseGymHeroCsv } from '../data.ts'
import { equal } from '../sync.ts'
import type { ArchiveRecords, Workout } from '../model.ts'

type Attachment = NonNullable<ArchiveRecords['csv']>

async function readSource(file: Attachment) {
  const bytes = new TextEncoder().encode(file.text)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const digest = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

  return { file, digest, ...parseGymHeroCsv(file.text, file.name) }
}

type Source = Awaited<ReturnType<typeof readSource>>

function getContents(source: Source, id: string) {
  return JSON.stringify(
    source.source.rawRows.filter((row) => row['Workout #']?.trim() === id),
  )
}

export async function reconcileSource(
  records: Pick<ArchiveRecords, 'csv'>,
  seed: Attachment,
  sources: readonly Source[] = [],
  stored: readonly Workout[] = [],
) {
  if (records.csv === null) return { active: null, sources }

  const source = await readSource(records.csv ?? seed)
  const index = sources.findIndex((item) => item.digest === source.digest)
  const earlier = index < 0 ? sources : sources.slice(0, index)
  const current = sources[index] ?? source
  const review = current.workouts.filter((workout) => {
    const { gymHeroId } = workout
    const existing = stored.find((item) => item.id === workout.id)

    if (existing && !equal(existing, workout)) return true

    return (
      gymHeroId &&
      earlier.some((item) => {
        const previous = getContents(item, gymHeroId)

        return previous !== '[]' && previous !== getContents(current, gymHeroId)
      })
    )
  })
  const workouts = current.workouts.filter((item) => !review.includes(item))

  return {
    active: { ...current, workouts, review },
    sources: index < 0 ? [...sources, current] : sources,
  }
}
