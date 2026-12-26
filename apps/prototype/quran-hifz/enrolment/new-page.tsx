import { defaultQulEdition } from '@prototype/src/features/mushaf/mushaf-source'
import { Icon } from '@scratch-pages/ui'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  pageCount,
  validPage,
} from '@prototype/src/features/mushaf/mushaf-pages'
import {
  type MushafSourceChoice,
  MushafSourceSelect,
} from '@prototype/src/features/mushaf/mushaf-source-select'
import { describePage, type Entry, getPassage, loadPage } from '../enrolment'
import {
  backButton,
  field,
  meta,
  primaryButton,
  viewHeading,
} from '../recitation-styles'
import { getToday } from '../schedule'

type SavePage = (record: Entry) => Promise<void>

function Passage({
  record,
  onSave,
  setPending,
}: {
  readonly record: Entry
  readonly onSave: SavePage
  readonly setPending: (pending: boolean) => void
}) {
  const [first, setFirst] = useState(record.first_aayah.join(':'))
  const [last, setLast] = useState(record.last_aayah.join(':'))
  const [submitted, setSubmitted] = useState<Entry>()
  const [status, setStatus] = useState<
    'editing' | 'saving' | 'failed' | 'invalid'
  >('editing')
  const invalid = status === 'invalid'
  const firstInput = useRef<HTMLInputElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const locked = status === 'saving' || Boolean(submitted)
  const saveLabel = status === 'failed' ? 'Retry save' : 'Start today'

  useLayoutEffect(() => {
    const active = document.activeElement

    if (active !== document.body && active !== saveButton.current) return

    if (status === 'invalid') firstInput.current?.focus()
    if (status === 'failed') saveButton.current?.focus()
  }, [status])

  async function save() {
    setPending(true)
    setStatus('saving')

    try {
      const passage =
        submitted ??
        (await getPassage({ ...record, start_date: getToday() }, first, last))

      if (!passage) {
        setStatus('invalid')
        return
      }

      setSubmitted(passage)
      await onSave(passage)
    } catch {
      setStatus('failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <p className={meta}>{describePage(record)}</p>

      <label className={field}>
        First aayah
        <input
          disabled={locked}
          value={first}
          ref={firstInput}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'book-range-error' : undefined}
          onChange={(event) => {
            setFirst(event.target.value)
            setStatus('editing')
          }}
        />
      </label>

      <label className={field}>
        Last aayah
        <input
          disabled={locked}
          value={last}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'book-range-error' : undefined}
          onChange={(event) => {
            setLast(event.target.value)
            setStatus('editing')
          }}
        />
      </label>

      {invalid && (
        <p id="book-range-error" role="alert">
          Enter a valid range in surah:aayah order that includes part of page{' '}
          {record.page}.
        </p>
      )}

      <p>Memorise today · {submitted?.start_date ?? getToday()}</p>

      {status === 'failed' && (
        <p role="alert">Couldn’t confirm the save. Retry to check your page.</p>
      )}

      <button
        type="button"
        className={primaryButton}
        disabled={status === 'saving'}
        ref={saveButton}
        onClick={save}
      >
        <Icon name={status === 'failed' ? 'retry' : 'play'} />

        {status === 'saving' ? 'Saving…' : saveLabel}
      </button>
    </>
  )
}

export function NewPage({
  onSave,
  onBack,
}: {
  readonly onSave: SavePage
  readonly onBack: () => void
}) {
  const [choice, setChoice] = useState<MushafSourceChoice>(defaultQulEdition)
  const [page, setPage] = useState('')
  const [pending, setPending] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  const [record, setRecord] = useState<Entry>()
  const [failed, setFailed] = useState(false)
  const invalidPage = page !== '' && !validPage(Number(page))

  useLayoutEffect(() => heading.current?.focus(), [])

  useEffect(() => {
    const controller = new AbortController()
    if (validPage(Number(page))) {
      loadPage(choice, Number(page), controller.signal)
        .then((value) => {
          if (!controller.signal.aborted) setRecord(value)
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true)
        })
    }

    return () => controller.abort()
  }, [choice, page])

  return (
    <>
      <button
        type="button"
        className={backButton}
        aria-label="Back to Today"
        disabled={pending}
        onClick={onBack}
      >
        <Icon name="back" /> Today
      </button>

      <h2 className={viewHeading} ref={heading} tabIndex={-1}>
        New page
      </h2>

      <fieldset
        disabled={pending}
        className="m-0 grid min-w-0 max-w-md gap-4 border-0 p-0 pt-4"
      >
        <MushafSourceSelect
          studyEditions
          value={choice}
          onChange={(value) => {
            setChoice(value)
            setFailed(false)
            setRecord(undefined)
          }}
        />

        <label className={field}>
          Page
          <input
            type="number"
            min="1"
            max={pageCount}
            aria-invalid={invalidPage}
            aria-describedby={invalidPage ? 'book-page-error' : undefined}
            value={page}
            onChange={(event) => {
              setPage(event.target.value)
              setRecord(undefined)
              setFailed(false)
            }}
          />
        </label>

        {invalidPage && (
          <p id="book-page-error" role="alert">
            Enter a page from 1 to {pageCount}.
          </p>
        )}

        {failed && (
          <p role="alert">Couldn’t load this page. Enter the page again.</p>
        )}

        {record && (
          <Passage record={record} onSave={onSave} setPending={setPending} />
        )}
      </fieldset>
    </>
  )
}
