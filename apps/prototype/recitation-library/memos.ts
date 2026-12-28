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

export function buildOriginal(memo: Memo, file: File) {
  const passages = memo.passages.map((range) => ({
    ...range,
    key: crypto.randomUUID(),
  }))
  const markers = passages.flatMap((range) =>
    range.seconds === undefined
      ? []
      : [
          {
            key: range.key,
            label: getPassageLabel(range),
            seconds: range.seconds,
          },
        ],
  )

  return {
    memo,
    file,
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

export async function loadMemos(chapters: readonly Chapter[]) {
  const saved = z.object({
    memo: getMemoSchema(chapters, Infinity),
    bytes: z.instanceof(ArrayBuffer),
    name: z.string(),
  })
  const items = await values<unknown>(store)

  return items.map((item) => {
    const { memo, bytes, name } = saved.parse(item)

    return buildOriginal(memo, new File([bytes], name, { type: 'audio/mp4' }))
  })
}

export async function saveMemo(memo: Memo, file: File, previous?: Memo) {
  await checkSpace(file.size + new Blob([JSON.stringify(memo)]).size)

  const bytes = await file.arrayBuffer()

  await update<unknown>(
    memo.id,
    (current) => {
      if (current && !previous)
        throw new Error('Already saved. Open Recordings to edit this original.')

      return { memo, bytes, name: file.name }
    },
    store,
  )
}
