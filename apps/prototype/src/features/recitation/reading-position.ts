import type { PositionCandidate, PositionEvent } from '@tilawa/core'
import type { WordReference } from '../mushaf/mushaf-source'
import {
  getProgress,
  initialProgress,
  type Plan,
  type Progress,
} from './recall'

const minimumConfidence = 0.7

function needsMoreEvidence({ confidence, support }: PositionCandidate) {
  return (
    confidence < minimumConfidence &&
    !!support &&
    support.matched * 2 < support.covered
  )
}

export type ReadingPosition = Progress & {
  readonly recovery?: {
    readonly through: number
    readonly remaining: 0 | 1 | 2
    readonly opening?: {
      readonly start: WordReference
      readonly matchedEnd?: Progress
    }
    readonly needsConfirmation?: boolean
  }
}

type ReadingPlan = Pick<Plan, 'words'>

export function getReadingUpdate(plan: ReadingPlan, event: PositionEvent) {
  const match = event.observed[0]
  const next = getProgress(plan, initialProgress, match?.word)
  const acquiringOpening =
    event.state === 'acquiring' &&
    match &&
    plan.words[0]?.startsWith(`${match.word.surah}:${match.word.ayah}:`) &&
    match.confidence >= minimumConfidence

  return {
    heardSpeech:
      !!match &&
      (event.state === 'locked' || acquiringOpening) &&
      !event.hold &&
      !!next.current &&
      !needsMoreEvidence(match),
    getPosition: (previous: ReadingPosition) =>
      getReadingPosition(plan, previous, event, next),
  }
}

function getReadingPosition(
  plan: ReadingPlan,
  previous: ReadingPosition,
  event: PositionEvent,
  next: Progress,
): ReadingPosition {
  const { recovery, ...confirmed } = previous
  const match = event.observed[0]

  if (!next.current || !match || event.hold) return confirmed

  const position = plan.words[previous.through]
  const aayah = `${match.word.surah}:${match.word.ayah}:`
  const expected = plan.words[previous.through + 1]
  const expectedAayah = expected?.startsWith(aayah)
  const strong = match.confidence >= minimumConfidence
  const {
    support,
    span: { start },
  } = match
  const needsConfirmation = needsMoreEvidence(match)
  const spanStart: WordReference = `${start.surah}:${start.ayah}:${start.word}`
  const endsOpening =
    previous.through === -1 &&
    expectedAayah &&
    !plan.words[next.through + 1]?.startsWith(aayah)

  if (event.state === 'acquiring' && endsOpening && strong)
    return {
      ...confirmed,
      recovery: {
        through: next.through,
        remaining: 2,
        opening: { start: spanStart },
      },
    }

  if (event.state !== 'locked') return confirmed

  if (next.through < previous.through && !position?.startsWith(aayah))
    return confirmed

  if (next.through <= previous.through)
    return needsConfirmation ? confirmed : next

  const startsHere = expected === spanStart
  const gap = next.current !== expected
  const complete = support && support.matched === support.length

  if (!gap && complete) return next
  if (expectedAayah && strong && (!gap || startsHere)) return next

  if (
    recovery &&
    (!recovery.opening || recovery.opening.start === spanStart) &&
    next.through === recovery.through + 1 &&
    (recovery.remaining > 0 || position?.startsWith(aayah))
  ) {
    return getRecoveredPosition(
      plan,
      event,
      confirmed,
      recovery,
      next,
      needsConfirmation,
    )
  }

  if (!expectedAayah) return confirmed

  if (
    complete &&
    endsOpening &&
    spanStart.startsWith(aayah) &&
    start.word < match.word.word
  )
    return {
      ...confirmed,
      recovery: {
        through: next.through,
        remaining: 2,
        opening: { start: spanStart, matchedEnd: next },
      },
    }

  return {
    ...confirmed,
    recovery: {
      through: next.through,
      remaining: gap && !strong ? 2 : 1,
      needsConfirmation,
    },
  }
}

function getRecoveredPosition(
  plan: ReadingPlan,
  event: PositionEvent,
  confirmed: Progress,
  recovery: NonNullable<ReadingPosition['recovery']>,
  next: Progress,
  needsConfirmation: boolean,
): ReadingPosition {
  const update = event.previousWordSupport
  const prior = getProgress(plan, initialProgress, update?.word)
  const revised = update && prior.through === recovery.through
  const verified =
    revised && update.support.matched * 2 >= update.support.length

  if (
    recovery.remaining > 0 &&
    (revised || recovery.needsConfirmation) &&
    !verified
  )
    return confirmed

  if (recovery.remaining === 2)
    return {
      ...(recovery.opening?.matchedEnd ?? confirmed),
      recovery: {
        ...recovery,
        through: next.through,
        remaining: 1,
        needsConfirmation,
      },
    }

  if (needsConfirmation) return verified ? prior : confirmed

  return { ...next, recovery: { through: next.through, remaining: 0 } }
}
