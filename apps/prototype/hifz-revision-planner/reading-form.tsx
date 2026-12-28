import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { ScreenshotReview } from './screenshot-review'
import { MarkedAayah } from './marked-aayah'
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
import { backButton, field, primaryButton } from './recitation-styles'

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
  edition,
  marks,
  onChange,
}: {
  readonly marks: CurrentMark[]
  readonly edition: Entry['edition']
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
        <h4 className="sr-only">
          {aayah} · {mistakes} {mistakes === 1 ? 'event' : 'events'}
        </h4>

        {words.map((mark, index) => (
          <div key={mark.ref}>
            <MarkedAayah edition={edition} mark={mark} />

            <details>
              <summary className="cursor-pointer py-3 text-sm text-book-mark">
                Edit mark {mark.ref}
              </summary>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 [&_select]:min-h-11">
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
            </details>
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
  const [mode, setMode] = useState(
    record.edition === 'qul-1405h' ? 'start' : 'manual',
  )
  const [reviewed, setReviewed] = useState(false)
  const start = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [reviewId, setReviewId] = useState(0)
  const [checking, setChecking] = useState(false)
  const [word, setWord] = useState('')
  const [invalid, setInvalid] = useState(false)
  const reference = useRef<HTMLInputElement>(null)
  const manual = useRef<HTMLInputElement>(null)
  const result = scoreMarks(marks ?? [])
  const switching = useRef(false)

  function cancel(next = 'manual') {
    setMode(next)
    setReviewed(false)
    setChecking(false)
    setMarks(undefined)
    setWord('')
    setInvalid(false)
    switching.current = true
  }

  useLayoutEffect(() => {
    if (!switching.current) return

    switching.current = false
    if (mode === 'start') return start.current?.focus()
    if (mode === 'upload') return picker.current?.focus()

    const input = marks ? reference : manual
    input.current?.focus()
  }, [marks, mode])

  const ready = mode === 'manual' || reviewed

  return (
    <form
      aria-label={label}
      className="flex flex-wrap items-end justify-between gap-2"
      onSubmit={(event) => {
        event.preventDefault()

        if (checking || disabled || !ready) return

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

      {mode === 'start' && (
        <button
          ref={start}
          type="button"
          className={`${primaryButton} w-full`}
          disabled={disabled}
          onClick={() => {
            switching.current = true
            setMode('upload')
            setMarks([])
          }}
        >
          Add screenshot
        </button>
      )}

      {!marks && mode === 'manual' && (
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

      {!marks && mode === 'manual' && (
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

      {mode === 'manual' && record.edition === 'qul-1405h' && !marks && (
        <button
          type="button"
          className={backButton}
          disabled={disabled}
          onClick={() => cancel('start')}
        >
          Back to screenshot
        </button>
      )}

      {marks && (
        <fieldset
          className="m-0 flex min-w-0 w-full flex-wrap items-end gap-3 border-0 p-0 [&_:is(input,button,select)]:scroll-mt-[34dvh]"
          disabled={disabled}
        >
          <legend className="font-book-slab font-bold">
            {mode === 'upload'
              ? 'Review reading'
              : 'Enter each marked word as surah:aayah:word.'}
          </legend>

          {mode === 'upload' && (
            <ScreenshotReview
              picker={picker}
              key={reviewId}
              record={record}
              onChecking={setChecking}
              onMarks={(detected) => {
                setReviewed(true)
                setMarks(detected)
              }}
              onReset={() => {
                setReviewed(false)
                setMarks([])
                setWord('')
                setInvalid(false)
              }}
              onCancel={() => cancel('start')}
            />
          )}

          {ready && (
            <details open={mode === 'manual'} className="w-full">
              <summary className="cursor-pointer py-3">
                Add a word manually
              </summary>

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

          {ready && (
            <strong className="w-full" aria-live="polite">
              Count {result.mistakes} · Score {result.score}
            </strong>
          )}

          <button className={backButton} type="button" onClick={() => cancel()}>
            {mode === 'upload' ? 'Can’t use a screenshot?' : 'Manual count'}
          </button>

          {ready && !word && !checking && submit}
        </fieldset>
      )}
    </form>
  )
}
