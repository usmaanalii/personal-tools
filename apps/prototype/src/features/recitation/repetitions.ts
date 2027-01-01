import type { Plan, Progress } from './recall'

export const repetitionCounts = [2, 3, 4, 5]
export const defaultRepetitions = 3

export const aayahRounds = [
  '1 of 3 · Read aloud',
  '2 of 3 · Fill the gaps',
  '3 of 3 · Recite from memory',
]

export function isGap(round: number, marked: boolean) {
  return round === 3 || (round === 2 && marked)
}

export const initialProgress: Progress = { through: -1, current: undefined }

export function getHint(words: Plan['words'], previous: Progress) {
  const through = previous.through + 1
  const hint = words[through]

  return hint ? { ...previous, through, hint } : previous
}
