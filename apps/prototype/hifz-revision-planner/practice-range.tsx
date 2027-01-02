import { useState, type ReactNode } from 'react'
import { parseReference } from '../src/features/quran/aayah-reference'
import { backButton, primaryButton } from './recitation-styles'
import type { AayahRange } from './enrolment'
import { groupMarks, type CurrentMark } from './practice'

export function getMarkedRange(marks: readonly CurrentMark[]) {
  const refs = [...groupMarks(marks).keys()]
  const first = parseReference(refs[0] ?? '')
  const last = parseReference(refs.at(-1) ?? '')

  if (!first || !last) return undefined

  return { first_aayah: first, last_aayah: last }
}

export function PracticeRange({
  aayaat,
  marked,
  range,
  onConfirm,
  children,
}: {
  readonly aayaat: readonly string[]
  readonly marked: AayahRange | undefined
  readonly range: AayahRange
  readonly onConfirm: (portion: AayahRange) => void
  readonly children: (portion: AayahRange, edge: string) => ReactNode
}) {
  const [start, setStart] = useState(
    aayaat.indexOf(range.first_aayah.join(':')),
  )
  const [end, setEnd] = useState(aayaat.indexOf(range.last_aayah.join(':')))
  const [movingStart, setMovingStart] = useState(true)
  const first = parseReference(aayaat[start] ?? '')
  const last = parseReference(aayaat[end] ?? '')

  if (!first || !last) throw new Error('Practice range outside the assignment')

  const portion = { first_aayah: first, last_aayah: last }
  const count = aayaat.length
  const rangeStart = (start / count) * 100
  const rangeWidth = ((end - start + 1) / count) * 100

  function edge(initial: boolean) {
    const name = initial ? 'First' : 'Last'
    const value = initial ? start : end
    const min = initial ? 0 : start
    const max = initial ? end : count - 1
    const offset = initial ? 0 : 1
    const step =
      'min-h-11 min-w-11 cursor-pointer border-0 bg-transparent text-xl text-book-mark disabled:text-book-rule'

    function change(index: number) {
      setMovingStart(initial)
      const update = initial ? setStart : setEnd
      update(Math.min(max, Math.max(min, index)))
    }

    return (
      <div className="flex items-center justify-between rounded-md border border-solid border-book-rule">
        <button
          type="button"
          className={step}
          disabled={value === min}
          aria-label={`Earlier ${name.toLowerCase()} aayah`}
          onClick={() => change(value - 1)}
        >
          −
        </button>

        <span className="text-center text-xs text-book-muted">
          {name}

          <strong className="block font-book-slab text-sm text-book-ink">
            {aayaat[value]}
          </strong>
        </span>

        <button
          type="button"
          className={step}
          disabled={value === max}
          aria-label={`Later ${name.toLowerCase()} aayah`}
          onClick={() => change(value + 1)}
        >
          +
        </button>

        <input
          type="range"
          className="book-range"
          min={min}
          max={max}
          value={value}
          aria-label={`${name} aayah`}
          aria-valuetext={aayaat[value]}
          style={{
            insetInlineStart: `calc(${((min + offset) / count) * 100}% - 0.875rem)`,
            width: `calc(${((max - min) / count) * 100}% + 1.75rem)`,
          }}
          onChange={(event) => change(event.target.valueAsNumber)}
        />
      </div>
    )
  }

  return (
    <>
      {children(portion, (movingStart ? first : last).join(':'))}

      <div className="shrink-0 bg-book-paper px-3 pb-2 text-book-ink">
        <div dir="rtl" className="relative mx-4 grid grid-cols-2 gap-2 pb-11">
          <div className="absolute inset-x-0 bottom-5 h-1 rounded bg-book-rule/40">
            <div
              className="h-full bg-book-mark"
              style={{
                marginInlineStart: `${rangeStart}%`,
                width: `${rangeWidth}%`,
              }}
            />
          </div>

          {edge(true)}

          {edge(false)}
        </div>

        {count <= 10 && (
          <div
            dir="rtl"
            aria-hidden="true"
            className="mx-4 flex text-center text-xs"
          >
            {aayaat.map((ref, i) => (
              <span
                key={ref}
                className={`flex-1 ${i >= start && i <= end ? 'font-bold text-book-mark' : 'text-book-muted'}`}
              >
                {ref.split(':')[1]}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
          {marked && (
            <button
              type="button"
              className={backButton}
              onClick={() => {
                setStart(aayaat.indexOf(marked.first_aayah.join(':')))
                setEnd(aayaat.indexOf(marked.last_aayah.join(':')))
                setMovingStart(true)
              }}
            >
              Reset to marks
            </button>
          )}

          <button
            type="button"
            className={primaryButton}
            onClick={() => onConfirm(portion)}
          >
            Use this range
          </button>
        </div>
      </div>
    </>
  )
}
