import { useState, type ReactNode } from 'react'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import {
  aayahRounds,
  defaultRepetitions,
  isGap,
  repetitionCounts,
} from '../src/features/recitation/repetitions'
import { outlineButton, primaryButton } from './recitation-styles'
import { useVoicePractice } from '../src/features/recitation/use-voice-practice'
import type { AayahRange } from './enrolment'
import { groupMarks, type CurrentMark } from './practice'
import { parseReference } from '../src/features/quran/aayah-reference'
import { getAayahReference } from '../src/features/study/study-mushaf-location'

function focusControl(element: HTMLElement | null) {
  element?.focus()
}

export function PassagePractice({
  range,
  marks,
  words,
  children,
  onFinish,
}: {
  readonly range: AayahRange
  readonly marks: readonly CurrentMark[]
  readonly words: WordReference[]
  readonly children: (
    concealed: readonly WordReference[],
    position: number,
    highlighted: readonly WordReference[],
  ) => ReactNode
  readonly onFinish: () => void
}) {
  const [count, setCount] = useState(defaultRepetitions)
  const [round, setRound] = useState(0)
  const [selected, setSelected] = useState('')
  const [shown, setShown] = useState(false)
  const marked = groupMarks(marks.filter((mark) => words.includes(mark.ref)))
  const verse = parseReference(selected)
  const first = verse ?? range.first_aayah
  const last = verse ?? range.last_aayah
  const passage = verse
    ? words.filter((word) => getAayahReference(word) === selected)
    : words
  const highlighted = [
    ...new Set(marked.get(selected)?.map((mark) => mark.ref)),
  ]
  const total = verse ? aayahRounds.length : count
  const voice = useVoicePractice(
    {
      from: { surah: first[0], ayah: first[1] },
      to: { surah: last[0], ayah: last[1] },
    },
    passage,
  )
  const revealed = voice.progress.through + 1
  const paused = voice.status === 'Paused'
  const concealed = passage
    .slice(revealed)
    .filter(
      (word) =>
        round > 0 &&
        !shown &&
        (!verse || isGap(round, highlighted.includes(word))),
    )
  const position = words.findIndex(
    (word) => word === passage[Math.max(0, revealed - 1)],
  )

  function advance() {
    if (round === total) return onFinish()

    setRound(round + 1)
    setShown(false)
    void voice.start()
  }

  return (
    <>
      {children(concealed, position, highlighted)}

      <div className="grid shrink-0 gap-2 border-0 border-t border-solid border-book-rule bg-book-paper p-2 text-book-ink">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <button
            className="min-h-11 cursor-pointer border-0 bg-transparent font-book-slab text-sm font-bold text-book-mark hover:underline"
            type="button"
            onClick={onFinish}
          >
            Back to preview
          </button>

          {round > 0 && (
            <span
              role="status"
              className="font-book-slab font-bold tabular-nums"
            >
              {verse ? aayahRounds[round - 1] : `${round} of ${total}`}
            </span>
          )}
        </div>

        {voice.error && <div role="alert">{voice.error}</div>}

        {voice.status && <div role="status">{voice.status}</div>}

        {round === 0 ? (
          <>
            {marked.size > 0 && (
              <label className="flex flex-wrap items-center justify-between font-book-slab font-bold">
                Practise
                <select
                  ref={focusControl}
                  className={outlineButton}
                  value={selected}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  <option value="">Whole passage</option>

                  {[...marked.keys()].map((ref) => (
                    <option key={ref} value={ref}>
                      Aayah {ref}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {!verse && (
              <label className="flex items-center justify-between font-book-slab font-bold">
                Repetitions
                <select
                  ref={marked.size ? undefined : focusControl}
                  className={outlineButton}
                  value={count}
                  onChange={(event) => setCount(Number(event.target.value))}
                >
                  {repetitionCounts.map((count) => (
                    <option key={count}>{count}</option>
                  ))}
                </select>
              </label>
            )}

            {verse && (
              <p className="m-0 text-sm">
                Read aloud, fill the gaps, then recite from memory.
              </p>
            )}

            <div className="flex flex-wrap gap-2 [&>button]:grow">
              <button
                type="button"
                className={`${primaryButton} px-2! text-sm!`}
                disabled={!!voice.status}
                onClick={voice.ready ? advance : voice.prepare}
              >
                {voice.ready ? 'Start reciting' : 'Prepare voice tracking'}
              </button>

              {!voice.ready && (
                <button
                  type="button"
                  className={outlineButton}
                  disabled={!!voice.status}
                  onClick={advance}
                >
                  Practise manually
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 [&>button]:grow">
              {(paused || voice.status === 'Listening') && (
                <button
                  type="button"
                  className={outlineButton}
                  onClick={voice.togglePause}
                >
                  {paused ? 'Resume' : 'Pause'}
                </button>
              )}

              {verse && round > 1 && (
                <button
                  type="button"
                  className={outlineButton}
                  onClick={() => setShown(!shown)}
                >
                  {shown ? 'Hide aayah' : 'Show aayah'}
                </button>
              )}

              {!verse && (
                <button
                  type="button"
                  className={outlineButton}
                  disabled={paused || revealed === passage.length}
                  onClick={voice.hint}
                >
                  Hint
                </button>
              )}

              <button
                type="button"
                ref={focusControl}
                className={primaryButton}
                onClick={advance}
              >
                {round === total ? 'Finish' : 'Next repetition'}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
