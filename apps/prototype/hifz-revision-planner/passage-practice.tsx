import { useContext, useState, type ReactNode } from 'react'
import { DialogClose, DialogTitle, IconButton } from '@scratch-pages/ui'
import { ReadingActions } from './reading-link'
import { getMarkedRange, PracticeRange } from './practice-range'
import { intervalsFor } from './reading-insights'
import { countMistakes } from './salah-history'
import { getToday } from './schedule'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { aayahSteps, isGap } from '../src/features/recitation/repetitions'
import { outlineButton, primaryButton } from './recitation-styles'
import { useVoicePractice } from '../src/features/recitation/use-voice-practice'
import {
  containsWord,
  type AayahRange,
  type BookPage,
  type Reading,
  type SalahChange,
} from './enrolment'
import { getAssignedPassage } from './practice-passages'
import { groupMarks, mistakeLabel, type CurrentMark } from './practice'
import { parseReference } from '../src/features/quran/aayah-reference'
import { getAayahReference } from '../src/features/study/study-mushaf-location'

const rangeChoice =
  'flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md border-0 bg-transparent px-3 font-book-slab text-sm font-bold text-book-ink hover:bg-book-wash aria-pressed:bg-book-wash aria-pressed:text-book-mark'

function focusControl(element: HTMLElement | null) {
  element?.focus()
}

export type PracticeEntry = {
  readonly view: 'setup' | 'range' | 'preview-range'
  readonly range: AayahRange
  readonly choose: (passage: AayahRange) => void
}

export function PassagePractice({
  sourceReading,
  start,
  record,
  range,
  marks,
  assigned,
  children,
  onFinish,
}: {
  readonly start: PracticeEntry | undefined
  readonly sourceReading: Reading | undefined
  readonly record: BookPage | undefined
  readonly range: AayahRange
  readonly marks: readonly CurrentMark[]
  readonly assigned: readonly {
    readonly ref: WordReference
    readonly number: number
  }[]
  readonly children: (view: {
    readonly visible: ReadonlySet<WordReference> | undefined
    readonly pageNumber: number | undefined
    readonly highlighted: readonly WordReference[]
    readonly toggle: ((ref: WordReference) => void) | undefined
  }) => ReactNode
  readonly onFinish: () => void
}) {
  const [result, setResult] = useState<
    'active' | 'saving' | 'finished' | SalahChange
  >('active')
  const finished = result === 'finished'
  const actions = useContext(ReadingActions)
  const read = sourceReading ?? (record && intervalsFor(record).at(-1)?.read)
  const [mistakes, setMistakes] = useState<readonly WordReference[]>([])
  const [round, setRound] = useState(0)
  const [selected, setSelected] = useState('')
  const [shown, setShown] = useState(false)
  const [checkedPage, setCheckedPage] = useState<number>()
  const words = assigned.map(({ ref }) => ref)
  const [picking, setPicking] = useState(
    start?.view === 'range' || start?.view === 'preview-range',
  )

  function closePicker() {
    if (start?.view === 'preview-range') return onFinish()

    setPicking(false)
  }
  const aayaat = [...new Set(words.map(getAayahReference))]
  const assignedMarks = marks.filter((mark) => words.includes(mark.ref))
  const marked = groupMarks(assignedMarks)
  const suggested = getMarkedRange(assignedMarks)
  const [localRange, setLocalRange] = useState(range)
  const custom = start?.range ?? localRange
  const setCustom = start?.choose ?? setLocalRange
  const whole = getAssignedPassage(custom) === getAssignedPassage(range)
  const usingMarks =
    suggested && getAssignedPassage(custom) === getAssignedPassage(suggested)
  const verse = parseReference(selected)
  const first = verse ?? custom.first_aayah
  const last = verse ?? custom.last_aayah
  const portion = { first_aayah: first, last_aayah: last }
  const selection = assigned.filter(({ ref }) => containsWord(portion, ref))
  const passage = selection.map(({ ref }) => ref)
  const pages = [...new Set(selection.map((item) => item.number))]
  const highlighted = [
    ...new Set(marked.get(selected)?.map((mark) => mark.ref)),
  ]
  const voice = useVoicePractice(
    {
      from: { surah: first[0], ayah: first[1] },
      to: { surah: last[0], ayah: last[1] },
    },
    passage,
  )
  const revealed = voice.progress.through + 1
  const paused = voice.status === 'Paused'
  const visible = new Set(
    passage.filter(
      (word, index) =>
        shown ||
        index < revealed ||
        (verse && !isGap(round, highlighted.includes(word))),
    ),
  )
  const nextHint = passage.findIndex((word) => !visible.has(word))
  const currentPage = selection[Math.max(0, revealed - 1)]?.number
  const pageNumber = shown ? (checkedPage ?? currentPage) : currentPage

  function toggle(ref: WordReference) {
    setMistakes((previous) =>
      previous.includes(ref)
        ? previous.filter((word) => word !== ref)
        : [...previous, ref],
    )
  }

  function hint() {
    const next = passage[nextHint]

    if (!next) return

    if (!mistakes.includes(next)) toggle(next)

    voice.hint(nextHint)
  }

  function advance() {
    if (finished) setMistakes([])

    setRound(finished ? 1 : round + 1)
    setResult('active')
    setShown(false)
    setCheckedPage(undefined)
    void voice.start()
  }

  async function save(change: SalahChange) {
    if (!actions) return

    setResult('saving')

    try {
      await actions.savePractice(change)
      setResult('finished')
    } catch {
      setResult(change)
    }
  }

  function finish() {
    voice.stop()
    setShown(true)

    if (actions && record) {
      return void save({
        page: record,
        scheduled: read?.scheduled_date ?? null,
        table: 'repeats',
        action: 'record',
        passage: {
          attempt_id: crypto.randomUUID(),
          recited_date: getToday(),
          from_aayah: first,
          to_aayah: last,
          marks: mistakes.map((ref) => ({ ref, kind: 'Mistake' })),
        },
      })
    }

    setResult('finished')
  }

  if (picking) {
    return (
      <PracticeRange
        aayaat={aayaat}
        marked={suggested}
        range={custom}
        onConfirm={(portion) => {
          setCustom(portion)
          closePicker()
        }}
      >
        {(draft, edge) => {
          const number = assigned.find(
            ({ ref }) => getAayahReference(ref) === edge,
          )?.number

          return (
            <>
              <div className="flex shrink-0 items-center gap-3 bg-book-paper px-3 text-book-ink">
                <button
                  type="button"
                  className="min-h-11 cursor-pointer border-0 bg-transparent text-book-mark"
                  ref={focusControl}
                  onClick={closePicker}
                >
                  Cancel
                </button>

                <DialogTitle className="m-0 flex-1 text-center font-book-slab text-base">
                  Page {number} · {getAssignedPassage(draft)}
                </DialogTitle>

                <DialogClose asChild>
                  <IconButton icon="close" label="Close preview" />
                </DialogClose>
              </div>

              {children({
                visible: undefined,
                pageNumber: number,
                highlighted: words.filter((ref) => containsWord(draft, ref)),
                toggle: undefined,
              })}
            </>
          )
        }}
      </PracticeRange>
    )
  }

  return (
    <>
      <div className="flex shrink-0 items-center justify-between bg-book-paper px-3 text-book-ink">
        <DialogTitle className="m-0 font-book-slab text-lg">
          {getAssignedPassage(portion)}
        </DialogTitle>

        <DialogClose asChild>
          <IconButton icon="close" label="Close preview" />
        </DialogClose>
      </div>

      {round > 0 &&
        children({
          visible,
          pageNumber,
          highlighted: mistakes,
          toggle: result === 'active' ? toggle : undefined,
        })}

      <div className="grid shrink-0 gap-2 border-0 border-t border-solid border-book-rule bg-book-paper p-2 text-book-ink">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <button
            className="min-h-11 cursor-pointer border-0 bg-transparent font-book-slab text-sm font-bold text-book-mark hover:underline"
            type="button"
            onClick={onFinish}
          >
            Back to preview
          </button>

          {shown && pages.length > 1 && (
            <label>
              Check page{' '}
              <select
                className={outlineButton}
                value={pageNumber}
                onChange={(event) => setCheckedPage(Number(event.target.value))}
              >
                {pages.map((number) => (
                  <option key={number}>{number}</option>
                ))}
              </select>
            </label>
          )}

          {verse && round > 0 && !finished && (
            <span
              role="status"
              className="font-book-slab font-bold tabular-nums"
            >
              {aayahSteps[round - 1]}
            </span>
          )}
        </div>

        {voice.error && <div role="alert">{voice.error}</div>}

        {voice.status && <div role="status">{voice.status}</div>}

        {round === 0 && (
          <>
            {marked.size > 0 && (
              <label className="flex flex-wrap items-center justify-between px-3 font-book-slab text-sm font-bold">
                Guided practice
                <select
                  className={outlineButton}
                  value={selected}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  <option value="">Off</option>

                  {[...marked.keys()].map((ref) => (
                    <option key={ref} value={ref}>
                      Aayah {ref}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {!verse && aayaat.length > 1 && (
              <>
                {suggested &&
                  getAssignedPassage(suggested) !==
                    getAssignedPassage(range) && (
                    <button
                      type="button"
                      className={rangeChoice}
                      aria-pressed={Boolean(usingMarks)}
                      onClick={() => setCustom(suggested)}
                    >
                      Marked passage{' '}
                      <span>{getAssignedPassage(suggested)}</span>
                    </button>
                  )}

                <button
                  type="button"
                  className={rangeChoice}
                  aria-pressed={whole}
                  onClick={() => setCustom(range)}
                >
                  Whole page <span>{getAssignedPassage(range)}</span>
                </button>

                <button
                  type="button"
                  className={rangeChoice}
                  aria-pressed={!whole && !usingMarks}
                  onClick={() => setPicking(true)}
                >
                  Custom range{' '}
                  <span className="text-book-mark">
                    {whole || usingMarks
                      ? 'Choose'
                      : getAssignedPassage(custom)}
                  </span>
                </button>
              </>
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
                ref={focusControl}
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
        )}

        {round > 0 && (
          <div className="flex flex-wrap justify-between gap-1 text-sm">
            {finished && record && read && (
              <span>
                Reading · {mistakeLabel(countMistakes(record, read, portion))}
              </span>
            )}

            <span role="status">
              Practice · {mistakeLabel(mistakes.length)}
            </span>
          </div>
        )}

        {finished && (
          <button
            type="button"
            ref={focusControl}
            className={primaryButton}
            onClick={advance}
          >
            Practise again
          </button>
        )}

        {result === 'saving' && <span role="status">Saving practice…</span>}

        {typeof result === 'object' && (
          <div role="alert">
            Couldn’t confirm practice.{' '}
            <button
              type="button"
              className={outlineButton}
              onClick={() => save(result)}
            >
              Retry save
            </button>
          </div>
        )}

        {round > 0 && result === 'active' && (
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
                onClick={() => setShown(!shown)}
              >
                {shown ? 'Hide words' : 'Check words'}
              </button>
            )}

            {(!verse || round > 1) && !shown && (
              <button
                type="button"
                className={outlineButton}
                disabled={paused || nextHint < 0}
                onClick={hint}
              >
                Hint
              </button>
            )}

            {verse && round < aayahSteps.length ? (
              <button
                type="button"
                ref={focusControl}
                className={primaryButton}
                onClick={advance}
              >
                Next step
              </button>
            ) : (
              <button
                type="button"
                ref={focusControl}
                className={primaryButton}
                onClick={finish}
              >
                Finish
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}
