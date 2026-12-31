import { useEffect, useState } from 'react'
import { Icon } from '@scratch-pages/ui'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { displayTime, elapsed, timeOfDay, type Clock } from './recitations'

export function Timer({
  clock,
  paused,
  hasPageMarks,
}: {
  readonly clock: Clock
  readonly paused: boolean
  readonly hasPageMarks: boolean
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (clock.since === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [clock])
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 text-sm tabular-nums">
      <span role="status" className="font-semibold text-green-900">
        {paused ? 'Paused · Mic off' : 'Listening'}
      </span>

      <strong>{displayTime(elapsed(clock, now), true)}</strong>

      <span className="text-xs text-stone-600">
        {hasPageMarks
          ? 'Tap a mark to remove it'
          : `Started ${timeOfDay(clock.start)}`}
      </span>
    </div>
  )
}

export function QuickUndo({
  word,
  removed,
  toggle,
}: {
  readonly word: WordReference
  readonly removed: boolean
  readonly toggle: () => void
}) {
  const [, ayah, position] = word.split(':')
  return (
    <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-1 px-3 pb-1 text-sm">
      <div role="status" className="leading-tight">
        <strong className={removed ? 'text-green-900' : 'text-amber-900'}>
          {removed ? 'Removed from review' : 'Marked for review'}
        </strong>

        <span className="block sm:inline">
          {' '}
          Aayah {ayah} · Word {position}
        </span>
      </div>

      <button
        type="button"
        className="flex items-center justify-center gap-1 border border-green-900 bg-transparent px-3 text-base text-green-950"
        onClick={toggle}
      >
        <Icon name={removed ? 'reset' : 'undo'} />

        {removed ? 'Restore' : 'Undo mark'}
      </button>
    </div>
  )
}
