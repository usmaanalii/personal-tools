import { Icon } from '@scratch-pages/ui'
import type { UseMutationResult } from '@tanstack/react-query'
import { formatBookDate } from './book-date'
import {
  type BookPage,
  type Reading,
  type SalahChange,
  matchesSalah,
  pageKey,
  type AayahRange,
} from './enrolment'
import { eventsFor } from './reading-insights'
import { getAssignedPassage } from './practice-passages'
import { outlineButton } from './recitation-styles'
import { SalahPassage, PracticePassages } from './salah-passage'
import { getToday } from './schedule'

export type PracticeSave = UseMutationResult<void, Error, SalahChange>

export function PracticeLog({
  page,
  read,
  save,
  suggest = false,
}: {
  readonly page: BookPage
  readonly read: Reading
  readonly save: PracticeSave
  readonly suggest?: boolean
}) {
  const today = getToday()
  const events = eventsFor(page)
  const saved = [
    ...new Map(
      events
        .filter((e) => e.recited_date === today)
        .map((e) => [`${e.from_aayah.join(':')}-${e.to_aayah.join(':')}`, e]),
    ).values(),
  ]
  function controls(range: AayahRange) {
    const passage = {
      recited_date: today,
      from_aayah: range.first_aayah,
      to_aayah: range.last_aayah,
    }
    function action(table: SalahChange['table']) {
      const salah = table === 'salah'
      const kind = salah ? 'In salah' : 'Repeated'
      const entries = events.filter(
        (event) =>
          event.kind === kind &&
          matchesSalah(event, { ...passage, recited_date: event.recited_date }),
      )
      const latest = entries.at(-1)
      const source = latest?.recited_date === today ? latest : undefined
      const failed =
        save.isError &&
        save.variables.table === table &&
        pageKey(save.variables.page) === pageKey(page) &&
        matchesSalah(save.variables.passage, passage)
      const title = failed
        ? salah
          ? 'Retry salah'
          : 'Retry repetition'
        : source
          ? `Undo ${kind}`
          : salah
            ? 'Recited in salah'
            : kind
      return (
        <div className="grid content-start gap-1">
          <button
            type="button"
            className={outlineButton}
            aria-pressed={Boolean(source)}
            aria-disabled={save.isPending}
            aria-label={`${title} for ${getAssignedPassage(range)}, Page ${page.page}, started ${page.start_date}, scheduled ${read.scheduled_date}`}
            onClick={() => {
              if (save.isPending) return
              save.mutate({
                page,
                table,
                scheduled: source?.scheduled ?? read.scheduled_date,
                passage: {
                  ...passage,
                  recited_date: source?.recited_date ?? getToday(),
                },
                action: source ? 'undo' : 'record',
              })
            }}
          >
            <Icon name={source ? 'check' : salah ? 'bookmark' : 'retry'} />

            {failed ? title : source ? 'Undo' : kind}
          </button>

          <small role="status" className="text-book-muted">
            {latest &&
              `${salah ? 'Recited in salah' : 'Repeated'} · ${formatBookDate(latest.recited_date)}`}
          </small>

          {failed && (
            <span role="alert">
              Couldn’t confirm this change. Please retry.
            </span>
          )}
        </div>
      )
    }
    return (
      <div className="grid w-full grid-cols-2 gap-2">
        {action('salah')}

        {action('repeats')}
      </div>
    )
  }
  return (
    <section aria-label="Practice" className="grid w-full gap-1">
      {suggest ? (
        <PracticePassages
          page={page}
          marks={read.marks}
          saved={saved}
          controls={controls}
        />
      ) : (
        <>
          <strong className="font-book-slab">
            Practice · {getAssignedPassage(page)}
          </strong>

          <SalahPassage
            page={page}
            range={page}
            marks={read.marks ?? []}
            saved={saved}
            controls={controls}
          />
        </>
      )}
    </section>
  )
}
