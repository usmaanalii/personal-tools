import { createStore, values, set, del, update, get } from 'idb-keyval'
import type { Take } from '../src/features/recitation/recognition'
import { getPassageLabel } from '../src/features/recitation/reference'

export type SavedTake = Take & {
  readonly checked?: boolean
  readonly page?: number
  readonly endPage?: number
  readonly id: number
  readonly decisions: Readonly<Record<string, 'Agree' | 'False alarm'>>
  readonly missed: readonly {
    readonly id: string
    readonly verse: string
    readonly word?: number
    readonly detail?: string
    readonly time: number
  }[]
}

const store = createStore('tilawa-lab', 'recordings')

export async function loadTakes() {
  const takes = await values<SavedTake>(store)

  return [...takes].reverse()
}

export function saveTake(take: SavedTake) {
  return set(take.id, take, store)
}

export type ReviewEdit = (current: SavedTake) => SavedTake

export async function updateReview(id: number, edit: ReviewEdit) {
  await update<SavedTake>(
    id,
    (current) => {
      if (!current) throw new Error('This take was deleted.')

      return edit(current)
    },
    store,
  )

  return get<SavedTake>(id, store)
}

export function deleteTake(id: number) {
  return del(id, store)
}

export function getDuration(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export function getTakeName(number: number) {
  return `Take ${String(number).padStart(2, '0')}`
}

export function getRecordingLabel(take: SavedTake) {
  if (take.page && take.endPage && take.endPage > take.page)
    return `Pages ${take.page}–${take.endPage}`

  return take.page ? `Page ${take.page}` : getPassageLabel(take.passage)
}
