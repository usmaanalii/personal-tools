import { z } from 'zod'
import type { Chapter } from '@prototype/src/features/quran/quran-api'
import { createStore, update, values } from 'idb-keyval'
import { checkSpace, database, getRangeSchema } from './links'

const store = createStore(`${database}-memos`, 'originals')

export function getMemoSchema(chapters: readonly Chapter[], duration: number) {
  const passage = getRangeSchema(chapters).safeExtend({
    seconds: z
      .number()
      .nonnegative()
      .lt(duration, 'Choose a start before the end of the recording.')
      .optional(),
  })

  return z.object({
    version: z.literal(1),
    id: z.hash('sha256'),
    date: z.union([z.iso.date(), z.literal('')]),
    place: z.string().trim(),
    reciter: z.string().trim(),
    passages: z.array(passage).nonempty(),
  })
}

export async function getMemoId(file: File) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export async function restoreMemo(
  chapters: readonly Chapter[],
  file: File,
  duration: number,
  backup: string,
) {
  const memo = getMemoSchema(chapters, duration).parse(JSON.parse(backup))

  if (memo.id !== (await getMemoId(file)))
    throw new Error('Choose the original M4A for this backup.')

  return buildOriginal(memo, file)
}

export type Memo = z.infer<ReturnType<typeof getMemoSchema>>

export function getPassageLabel(range: Memo['passages'][number]) {
  return `${range.surah}:${range.first}${range.first === range.last ? '' : `–${range.last}`}`
}

const cleanupSchema = z.object({
  start: z.number().nonnegative(),
  end: z.number().positive(),
  reduceNoise: z.boolean(),
  bytes: z.instanceof(ArrayBuffer),
})

export type Cleanup = z.infer<typeof cleanupSchema>

export function getPlaybackAudio(file: File, cleanup?: Cleanup) {
  if (!cleanup) return file

  return new Blob([cleanup.bytes], { type: 'audio/wav' })
}

export function getPlaybackTime(
  seconds: number,
  trim?: Pick<Cleanup, 'start' | 'end'>,
) {
  if (!trim) return seconds
  if (seconds < trim.start || seconds >= trim.end) return undefined

  return seconds - trim.start
}

export function buildOriginal(
  memo: Memo,
  file: File,
  cleanup?: Cleanup,
  revision?: string,
) {
  const passages = memo.passages.map((range) => ({
    ...range,
    key: crypto.randomUUID(),
  }))
  const markers = passages.flatMap((range) => {
    if (range.seconds === undefined) return []

    const seconds = getPlaybackTime(range.seconds, cleanup)

    if (seconds === undefined) return []

    return [{ key: range.key, label: getPassageLabel(range), seconds }]
  })

  return {
    memo,
    file,
    cleanup,
    revision,
    source: memo.reciter || file.name,
    passages,
    markers,
  }
}

export type Original = ReturnType<typeof buildOriginal>

export function findOriginals<
  T extends { readonly memo: Pick<Memo, 'date' | 'place'> },
>(items: readonly T[], query: string) {
  const term = query.trim().toLowerCase()

  return items
    .filter(
      ({ memo }) =>
        memo.date.includes(term) || memo.place.toLowerCase().includes(term),
    )
    .sort((a, b) => b.memo.date.localeCompare(a.memo.date))
}

const storedRevision = z.object({ revision: z.uuid().optional() })

export async function loadMemos(chapters: readonly Chapter[]) {
  const saved = storedRevision.extend({
    memo: getMemoSchema(chapters, Infinity),
    bytes: z.instanceof(ArrayBuffer),
    name: z.string(),
    cleanup: cleanupSchema.optional(),
  })
  const items = await values<unknown>(store)

  return items.map((item) => {
    const { memo, bytes, name, cleanup, revision } = saved.parse(item)

    return buildOriginal(
      memo,
      new File([bytes], name, { type: 'audio/mp4' }),
      cleanup,
      revision,
    )
  })
}

export class RecordingChanged extends Error {}

export async function saveMemo(
  memo: Memo,
  file: File,
  previous?: Original,
  cleanup?: Cleanup,
) {
  const extraAudio =
    (cleanup?.bytes.byteLength ?? 0) -
    (previous?.cleanup?.bytes.byteLength ?? 0)

  await checkSpace(
    (previous ? 0 : file.size) +
      Math.max(0, extraAudio) +
      new Blob([JSON.stringify(memo)]).size,
  )

  const bytes = await file.arrayBuffer()
  const revision = crypto.randomUUID()

  await update<unknown>(
    memo.id,
    (current) => {
      if (current && !previous)
        throw new Error('Already saved. Open Recordings to edit this original.')

      if (
        previous &&
        (!current ||
          storedRevision.parse(current).revision !== previous.revision)
      )
        throw new RecordingChanged(
          'Recording changed. Reload to see the latest edits.',
        )

      return { memo, bytes, name: file.name, cleanup, revision }
    },
    store,
  )

  return buildOriginal(memo, file, cleanup, revision)
}
