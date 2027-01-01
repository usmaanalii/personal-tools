import { Icon } from '@scratch-pages/ui'
import { useState } from 'react'
import {
  chapters,
  verseCounts,
} from '@prototype/src/features/recitation/chapters'
import type { Passage } from './matcher'

const control =
  'inline-flex items-center justify-center gap-2 min-h-12 rounded-xl px-3 py-2 font-ui-body text-base font-semibold disabled:opacity-50 enabled:cursor-pointer'
export const button =
  control +
  ' border border-solid border-[#b994c3] bg-transparent text-[#43184b]'
export const primary = `${control} border-none bg-[#502256] text-white`
export const field =
  'mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-solid border-[#b994c3] bg-white px-2 text-base text-[#36173f]'

export function Editor({
  passage,
  duration,
  onChange,
  onCancel,
}: {
  readonly passage: Passage | undefined
  readonly duration: number
  readonly onChange: (passage: Passage) => void
  readonly onCancel: () => void
}) {
  const [draft, setDraft] = useState(
    passage ?? {
      surah: 1,
      first: 1,
      last: 1,
      start: 0,
      end: Math.floor(duration * 10) / 10,
      uncertainStart: false,
      uncertainEnd: false,
    },
  )
  const limit = verseCounts[draft.surah - 1] ?? 0
  const valid =
    draft.first >= 1 &&
    draft.last >= draft.first &&
    draft.last <= limit &&
    Number.isInteger(draft.first) &&
    Number.isInteger(draft.last) &&
    draft.start >= 0 &&
    draft.end >= draft.start &&
    draft.end <= duration
  function number(key: 'first' | 'last' | 'start' | 'end', label: string) {
    const time = key === 'start' || key === 'end'
    return (
      <label className="min-w-0 text-sm font-semibold">
        {label}

        <input
          type="number"
          className={field}
          inputMode={time ? 'decimal' : 'numeric'}
          min={time ? 0 : 1}
          max={time ? duration : limit}
          step={time ? 'any' : 1}
          value={Number.isNaN(draft[key]) ? '' : draft[key]}
          required
          onChange={(event) =>
            setDraft({ ...draft, [key]: event.target.valueAsNumber })
          }
        />
      </label>
    )
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) onChange(draft)
      }}
    >
      <label className="font-semibold">
        Surah
        <select
          className={field}
          value={draft.surah}
          onChange={(event) =>
            setDraft({ ...draft, surah: Number(event.target.value) })
          }
        >
          {chapters.map((name, i) => (
            <option key={name} value={i + 1}>
              {i + 1}. {name}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-3">
        {number('first', 'First aayah')}

        {number('last', 'Last aayah')}

        {duration > 0 && (
          <>
            {number('start', 'Start (seconds)')}

            {number('end', 'End (seconds)')}
          </>
        )}
      </div>

      {(['uncertainStart', 'uncertainEnd'] as const).map((key) => (
        <label className="flex min-h-11 items-center gap-2" key={key}>
          <input
            type="checkbox"
            className="size-5 accent-[#502256]"
            checked={draft[key]}
            onChange={(event) =>
              setDraft({ ...draft, [key]: event.target.checked })
            }
          />

          {key === 'uncertainStart'
            ? 'Unsure about first aayah'
            : 'Unsure about last aayah'}
        </label>
      ))}

      {!valid && (
        <p role="alert">
          Choose aayahs 1–{limit} in order and keep times within the recording.
        </p>
      )}

      <button className={primary} type="submit" disabled={!valid}>
        {passage ? 'Update passage' : 'Add passage'}
      </button>

      <button className={button} type="button" onClick={onCancel}>
        Cancel edit
      </button>
    </form>
  )
}

function time(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ':' +
    String(Math.floor(seconds % 60)).padStart(2, '0')
  )
}

export function Review({
  items,
  listen,
  onEdit,
  onDiscard,
}: {
  readonly items: readonly (Passage & { id: string })[]
  readonly listen: ((seconds: number) => void) | undefined
  readonly onEdit: (passage: Passage & { id: string }) => void
  readonly onDiscard: (passage: Passage) => void
}) {
  return (
    <ol className="m-0 list-none p-0">
      {items.map((item) => (
        <li
          key={item.id}
          className="grid gap-2 border-0 border-b border-solid border-[#b994c3] py-4"
        >
          <strong className="text-lg">
            {chapters[item.surah - 1]} {item.surah}:{item.first}–{item.last}
          </strong>

          {item.uncertainStart && <span>Check first aayah</span>}

          {item.uncertainEnd && <span>Check last aayah</span>}

          {listen && (
            <span>
              About {time(item.start)} – {time(item.end)}
            </span>
          )}

          <div className="grid grid-cols-2 gap-2">
            {listen && (
              <>
                <button
                  type="button"
                  className={primary}
                  onClick={() => listen(item.start)}
                >
                  <Icon name="play" />
                  Hear start
                </button>

                <button
                  type="button"
                  className={primary}
                  onClick={() => listen(item.end)}
                >
                  <Icon name="play" />
                  Hear end
                </button>
              </>
            )}

            <button
              className={button}
              type="button"
              onClick={() => onEdit(item)}
            >
              Edit
            </button>

            <button
              className={button}
              type="button"
              onClick={() => onDiscard(item)}
            >
              Discard
            </button>
          </div>
        </li>
      ))}
    </ol>
  )
}
