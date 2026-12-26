import { Icon } from '@scratch-pages/ui'
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import {
  formatDate,
  marks,
  pageAayahRanges,
  type RecitationPageNumber,
} from './recitation-fixture'

import {
  backButton,
  ledgerTable,
  meta,
  paragraph,
  primaryButton,
  viewHeading,
} from './recitation-styles'

export type ReviewMark = {
  readonly aayah: string
  readonly events: number
}

export function getEventTotal(marks: readonly ReviewMark[]) {
  return marks.reduce((sum, mark) => sum + mark.events, 0)
}

export type SavedReview = {
  readonly page: number
  readonly date: number
  readonly marks: readonly ReviewMark[]
}

export function ReviewMarks({
  page,
  date,
  finished,
  sampleMarks,
  save,
  onSaved,
  onBack,
  headingRef,
}: {
  readonly page: RecitationPageNumber
  readonly date: number
  readonly finished: SavedReview | undefined
  readonly sampleMarks: boolean
  readonly save: () => Promise<void>
  readonly onBack: () => void
  readonly headingRef: React.Ref<HTMLHeadingElement>
  readonly onSaved: (review: SavedReview) => void
}) {
  const [draft, setDraft] = useState<readonly ReviewMark[]>(() => {
    if (finished) return finished.marks

    const [first, last] = pageAayahRanges[page]
    const recorded = sampleMarks ? marks : []

    return Array.from({ length: last - first + 1 }, (_, index) => {
      const aayah = `17:${first + index}`

      return {
        aayah,
        events: recorded.find((mark) => mark.aayah === aayah)?.events ?? 0,
      }
    })
  })
  const [status, setStatus] = useState<'ready' | 'saving' | 'failed'>('ready')
  const [editing, setEditing] = useState<{
    readonly aayah: string
    readonly value: string
  }>()
  const total = getEventTotal(draft)
  const completion = useRef<HTMLParagraphElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const started = useRef(false)

  useLayoutEffect(() => {
    if (!finished || !started.current) return

    const active = document.activeElement

    if (active === document.body || active === back.current)
      completion.current?.focus()
  }, [finished])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (status === 'saving' || finished) return

    started.current = true
    setStatus('saving')

    try {
      await save()
    } catch {
      setStatus('failed')
      return
    }

    onSaved({ page, date, marks: draft })
  }

  return (
    <>
      <button
        type="button"
        className={backButton}
        aria-label="Back to Today"
        ref={back}
        aria-disabled={status === 'saving' && !finished}
        onClick={() => {
          if (status !== 'saving' || finished) onBack()
        }}
      >
        <Icon name="back" /> Today
      </button>

      <h2 className={viewHeading} tabIndex={-1} ref={headingRef}>
        Review marks
      </h2>

      <form onSubmit={submit}>
        <p className={meta}>
          Page {page} · {formatDate(date)}
        </p>

        <table className={ledgerTable}>
          <caption className="sr-only">Recitation mistakes by aayah</caption>

          <thead>
            <tr>
              <th scope="col">Aayah</th>

              <th scope="col">Mistakes</th>
            </tr>
          </thead>

          <tbody>
            {draft.map((mark) => {
              const count =
                editing?.aayah === mark.aayah ? editing.value : mark.events

              return (
                <tr key={mark.aayah}>
                  <th scope="row">{mark.aayah}</th>

                  <td>
                    {finished ? (
                      mark.events
                    ) : (
                      <input
                        className="min-h-11 w-18 max-w-full rounded-[0.2rem] border border-solid border-book-rule bg-book-paper text-center font-[family-name:inherit] text-base leading-[inherit] text-inherit"
                        type="text"
                        inputMode="numeric"
                        aria-label={`Mistakes for aayah ${mark.aayah}`}
                        value={count}
                        placeholder={String(mark.events)}
                        disabled={status === 'saving'}
                        onFocus={() =>
                          setEditing({ aayah: mark.aayah, value: '' })
                        }
                        onClick={() =>
                          setEditing({ aayah: mark.aayah, value: '' })
                        }
                        onBlur={() => setEditing(undefined)}
                        onChange={(event) => {
                          const value = event.currentTarget.value
                          const events = Number(value)

                          if (
                            !/^\d*$/.test(value) ||
                            !Number.isSafeInteger(events)
                          )
                            return

                          setEditing({ aayah: mark.aayah, value })
                          setDraft((current) =>
                            current.map((item) =>
                              item.aayah === mark.aayah
                                ? { ...item, events }
                                : item,
                            ),
                          )
                        }}
                      />
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <p className={paragraph}>
          {total} {total === 1 ? 'mistake' : 'mistakes'} total
        </p>

        {status === 'failed' && (
          <p className={paragraph} role="alert">
            Could not save the review. Your marks are still here.
          </p>
        )}

        {finished && (
          <p className={paragraph} role="status" tabIndex={-1} ref={completion}>
            Recitation recorded.
          </p>
        )}

        {!finished && (
          <>
            <p className={paragraph} role="status">
              {status === 'saving' && 'Saving review…'}
            </p>

            <button
              type="submit"
              className={primaryButton}
              aria-disabled={status === 'saving'}
            >
              <Icon name={status === 'failed' ? 'retry' : 'check'} />

              {status === 'failed' ? 'Retry save' : 'Confirm review'}
            </button>
          </>
        )}
      </form>
    </>
  )
}
