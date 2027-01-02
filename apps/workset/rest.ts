import type { TrainingSet } from './model.ts'
export const maxRest = 86400
export function duration(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function restLabel(
  set: Pick<TrainingSet, 'restSeconds' | 'restTargetSeconds' | 'restNote'>,
  defaultTarget?: number,
) {
  const target = set.restTargetSeconds ?? defaultTarget
  const actual = set.restSeconds
  if (actual === undefined)
    return [
      set.restTargetSeconds === undefined
        ? ''
        : 'Target rest ' + duration(set.restTargetSeconds),
      set.restNote,
    ]
      .filter(Boolean)
      .join(' · ')
  const delta = target === undefined ? 0 : actual - target
  return [
    'Rest ' + duration(actual),
    target !== undefined && delta !== 0
      ? (delta > 0 ? '+' : '−') +
        Math.abs(delta) +
        's ' +
        (delta > 0 ? 'over ' : 'under ') +
        duration(target)
      : '',
    set.restNote,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function elapsed(start: number, now: number) {
  return Math.max(0, Math.min(maxRest, Math.floor((now - start) / 1000)))
}
