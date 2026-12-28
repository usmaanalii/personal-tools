import type { MemorizationPassage, WordRef, PositionEvent } from '@tilawa/core'
import type {
  MushafSource,
  WordReference,
} from '../src/features/mushaf/mushaf-source'
import { getQulPassagePage } from '../src/features/mushaf/qul-passage-page'
import { getAayahs, reference } from './reference'

export function getObservation(event: PositionEvent) {
  return event.state === 'locked' ? event.observed[0]?.word : undefined
}

export function buildPlan(
  selection: MemorizationPassage | number,
  edition: MushafSource['edition'],
  endPage?: number,
) {
  const pageOf = (word: WordReference) =>
    getQulPassagePage(
      word,
      edition === 'foundation-1441h' ? 'qul-1421h' : edition,
    )
  const lines =
    typeof selection === 'number'
      ? reference.packedAyahs.filter(([s, a]) => {
          const page = pageOf(`${s}:${a}:1`)

          return page >= selection && page <= (endPage ?? selection)
        })
      : getAayahs(selection.surah).slice(
          selection.fromAyah - 1,
          selection.toAyah,
        )
  const first = lines[0]
  const last = lines.at(-1)

  if (!first || !last) throw new Error('No words in selection')

  const passage =
    first[0] === last[0]
      ? { surah: first[0], fromAyah: first[1], toAyah: last[1] }
      : null
  const words = lines
    .flatMap(([s, a, ids]) =>
      ids.map((_, i): WordReference => `${s}:${a}:${i + 1}`),
    )
    .filter((word) => word !== '37:130:4')

  return {
    words,
    pageOf,
    passage,
    verses: lines.map(([surah, ayah]) => ({ surah, ayah })),
  }
}

export type Plan = ReturnType<typeof buildPlan>
export type Progress = {
  readonly through: number
  readonly current: WordReference | undefined
  readonly hint?: WordReference
}

export const initialProgress: Progress = { through: -1, current: undefined }

export function getProgress(
  plan: Plan,
  previous: Progress,
  word: WordRef | undefined | 'hint',
): Progress {
  if (word === 'hint') {
    const through = previous.through + 1
    const hint = plan.words[through]

    return hint ? { ...previous, through, hint } : previous
  }

  if (!word) return { ...previous, current: undefined }

  // Tilawa splits the final printed word of 37:130 into two observations.
  const joined = word.surah === 37 && word.ayah === 130
  const number = joined && word.word >= 3 ? word.word - 1 : word.word
  const current: WordReference = `${word.surah}:${word.ayah}:${number}`
  const index = plan.words.indexOf(current)

  if (index < 0) return { ...previous, current: undefined }
  if (index < previous.through) return { ...previous, current }

  return { through: Math.max(previous.through, index), current }
}
