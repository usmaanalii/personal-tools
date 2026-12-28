import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Icon,
  IconButton,
} from '@scratch-pages/ui'
import { getAayahReference } from '../src/features/study/study-mushaf-location'
import { type BookPage, describePage } from './enrolment'
import { getPracticeResult, scoreMarks, sortMarks } from './practice'
import { backButton, meta, subheading } from './recitation-styles'
import { formatBookDate } from './book-date'
import { MarkedAayah } from './marked-aayah'

function formatEvents(count: number) {
  return `${count} ${count === 1 ? 'event' : 'events'}`
}

function getSessions(page: BookPage) {
  return page.completions
    .map((read) => ({ ...read, ...getPracticeResult(page, read) }))
    .sort(
      (a, b) =>
        b.completed_date.localeCompare(a.completed_date) ||
        b.scheduled_date.localeCompare(a.scheduled_date),
    )
}

function SessionDetails({
  edition,
  session,
  result,
}: {
  readonly session: ReturnType<typeof getSessions>[number]
  readonly edition: BookPage['edition']
  readonly result: ReturnType<typeof scoreMarks> | null
}) {
  const { scheduled_date, score, count, due, superseded } = session

  return (
    <article
      aria-label={`Scheduled ${scheduled_date}`}
      className="grid gap-1 border-0 border-t border-solid border-book-rule py-2"
    >
      <span className="text-book-muted">
        Scheduled {formatBookDate(scheduled_date, 'full')}
      </span>

      {result && (
        <strong>
          {formatEvents(result.mistakes)} · Score {result.score}
        </strong>
      )}

      {result && (
        <ol className="my-1 ps-6">
          {result.events.map(({ words }) => (
            <li key={words[0]?.ref}>
              {words.map((mark) => (
                <div key={mark.ref}>
                  <MarkedAayah edition={edition} mark={mark} />

                  <span className="text-xs text-book-muted">
                    {mark.ref} · {mark.kind}
                    {mark.history && ` · Tarteel history: ${mark.history}`}
                  </span>
                </div>
              ))}
            </li>
          ))}
        </ol>
      )}

      {score === null ? (
        <span className="text-book-muted">Mistakes not recorded</span>
      ) : (
        <span>
          {result
            ? 'Session score'
            : `Manual count ${session.mistakes} · Score`}{' '}
          {score}
          {due && ` · ${count} of 3 repetitions`}
          {superseded && ' · Superseded'}
        </span>
      )}
    </article>
  )
}

function HistoryRows({ page }: { readonly page: BookPage }) {
  if (!page.completions.length)
    return <p>No confirmed readings for this passage yet.</p>

  const sessions = getSessions(page)
  const words = sortMarks(sessions.flatMap((read) => read.marks ?? []))
  const references = [
    ...new Set(words.map(({ ref }) => getAayahReference(ref))),
    ...(sessions.some((session) => !session.marks?.length)
      ? ['Unassigned']
      : []),
  ]

  return references.map((aayah) => {
    const readings = sessions
      .map((session) => {
        const marks = session.marks?.filter(
          ({ ref }) => getAayahReference(ref) === aayah,
        )

        return { session, result: marks?.length ? scoreMarks(marks) : null }
      })
      .filter(
        ({ session, result }) =>
          result || (aayah === 'Unassigned' && !session.marks?.length),
      )
    const total = readings.reduce(
      (sum, { result }) => sum + (result?.mistakes ?? 0),
      0,
    )
    const dates = [
      ...new Set(readings.map(({ session }) => session.completed_date)),
    ]

    return (
      <section
        key={aayah}
        aria-label={aayah}
        className="border-0 border-t border-solid border-book-ink py-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className={subheading}>{aayah}</h3>

          {total > 0 && (
            <strong className="text-book-mark">
              {formatEvents(total)} · {readings.length}{' '}
              {readings.length === 1 ? 'session' : 'sessions'}
            </strong>
          )}
        </div>

        {dates.map((date) => (
          <div key={date}>
            <h4 className="mt-3 mb-1 font-book-mono">
              <time dateTime={date}>{formatBookDate(date, 'full')}</time>
            </h4>

            {readings
              .filter(({ session }) => session.completed_date === date)
              .map(({ session, result }) => (
                <SessionDetails
                  edition={page.edition}
                  key={session.scheduled_date}
                  session={session}
                  result={result}
                />
              ))}
          </div>
        ))}
      </section>
    )
  })
}

export function PassageHistory({ page }: { readonly page: BookPage }) {
  return (
    <DialogRoot>
      <DialogTrigger asChild>
        <button type="button" className={backButton}>
          <Icon name="history" /> Mistake history
        </button>
      </DialogTrigger>

      <DialogContent className="bg-book-paper! text-book-ink! px-3 pb-3">
        <header className="sticky top-0 flex items-center justify-between gap-2 bg-book-paper py-2">
          <DialogTitle className="m-0! font-book-slab! text-lg! text-book-ink!">
            Mistake history
          </DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close mistake history" />
          </DialogClose>
        </header>

        <p className={meta}>
          {describePage(page)} · Started{' '}
          {formatBookDate(page.start_date, 'full')}
        </p>

        <HistoryRows page={page} />
      </DialogContent>
    </DialogRoot>
  )
}
