import { useEffect, useState } from 'react'
import { Icon } from '@scratch-pages/ui'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { displayTime, elapsed, timeOfDay, type Clock } from './recitations'

export function Timer({
  clock,
  paused,
}: {
  readonly clock: Clock
  readonly paused: boolean
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (clock.since === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [clock])
  return (
    // Reserve the longer paused label's width so the clock never changes
    // column or wraps, even when the menu leaves little space for the title.
    <div className="grid grid-cols-[8em_minmax(3.5em,1fr)] gap-x-[0.5em] text-[min(0.875rem,8cqi)] leading-4 whitespace-nowrap tabular-nums">
      <span role="status" className="font-semibold text-green-900">
        {paused ? 'Paused · Mic off' : 'Listening'}
      </span>

      <strong className="text-end">
        {displayTime(elapsed(clock, now), true)}
      </strong>

      <span className="col-span-2 truncate text-[min(0.75rem,7cqi)] leading-3 text-stone-600">
        {paused
          ? 'Tap a word to edit marks'
          : `Started ${timeOfDay(clock.start)}`}
      </span>
    </div>
  )
}

export function QuickUndo({
  word,
  removed,
  confirmed,
  compact,
  toggle,
}: {
  readonly word: WordReference
  readonly removed: boolean
  readonly confirmed: boolean
  readonly compact: boolean
  readonly toggle: () => void
}) {
  const [, ayah, position] = word.split(':')
  return (
    <div
      className={
        compact
          ? 'pointer-events-none absolute inset-x-0 bottom-[max(env(safe-area-inset-bottom),4px)] z-10 flex items-center justify-center gap-3 text-xs leading-5 landscape:inset-x-auto landscape:right-3 landscape:bottom-3 landscape:flex-col landscape:gap-0'
          : 'flex min-w-0 grow items-center justify-between gap-1 text-sm max-[26rem]:text-xs'
      }
    >
      <div role="status" className={compact ? undefined : 'leading-tight'}>
        <strong className={removed ? 'text-green-900' : 'text-amber-900'}>
          {removed
            ? 'Removed from review'
            : confirmed
              ? 'Mistake counted'
              : 'Marked for review'}
        </strong>

        <span className={compact ? 'sr-only' : 'block sm:inline'}>
          {' '}
          Aayah {ayah} · Word {position}
        </span>
      </div>

      <button
        type="button"
        className={
          compact
            ? 'pointer-events-auto relative min-h-0! border-0 bg-transparent p-0 leading-5 text-green-900 underline underline-offset-2 before:absolute before:inset-x-0 before:-bottom-1 before:h-11'
            : 'flex shrink-0 items-center justify-center gap-1 border border-green-900 bg-transparent px-2 text-green-950 max-[28rem]:[&_svg]:hidden'
        }
        onClick={toggle}
      >
        {!compact && <Icon name={removed ? 'reset' : 'undo'} />}

        {removed ? 'Restore' : 'Undo mark'}
      </button>
    </div>
  )
}
