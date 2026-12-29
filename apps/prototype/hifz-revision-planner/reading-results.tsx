import type { UseMutationResult } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getAssignedPassage } from './practice-passages'
import { type CurrentMark, getPracticeResult, sortMarks } from './practice'
import {
  type BookPage,
  describePage,
  pageKey,
  matchesSalah,
  type SalahChange,
  type AayahRange,
} from './enrolment'
import { PassageExcerpt } from './passage-excerpt'
import { surahNames } from '../src/features/mushaf/surah-names'
import { primaryButton, subheading } from './recitation-styles'
import { getCalendarDate, getGraduation, getToday } from './schedule'
import { SalahPassage, PracticePassages } from './salah-passage'
import { formatBookDate } from './book-date'
import { MarkedAayah } from './marked-aayah'
import { useState } from 'react'

type SalahSave = UseMutationResult<void, Error, SalahChange>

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

export function ReadingResults({
  pages,
  save,
  completed,
}: {
  readonly completed: boolean
  readonly pages: readonly BookPage[]
  readonly save: SalahSave
}) {
  const [history, setHistory] = useState(false)
  const client = useAccountQueryClient()
  const today = getToday()
  const results = pages
    .flatMap((page) => {
      const final = getGraduation(page)

      return page.completions.map((read) => {
        const practice = getPracticeResult(read)
        const graduated = read === final?.read ? final.date : undefined
        const recent =
          read.completed_date === today ||
          read.completed_date === getCalendarDate(today, -1)
        const active = practice.suggested && recent

        return {
          page,
          read,
          graduated,
          practice,
          active,
          recent,
          current: recent || graduated === today,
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
  const current = results.filter((item) => item.current)
  const earlier = results.filter((item) => !item.current)

  if (!results.length) return null

  function renderResult({
    page,
    read,
    graduated,
    practice,
    active,
    recent,
  }: (typeof results)[number]) {
    const { score, reason, suggested } = practice
    const saved = read.salah?.filter((item) => item.recited_date === today)
    const label = `${describePage(page)}, started ${page.start_date}, scheduled ${read.scheduled_date}`

    function controls(range: AayahRange) {
      const passage = {
        recited_date: today,
        from_aayah: range.first_aayah,
        to_aayah: range.last_aayah,
      }
      const source = page.completions.find((item) =>
        item.salah?.some((value) => matchesSalah(value, passage)),
      )
      const failed =
        save.isError &&
        pageKey(save.variables.page) === pageKey(page) &&
        matchesSalah(save.variables.passage, passage)
      const action = source ? 'Undo' : 'Recited in salah'
      const title = failed ? 'Retry salah' : action

      return (
        <div className="flex flex-wrap items-center gap-2">
          <span role="status">
            {source && `Recited in salah · ${formatBookDate(today)}`}
          </span>

          {failed && (
            <span role="alert">
              Couldn’t confirm this change. Please retry.
            </span>
          )}

          <button
            type="button"
            aria-disabled={save.isPending}
            onClick={() => {
              if (save.isPending) return

              save.mutate({
                page,
                scheduled: source?.scheduled_date ?? read.scheduled_date,
                passage: source
                  ? passage
                  : { ...passage, recited_date: getToday() },
                action: source ? 'undo' : 'record',
              })
            }}
            aria-label={`${title} for ${getAssignedPassage(range)}, ${label}`}
            className={primaryButton}
          >
            {title}
          </button>
        </div>
      )
    }

    return (
      <article
        key={pageKey(page) + read.scheduled_date}
        aria-label={label}
        className="grid grid-cols-1 justify-items-start gap-2 border-0 border-t border-solid border-book-rule py-4"
      >
        <span className="flex w-full flex-wrap items-baseline justify-between gap-1">
          <strong className={subheading}>
            Page {page.page} ·{' '}
            <bdi lang="ar" dir="rtl">
              {surahNames[page.first_aayah[0] - 1]}
            </bdi>
          </strong>

          <span className="text-sm text-book-muted">
            {getAssignedPassage(page)} ·{' '}
            {formatBookDate(read.scheduled_date, 'full')}
          </span>
        </span>

        {active && <PassageExcerpt record={page} client={client} />}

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

        {active && (
          <PracticePassages
            page={page}
            marks={read.marks}
            saved={saved}
            controls={controls}
          />
        )}

        {recent && !suggested && (
          <details className="w-full">
            <summary className="cursor-pointer py-3 font-book-slab font-bold">
              Salah
            </summary>

            <SalahPassage
              page={page}
              range={page}
              marks={read.marks ?? []}
              saved={saved}
              controls={controls}
            />
          </details>
        )}

        <MarkedWords
          page={page}
          marks={read.marks ?? []}
          inline={recent && !suggested}
        />

        {score !== null && (
          <details className="w-full">
            <summary className="cursor-pointer py-3 font-book-slab font-bold">
              Score breakdown
            </summary>

            <span>
              {reason} · {suggested ? 'Score reached 3' : 'No extra practice'}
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
      <details open={current.some((item) => item.active) || completed}>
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
