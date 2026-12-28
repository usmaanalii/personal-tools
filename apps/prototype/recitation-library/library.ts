import { parseReference } from '@prototype/src/features/quran/aayah-reference'
import type { Chapter } from '@prototype/src/features/quran/quran-api'

export function parseSelection(
  chapters: readonly Chapter[],
  input: string,
  surah?: number,
) {
  const ref = parseReference(surah === undefined ? input : `${surah}:${input}`)

  if (!ref) return undefined

  const chapter = chapters.find(({ id }) => id === ref[0])

  return chapter && ref[1] <= chapter.verses ? ref : undefined
}

type Passage = Readonly<{
  surah: number
  first: number
  last: number
}>

type Recording = Readonly<{
  source: string
  passages: readonly Passage[]
}>

export function getRecordings<T extends Recording>(
  recordings: readonly T[],
  surah: number,
  aayah?: number,
) {
  return recordings.flatMap((recording) => {
    const matches = recording.passages.filter(
      (range) =>
        range.surah === surah &&
        (aayah === undefined || (range.first <= aayah && aayah <= range.last)),
    )

    return matches.length ? [{ recording, matches }] : []
  })
}
