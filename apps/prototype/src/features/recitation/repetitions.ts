import type { Plan, Progress } from './recall'

export const repetitionCounts = [2, 3, 4, 5]
export const defaultRepetitions = 3

export const aayahSteps = ['Read aloud', 'Fill the gaps', 'Recite from memory']
export const aayahRounds = aayahSteps.map(
  (step, index) => `${index + 1} of ${aayahSteps.length} · ${step}`,
)

export function isGap(round: number, marked: boolean) {
  return round === 3 || (round === 2 && marked)
}

export const initialProgress: Progress = { through: -1, current: undefined }

export function getHint(
  words: Plan['words'],
  previous: Progress,
  through = previous.through + 1,
) {
  const hint = words[through]

  return hint ? { ...previous, through, hint } : previous
}
