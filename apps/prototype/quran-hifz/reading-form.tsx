import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { containsWord, type Entry, type CompletedEntry } from './enrolment'
import { currentMark, type CurrentMark, scoreMarks, weights } from './practice'
import { categories } from './recognition'
import { backButton, field } from './recitation-styles'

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
  const [word, setWord] = useState('')
  const [invalid, setInvalid] = useState(false)
  const reference = useRef<HTMLInputElement>(null)
  const manual = useRef<HTMLInputElement>(null)
  const result = scoreMarks(marks ?? [])
  const switching = useRef(false)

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

        const form = event.currentTarget
        const fields = new FormData(form)

        if (!marks)
          return onComplete(form, { mistakes: Number(fields.get('mistakes')) })

        if (!word) return onComplete(form, { marks, mistakes: result.mistakes })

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
          className="m-0 flex min-w-0 w-full flex-wrap items-end gap-3 border-0 p-0"
          disabled={disabled}
        >
          <legend>Enter each marked word as surah:aayah:word.</legend>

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
              {categories.map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
          </label>

          <label className={field}>
            History
            <select className="ui-field-size" name="history">
              <option value="">None</option>

              {Object.keys(weights).map((colour) => (
                <option key={colour}>{colour}</option>
              ))}
            </select>
          </label>

          <button className={backButton} type="submit" disabled={!word}>
            Add mark
          </button>

          {invalid && (
            <p role="alert" className="m-0 w-full text-book-mark">
              Enter a word in {record.first_aayah.join(':')}–
              {record.last_aayah.join(':')} using surah:aayah:word.
            </p>
          )}

          {marks.map((mark) => (
            <div
              className="flex w-full flex-wrap items-center justify-between"
              key={mark.ref}
            >
              <span>
                {mark.ref} · {mark.kind} · {mark.history ?? 'New'}
              </span>

              <button
                className={backButton}
                aria-label={`Remove ${mark.ref}`}
                type="button"
                onClick={() => {
                  setMarks(marks.filter((item) => item.ref !== mark.ref))
                  reference.current?.focus()
                }}
              >
                Remove
              </button>
            </div>
          ))}

          <strong className="w-full" aria-live="polite">
            Count {result.mistakes} · Score {result.score}
          </strong>

          <button
            className={backButton}
            type="button"
            onClick={() => {
              setMarks(undefined)
              setWord('')
              setInvalid(false)
              switching.current = true
            }}
          >
            Manual count
          </button>

          {!word && submit}
        </fieldset>
      )}
    </form>
  )
}
