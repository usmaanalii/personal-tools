import { BookSelect } from './book-select'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { RecitationTime, type Recital } from './recitation-time'
import { getToday } from './schedule'
import { ScreenshotReview } from './screenshot-review'
import { MarkedAayah } from './marked-aayah'
import {
  containsWord,
  type Entry,
  type Reading,
  type Correction,
} from './enrolment'
import {
  currentMark,
  type CurrentMark,
  grouping,
  countMarks,
  sortMarks,
  colours,
  mistakeLabel,
} from './practice'
import { categories } from './recognition'
import { backButton, field, disclosure } from './recitation-styles'

function getAayah(mark: CurrentMark) {
  return mark.ref.slice(0, mark.ref.lastIndexOf(':'))
}

function MarkOptions() {
  return categories.map((kind) => <option key={kind}>{kind}</option>)
}

function HistoryOptions() {
  return (
    <>
      <option value="">No history</option>

      {colours.map((colour) => (
        <option key={colour}>{colour}</option>
      ))}
    </>
  )
}

function MarkList({
  edition,
  marks,
  onChange,
}: {
  readonly marks: CurrentMark[]
  readonly edition: Entry['edition']
  readonly onChange: (marks: CurrentMark[]) => void
}) {
  const [editing, setEditing] = useState<string>()
  const sorted = sortMarks(marks)
  const aayahs = [...new Set(sorted.map(getAayah))]

  function replace(mark: CurrentMark, next?: CurrentMark) {
    onChange(marks.flatMap((item) => (item === mark ? (next ?? []) : item)))
  }

  return aayahs.map((aayah) => {
    const words = sorted.filter((item) => getAayah(item) === aayah)
    const { mistakes } = countMarks(words)

    return (
      <section
        key={aayah}
        className="w-full border-0 border-t border-solid border-book-rule pt-2"
      >
        <h3 className="sr-only">
          {aayah} · {mistakes} {mistakes === 1 ? 'event' : 'events'}
        </h3>

        <MarkedAayah
          edition={edition}
          marks={words}
          onEdit={(mark) =>
            setEditing(editing === mark.ref ? undefined : mark.ref)
          }
        />

        {words.map((mark, index) => (
          <div key={mark.ref}>
            <button
              type="button"
              aria-expanded={editing === mark.ref}
              className={backButton}
              onClick={(event) => {
                event.preventDefault()
                setEditing(editing === mark.ref ? undefined : mark.ref)
              }}
            >
              Edit mark {mark.ref}
            </button>

            <div
              hidden={editing !== mark.ref}
              className="[&[hidden]]:hidden flex flex-wrap items-center gap-x-2 gap-y-1 py-1"
            >
              <BookSelect
                aria-label={`Mark ${mark.ref}`}
                value={mark.kind}
                onChange={(event) =>
                  replace(mark, {
                    ...mark,
                    kind: currentMark.shape.kind.parse(event.target.value),
                  })
                }
              >
                <MarkOptions />
              </BookSelect>

              <BookSelect
                aria-label={`History ${mark.ref}`}
                value={mark.history ?? ''}
                onChange={(event) =>
                  replace(mark, {
                    ...mark,
                    history: currentMark.shape.history.parse(
                      event.target.value || undefined,
                    ),
                  })
                }
              >
                <HistoryOptions />
              </BookSelect>

              {index > 0 && (
                <BookSelect
                  aria-label={`Grouping ${mark.ref}`}
                  value={mark.grouping ?? ''}
                  onChange={(event) =>
                    replace(mark, {
                      ...mark,
                      grouping: currentMark.shape.grouping.parse(
                        event.target.value || undefined,
                      ),
                    })
                  }
                >
                  <option value="">Automatic</option>

                  {grouping.options.map((choice) => (
                    <option key={choice} value={choice}>
                      {choice === 'Start event' ? 'Count separately' : choice}
                    </option>
                  ))}
                </BookSelect>
              )}

              <small className="w-full text-book-muted">
                Adjacent words in one aayah count as one mistake. History colour
                doesn’t change the count.
              </small>

              <button
                className={backButton}
                aria-label={`Remove ${mark.ref}`}
                type="button"
                onClick={() => replace(mark)}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </section>
    )
  })
}

export function ReadingForm({
  label,
  scheduled,
  initial,
  record,
  disabled,
  children,
  submit,
  onComplete,
}: {
  readonly record: Entry
  readonly label: string
  readonly scheduled: string
  readonly initial?: Reading
  readonly disabled: boolean
  readonly children: ReactNode
  readonly submit: ReactNode
  readonly onComplete: (form: HTMLFormElement, result: Correction) => void
}) {
  const supportsImage = record.edition === 'qul-1405h'
  const [draftMarks, setMarks] = useState<CurrentMark[] | undefined>(
    initial?.marks?.length || initial?.image_added_at
      ? (initial.marks ?? [])
      : undefined,
  )
  const [mode, setMode] = useState(
    supportsImage && !initial ? 'upload' : 'manual',
  )
  const [count, setCount] = useState(String(initial?.mistakes ?? ''))
  const [countOnly, setCountOnly] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const marks = countOnly ? undefined : draftMarks
  const [image, setImage] = useState(initial?.image_added_at)
  const [selectedTime, setTiming] = useState<Recital>()
  const timing = selectedTime ?? {
    completed_date: initial?.completed_date ?? getToday(),
    recited_at: initial?.recited_at,
    recited_timezone: initial?.recited_timezone,
    recited_period: initial?.recited_period,
    time_source: initial?.time_source,
  }
  const [choosingTime, setChoosingTime] = useState(false)
  const [reviewId, setReviewId] = useState(0)
  const start = useRef<HTMLButtonElement>(null)
  const [checking, setChecking] = useState(false)
  const [word, setWord] = useState('')
  const [invalid, setInvalid] = useState(false)
  const reference = useRef<HTMLInputElement>(null)
  const manual = useRef<HTMLInputElement>(null)
  const result = countMarks(marks ?? [])
  const switching = useRef(false)

  function switchMode(next: 'manual' | 'upload', manualCount = false) {
    setMode(next)
    setCountOnly(manualCount)
    setConfirming(false)
    switching.current = true
  }

  function discardImage() {
    switchMode('upload')
    setChoosingTime(false)
    setImage(null)
    setReviewId((id) => id + 1)
    setChecking(false)
    setMarks(undefined)
    setWord('')
    setInvalid(false)
  }

  useLayoutEffect(() => {
    if (!switching.current) return

    switching.current = false
    if (mode === 'upload' && !marks) return start.current?.focus()

    if (marks && reference.current?.closest('details:not([open])')) {
      reference.current.closest('details')?.querySelector('summary')?.focus()
      return
    }
    const input = marks ? reference : manual
    input.current?.focus()
  }, [marks, mode])

  const manualEntry =
    mode === 'manual' && !initial?.marks?.length && !initial?.image_added_at
  const ready = mode === 'manual' || Boolean(marks)
  const clock = (
    <RecitationTime
      value={timing}
      scheduled={scheduled}
      image={marks ? image : null}
      onChange={setTiming}
      editing={choosingTime}
      setEditing={setChoosingTime}
    />
  )
  const extra = { ...timing, image_added_at: image ?? undefined }

  return (
    <form
      aria-label={label}
      className="flex flex-wrap items-end justify-between gap-2 [&_:is(input,button,select)]:scroll-mt-[56dvh]"
      onSubmit={(event) => {
        event.preventDefault()

        if (checking || disabled || !ready || choosingTime) return

        const form = event.currentTarget
        const fields = new FormData(form)

        if (!marks) {
          if (
            (initial?.marks?.length || draftMarks?.length || image) &&
            !(
              event.nativeEvent instanceof SubmitEvent &&
              event.nativeEvent.submitter?.getAttribute('name') ===
                'remove-marks'
            )
          ) {
            setConfirming(true)
            return
          }
          return onComplete(form, {
            ...timing,
            ...(initial ? { marks: [], image_added_at: null } : {}),
            mistakes: count === '' ? null : Number(count),
          })
        }
        if (!word) {
          return onComplete(form, {
            ...extra,
            marks,
            mistakes: result.mistakes,
          })
        }

        const mark = currentMark.safeParse({
          ref: word,
          kind: fields.get('kind'),
          history: fields.get('history') || undefined,
        })

        reference.current?.focus()

        if (!mark.success || !containsWord(record, mark.data.ref))
          return setInvalid(true)

        setMarks([
          ...marks.filter((item) => item.ref !== mark.data.ref),
          mark.data,
        ])
        setWord('')
        form.reset()
      }}
    >
      {children}

      {supportsImage && (
        <div
          className="[&[hidden]]:hidden contents"
          hidden={mode !== 'upload' && (!initial || countOnly)}
        >
          <ScreenshotReview
            key={reviewId}
            record={record}
            disabled={disabled || choosingTime}
            editingTime={choosingTime}
            replacing={Boolean(marks || initial)}
            onChecking={setChecking}
            onMarks={(detected, added) => {
              setWord('')
              setInvalid(false)
              setMarks(detected)
              setImage(added)
              setMode('upload')
            }}
            onCancel={discardImage}
          />
        </div>
      )}

      {mode === 'upload' && !marks && (
        <button
          type="button"
          ref={start}
          className={backButton}
          disabled={disabled}
          onClick={() => {
            if (checking) {
              setChecking(false)
              setReviewId((id) => id + 1)
            }
            switchMode('manual', true)
          }}
        >
          Enter mistakes manually
        </button>
      )}

      {!marks && !checking && mode === 'manual' && (
        <div className="flex items-end gap-3">
          <label className={field}>
            Mistakes
            <input
              ref={manual}
              aria-label={`Mistakes for ${label}`}
              disabled={disabled}
              type="number"
              name="mistakes"
              min="0"
              value={count}
              onChange={(e) => {
                setCount(e.target.value)
                setConfirming(false)
              }}
              max="2147483647"
              placeholder="–"
              className="w-20"
            />
          </label>

          {!choosingTime && !checking && !confirming && submit}
        </div>
      )}

      {!marks && !checking && mode === 'manual' && (
        <small className="w-full text-book-muted">
          Enter 0 for no mistakes. Leave blank if unknown.
        </small>
      )}

      {confirming && !choosingTime && !checking && (
        <div className="w-full bg-book-wash px-2">
          <p role="alert">
            Saving just the count removes the marked words and image time.
          </p>

          <button
            type="button"
            className={backButton}
            disabled={disabled}
            onClick={() => {
              setConfirming(false)
              manual.current?.focus()
            }}
          >
            Cancel
          </button>

          <button
            type="submit"
            className={backButton}
            disabled={disabled}
            name="remove-marks"
          >
            Remove marks and save
          </button>
        </div>
      )}

      {!marks && !checking && mode === 'manual' && !image && (
        <button
          className={backButton}
          disabled={disabled}
          type="button"
          onClick={() => {
            switchMode('manual')
            setMarks(draftMarks ?? [])
          }}
        >
          Mark words
        </button>
      )}

      {!marks && !checking && mode === 'manual' && clock}

      {mode === 'manual' &&
        supportsImage &&
        !checking &&
        (!initial || countOnly) &&
        !marks && (
          <button
            type="button"
            className={backButton}
            disabled={disabled}
            onClick={() => switchMode('upload')}
          >
            {initial && !image ? 'Back to marks' : 'Back to screenshot'}
          </button>
        )}

      {marks && !checking && (
        <fieldset
          className="m-0 flex min-w-0 w-full flex-wrap items-end gap-3 border-0 p-0 [&_:is(input,button,select)]:scroll-mt-[56dvh]"
          disabled={disabled}
        >
          <legend
            className={manualEntry ? 'font-book-slab font-bold' : 'sr-only'}
          >
            {manualEntry
              ? 'Enter each marked word as surah:aayah:word.'
              : 'Review reading'}
          </legend>

          <strong className="w-full text-xl font-book-slab" aria-live="polite">
            {mistakeLabel(result.mistakes)}
          </strong>

          {ready && (
            <details open={manualEntry} className="w-full">
              <summary className={disclosure}>Add a word manually</summary>

              <div className="flex flex-wrap items-end gap-3">
                <label className={field}>
                  Word reference
                  <input
                    ref={reference}
                    aria-invalid={invalid}
                    className="w-32"
                    value={word}
                    onChange={(event) => {
                      setWord(event.target.value)
                      setInvalid(false)
                    }}
                    placeholder={`${record.first_aayah.join(':')}:1`}
                  />
                </label>

                <BookSelect label="Mark" labelClassName={field} name="kind">
                  <MarkOptions />
                </BookSelect>

                <BookSelect
                  label="History"
                  labelClassName={field}
                  name="history"
                >
                  <HistoryOptions />
                </BookSelect>

                <button
                  className={backButton}
                  type="submit"
                  disabled={!word || checking}
                >
                  Add mark
                </button>

                {invalid && (
                  <p role="alert" className="m-0 w-full text-book-mark">
                    Enter a word in {record.first_aayah.join(':')}–
                    {record.last_aayah.join(':')} using surah:aayah:word.
                  </p>
                )}
              </div>
            </details>
          )}

          <MarkList
            edition={record.edition}
            marks={marks}
            onChange={(next) => {
              setMarks(next)

              if (next.length < marks.length) reference.current?.focus()
            }}
          />

          {clock}

          {mode === 'upload' && !initial && (
            <button className={backButton} type="button" onClick={discardImage}>
              Cancel review
            </button>
          )}

          {!choosingTime && (
            <button
              className={backButton}
              type="button"
              onClick={() => switchMode('manual', true)}
            >
              Manual count
            </button>
          )}

          {ready && !word && !checking && !choosingTime && submit}
        </fieldset>
      )}
    </form>
  )
}
