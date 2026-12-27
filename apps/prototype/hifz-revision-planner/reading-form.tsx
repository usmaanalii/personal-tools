import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { ScreenshotReview } from './screenshot-review'
import { containsWord, type Entry, type CompletedEntry } from './enrolment'
import {
  currentMark,
  type CurrentMark,
  grouping,
  scoreMarks,
  sortMarks,
  weights,
} from './practice'
import { categories } from './recognition'
import { backButton, field } from './recitation-styles'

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

      {Object.keys(weights).map((colour) => (
        <option key={colour}>{colour}</option>
      ))}
    </>
  )
}

function MarkList({
  marks,
  onChange,
}: {
  readonly marks: CurrentMark[]
  readonly onChange: (marks: CurrentMark[]) => void
}) {
  const sorted = sortMarks(marks)
  const aayahs = [...new Set(sorted.map(getAayah))]

  function replace(mark: CurrentMark, next?: CurrentMark) {
    onChange(marks.flatMap((item) => (item === mark ? (next ?? []) : item)))
  }

  return aayahs.map((aayah) => {
    const words = sorted.filter((item) => getAayah(item) === aayah)
    const { mistakes } = scoreMarks(words)

    return (
      <section
        key={aayah}
        className="w-full border-0 border-t border-solid border-book-rule pt-2"
      >
        <h4 className="m-0 font-book-slab">
          {aayah} · {mistakes} {mistakes === 1 ? 'event' : 'events'}
        </h4>

        {words.map((mark, index) => (
          <div
            key={mark.ref}
            className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 [&_select]:min-h-11"
          >
            <span className="font-book-mono">{mark.ref}</span>

            <select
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
            </select>

            <select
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
            </select>

            {index > 0 && (
              <select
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
                  <option key={choice}>{choice}</option>
                ))}
              </select>
            )}

            <button
              className={backButton}
              aria-label={`Remove ${mark.ref}`}
              type="button"
              onClick={() => replace(mark)}
            >
              Remove
            </button>
          </div>
        ))}
      </section>
    )
  })
}

export function ReadingForm({
  label,
  record,
  disabled,
  children,
  submit,
  onComplete,
}: {
  readonly record: Entry
  readonly label: string
  readonly disabled: boolean
  readonly children: ReactNode
  readonly submit: ReactNode
  readonly onComplete: (
    form: HTMLFormElement,
    result: Pick<CompletedEntry, 'mistakes' | 'marks'>,
  ) => void
}) {
  const [marks, setMarks] = useState<CurrentMark[]>()
  const [reviewId, setReviewId] = useState(0)
  const [checking, setChecking] = useState(false)
  const [word, setWord] = useState('')
  const [invalid, setInvalid] = useState(false)
  const reference = useRef<HTMLInputElement>(null)
  const manual = useRef<HTMLInputElement>(null)
  const result = scoreMarks(marks ?? [])
  const switching = useRef(false)

  function cancel() {
    setChecking(false)
    setMarks(undefined)
    setWord('')
    setInvalid(false)
    switching.current = true
  }

  useLayoutEffect(() => {
    if (!switching.current) return

    switching.current = false
    const input = marks ? reference : manual
    input.current?.focus()
  }, [marks])

  return (
    <form
      aria-label={label}
      className="flex flex-wrap items-end justify-between gap-2"
      onSubmit={(event) => {
        event.preventDefault()

        if (checking || disabled) return

        const form = event.currentTarget
        const fields = new FormData(form)

        if (!marks)
          return onComplete(form, { mistakes: Number(fields.get('mistakes')) })

        if (!word) {
          setReviewId((id) => id + 1)

          return onComplete(form, { marks, mistakes: result.mistakes })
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

      {!marks && (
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
              placeholder="0"
              className="w-20"
            />
          </label>

          {submit}
        </div>
      )}

      {!marks && (
        <button
          className={backButton}
          disabled={disabled}
          type="button"
          onClick={() => {
            switching.current = true
            setMarks([])
          }}
        >
          Mark words
        </button>
      )}

      {marks && (
        <fieldset
          className="m-0 flex min-w-0 w-full flex-wrap items-end gap-3 border-0 p-0 [&_:is(input,button,select)]:scroll-mt-[34dvh]"
          disabled={disabled}
        >
          <legend>Enter each marked word as surah:aayah:word.</legend>

          {record.edition === 'qul-1405h' && (
            <ScreenshotReview
              key={reviewId}
              record={record}
              onChecking={setChecking}
              onMarks={setMarks}
              onCancel={cancel}
            />
          )}

          {checking && (
            <button
              className={backButton}
              type="button"
              onClick={() => {
                setReviewId((id) => id + 1)
                setChecking(false)
                reference.current?.focus()
              }}
            >
              Skip check and enter words
            </button>
          )}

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
              placeholder="2:2:1"
            />
          </label>

          <label className={field}>
            Mark
            <select className="ui-field-size" name="kind">
              <MarkOptions />
            </select>
          </label>

          <label className={field}>
            History
            <select className="ui-field-size" name="history">
              <HistoryOptions />
            </select>
          </label>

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

          <MarkList
            marks={marks}
            onChange={(next) => {
              setMarks(next)

              if (next.length < marks.length) reference.current?.focus()
            }}
          />

          <strong className="w-full" aria-live="polite">
            Count {result.mistakes} · Score {result.score}
          </strong>

          <button className={backButton} type="button" onClick={cancel}>
            Manual count
          </button>

          {!word && !checking && submit}
        </fieldset>
      )}
    </form>
  )
}
