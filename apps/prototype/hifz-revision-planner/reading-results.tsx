import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { loadPracticePassages, getAssignedPassage } from './practice-passages'
import {
  type CurrentMark,
  getPracticeDeadline,
  getPracticeResult,
  sortMarks,
} from './practice'
import { type BookPage, describePage, pageKey, entry } from './enrolment'
import type { CompletionSave } from './recitations'
import { primaryButton, subheading } from './recitation-styles'
import { getGraduation, getToday } from './schedule'
import { PassagePreview } from './passage-preview'
import { formatBookDate } from './book-date'
import { MarkedAayah } from './marked-aayah'
import { useState } from 'react'

function MarkedWords({
  page,
  marks,
  inline,
}: {
  readonly page: BookPage
  readonly marks: readonly CurrentMark[]
  readonly inline: boolean
}) {
  const [open, setOpen] = useState(false)

  if (!marks.length) return null

  if (inline && marks.length === 1 && marks[0])
    return <MarkedAayah edition={page.edition} mark={marks[0]} />

  return (
    <details
      className="w-full"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer py-3 font-book-slab font-bold">
        <span>Marked words</span> · {marks.length}
      </summary>

      {open &&
        sortMarks(marks).map((mark) => (
          <MarkedAayah key={mark.ref} edition={page.edition} mark={mark} />
        ))}
    </details>
  )
}

function PracticePassages({
  children,
  page,
  marks = [],
}: {
  readonly page: BookPage
  readonly children: React.ReactNode
  readonly marks: readonly CurrentMark[] | undefined
}) {
  const client = useAccountQueryClient()
  const { data, isError } = useQuery(
    {
      enabled: marks.length > 0,
      queryKey: ['practice-layout', pageKey(page), marks],
      queryFn: ({ signal }) => loadPracticePassages(page, marks, signal),
    },
    client,
  )

  if (!marks.length || isError) {
    return (
      <>
        <strong>Practise the whole passage · {getAssignedPassage(page)}</strong>

        {isError && (
          <span>Couldn’t locate all marks. Context unavailable.</span>
        )}

        <PassagePreview range={page} marks={marks}>
          {children}
        </PassagePreview>
      </>
    )
  }

  if (!data) return null

  return data.map((suggestion) => (
    <div className="grid gap-1" key={suggestion.reason}>
      <strong>Practise {getAssignedPassage(suggestion.range)}</strong>

      <span>{suggestion.reason}</span>

      {suggestion.missingPrevious && <span>Previous aayah unavailable.</span>}

      {suggestion.missingNext && <span>Following aayah unavailable.</span>}

      <PassagePreview range={suggestion.range} marks={marks}>
        {children}
      </PassagePreview>
    </div>
  ))
}

export function ReadingResults({
  pages,
  save,
}: {
  readonly pages: readonly BookPage[]
  readonly save: CompletionSave
}) {
  const [history, setHistory] = useState(false)
  const today = getToday()
  const results = pages
    .flatMap((page) => {
      const final = getGraduation(page)

      return page.completions.map((read) => {
        const practice = getPracticeResult(page, read)
        const deadline = practice.due
          ? getPracticeDeadline(page, read)
          : read.completed_date
        const incomplete = today > deadline || practice.superseded
        const active = practice.due && practice.count < 3 && !incomplete
        const graduated = read === final?.read ? final.date : undefined
        const recent =
          active ||
          read.completed_date === today ||
          graduated === today ||
          (save.variables?.scheduled_date === read.scheduled_date &&
            pageKey(save.variables) === pageKey(page))

        return {
          page,
          read,
          graduated,
          practice,
          deadline,
          incomplete,
          active,
          recent,
        }
      })
    })
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.read.completed_date.localeCompare(a.read.completed_date) ||
        a.page.page - b.page.page ||
        b.read.scheduled_date.localeCompare(a.read.scheduled_date),
    )
  const current = results.filter((item) => item.recent)
  const earlier = results.filter((item) => !item.recent)

  if (!results.length) return null

  function renderResult({
    page,
    read,
    graduated,
    practice,
    deadline,
    incomplete,
    recent,
  }: (typeof results)[number]) {
    const { score, reason, due, count } = practice
    const failed =
      save.isError &&
      save.variables.scheduled_date === read.scheduled_date &&
      pageKey(save.variables) === pageKey(page)
    const action = failed ? 'Retry repetition' : 'Log repetition'
    const label = `${describePage(page)}, started ${page.start_date}, scheduled ${read.scheduled_date}`
    const controls = (
      <>
        <span role="status">
          {count} of 3 repetitions · By {formatBookDate(deadline)}
        </span>

        <progress
          aria-label="Repetitions"
          className="h-2 w-full accent-book-mark"
          value={count}
          max={3}
        />

        {failed && (
          <p role="alert">
            Couldn’t confirm this repetition. Retry to check the saved count.
          </p>
        )}

        <button
          type="button"
          disabled={save.isPending}
          onClick={() =>
            save.mutate({
              ...entry.parse(page),
              ...read,
              repetitions: count + 1,
            })
          }
          aria-label={`${action} for ${label}`}
          className={primaryButton}
        >
          {action}
        </button>
      </>
    )

    return (
      <article
        key={pageKey(page) + read.scheduled_date}
        aria-label={label}
        className="grid grid-cols-1 justify-items-start gap-2 border-0 border-t border-solid border-book-rule py-4"
      >
        <span className="flex w-full flex-wrap items-baseline justify-between gap-1">
          <strong className={subheading}>Page {page.page}</strong>

          <span className="text-sm text-book-muted">
            {getAssignedPassage(page)} ·{' '}
            {formatBookDate(read.scheduled_date, 'full')}
          </span>
        </span>

        {graduated && (
          <strong>Graduated · {formatBookDate(graduated, 'full')}</strong>
        )}

        {score === null ? (
          <span className="text-book-muted">Mistakes not recorded</span>
        ) : (
          <strong>
            Count {read.mistakes} · Score {score}
          </strong>
        )}

        {due && count === 3 && (
          <span role="status">3 of 3 repetitions · Practice complete</span>
        )}

        {due && count < 3 && incomplete && (
          <span>
            {count} of 3 repetitions · {3 - count} incomplete
          </span>
        )}

        {due && count < 3 && !incomplete && (
          <>
            <PracticePassages page={page} marks={read.marks}>
              {controls}
            </PracticePassages>

            {controls}
          </>
        )}

        <MarkedWords
          page={page}
          marks={read.marks ?? []}
          inline={recent && !due}
        />

        {score !== null && (
          <details className="w-full">
            <summary className="cursor-pointer py-3 font-book-slab font-bold">
              Score breakdown
            </summary>

            <span>
              {reason} · {due ? 'Score reached 3' : 'No extra practice'}
            </span>
          </details>
        )}
      </article>
    )
  }

  return (
    <section
      aria-label="Reading results"
      className="mb-3 border-0 border-y border-solid border-book-rule"
    >
      <details open={current.some((item) => item.active) || save.isSuccess}>
        <summary className="cursor-pointer py-4 font-book-slab font-bold">
          <span>Reading results</span>

          <span className="float-end font-sans text-sm text-book-muted">
            {results.length} {results.length === 1 ? 'reading' : 'readings'}
          </span>
        </summary>

        {current.map(renderResult)}

        {earlier.length > 0 && (
          <details onToggle={(event) => setHistory(event.currentTarget.open)}>
            <summary className="cursor-pointer py-4 font-bold text-book-muted">
              <span>Earlier readings</span> · {earlier.length}
            </summary>

            {history && earlier.map(renderResult)}
          </details>
        )}
      </details>
    </section>
  )
}
