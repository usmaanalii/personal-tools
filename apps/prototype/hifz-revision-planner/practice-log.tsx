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
      const undo = salah && source
      const attempt = source?.attempt_id
      const target = `for ${getAssignedPassage(range)}, Page ${page.page}, started ${page.start_date}, scheduled ${read.scheduled_date}`
      const failed =
        save.isError &&
        !save.variables.passage.marks &&
        save.variables.table === table &&
        pageKey(save.variables.page) === pageKey(page) &&
        matchesSalah(save.variables.passage, passage)
      const retry = salah ? 'Retry salah' : 'Retry repetition'
      const label = salah ? 'Recited in salah' : kind
      const title = undo ? `Undo ${kind}` : label
      const icon = salah ? 'bookmark' : 'retry'
      const text = salah ? kind : `Repeated × ${entries.length}`
      const button = undo ? 'Undo' : text

      return (
        <div className="grid content-start gap-1">
          <button
            type="button"
            className={outlineButton}
            aria-pressed={salah ? Boolean(source) : undefined}
            aria-disabled={save.isPending}
            aria-label={`${failed ? retry : title} ${target}${salah ? '' : ', × ' + entries.length}`}
            onClick={() => {
              if (save.isPending) return

              if (failed) return save.mutate(save.variables)

              save.mutate({
                page,
                table,
                scheduled: undo ? undo.scheduled : read.scheduled_date,
                passage: {
                  ...passage,
                  ...(!salah && { attempt_id: crypto.randomUUID() }),
                  recited_date: undo ? undo.recited_date : getToday(),
                },
                action: undo ? 'undo' : 'record',
              })
            }}
          >
            <Icon name={undo ? 'check' : icon} />

            {failed ? retry : button}
          </button>

          {!salah && attempt && !failed && (
            <button
              type="button"
              className="min-h-11 cursor-pointer border-0 bg-transparent text-sm text-book-mark hover:underline"
              aria-label={`Undo Repeated ${target}`}
              disabled={save.isPending}
              onClick={() =>
                save.mutate({
                  page,
                  table,
                  scheduled: source.scheduled,
                  passage: { ...passage, attempt_id: attempt },
                  action: 'undo',
                })
              }
            >
              Undo latest
            </button>
          )}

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
