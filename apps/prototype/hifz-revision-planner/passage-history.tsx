import {
  DialogClose,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  Icon,
  IconButton,
} from '@scratch-pages/ui'
import { useState } from 'react'
import { type BookPage, describePage, type Reading } from './enrolment'
import {
  countMarks,
  groupMarks,
  mistakeLabel,
  type CurrentMark,
} from './practice'
import {
  backButton,
  dialogSummary,
  disclosure,
  tabButton,
  meta,
} from './recitation-styles'
import { formatBookDate } from './book-date'
import { SalahHistory } from './salah-history'
import { MarkedAayah } from './marked-aayah'
import { compareReadings, readingTime } from './reading-insights'

export function AayahRows({
  page,
  marks,
}: {
  readonly page: Pick<BookPage, 'edition'>
  readonly marks: readonly CurrentMark[]
}) {
  return [...groupMarks(marks)].map(([aayah, words]) => (
    <section
      aria-label={aayah}
      key={aayah}
      className="border-0 border-t border-solid border-book-rule py-2"
    >
      <MarkedAayah edition={page.edition} marks={words} />
    </section>
  ))
}

function HistoryRows({
  page,
  selected,
}: {
  readonly page: BookPage
  readonly selected: Reading | undefined
}) {
  const [byReading, setByReading] = useState(Boolean(selected))
  const sessions = [...page.completions].sort(
    (a, b) =>
      compareReadings(b, a) || b.scheduled_date.localeCompare(a.scheduled_date),
  )
  if (!sessions.length)
    return <p>No confirmed readings for this passage yet.</p>
  const groups = groupMarks(
    [...sessions].reverse().flatMap((read) => read.marks ?? []),
  )
  const rows = [...groups]
    .map(([aayah, marks]) => {
      const readings = sessions.flatMap((read) => {
        const words = groupMarks(read.marks ?? []).get(aayah)
        return words ? [{ read, words }] : []
      })
      const words = [...new Map(marks.map((mark) => [mark.ref, mark])).values()]
      return { aayah, readings, words }
    })
    .sort((a, b) => b.readings.length - a.readings.length)
  const manual = sessions.filter((read) => !read.marks?.length)
  return (
    <>
      <div className="flex gap-4">
        {['By reading', 'By aayah'].map((title, i) => (
          <button
            type="button"
            className={tabButton}
            key={title}
            aria-current={byReading === (i === 0) ? 'page' : undefined}
            onClick={() => setByReading(i === 0)}
          >
            {title}
          </button>
        ))}
      </div>

      {byReading ? (
        sessions.map((read) => (
          <details
            key={read.scheduled_date}
            open={read === (selected ?? sessions[0])}
            className="border-0 border-t border-solid border-book-rule"
          >
            <summary className={dialogSummary}>
              {formatBookDate(read.completed_date, 'weekday')}{' '}
              {readingTime(read)} · {mistakeLabel(read.mistakes)}
            </summary>

            <small>
              Scheduled {formatBookDate(read.scheduled_date, 'full')}
            </small>

            {read.marks?.length ? (
              <AayahRows page={page} marks={read.marks} />
            ) : (
              <p>No marked words.</p>
            )}
          </details>
        ))
      ) : (
        <>
          <p className={meta}>
            {rows.length} {rows.length === 1 ? 'aayah' : 'aayaat'} · Most
            frequent first. Each word shows its latest mark.
          </p>

          {rows.map(({ aayah, words, readings }) => (
            <section
              aria-label={aayah}
              key={aayah}
              className="border-0 border-t border-solid border-book-rule py-2"
            >
              <MarkedAayah edition={page.edition} marks={words} />

              <details>
                <summary className={disclosure}>
                  Marked in {readings.length}{' '}
                  {readings.length === 1 ? 'reading' : 'readings'}
                </summary>

                {readings.map(({ read, words: items }) => (
                  <article
                    key={read.scheduled_date}
                    aria-label={`Scheduled ${read.scheduled_date}`}
                    className="py-2"
                  >
                    <strong>
                      {formatBookDate(read.completed_date, 'full')}{' '}
                      {readingTime(read)}
                    </strong>

                    <div>
                      {mistakeLabel(countMarks(items).mistakes)} · Scheduled{' '}
                      {formatBookDate(read.scheduled_date)}
                    </div>

                    {items.map((m) => (
                      <div className="text-sm text-book-muted" key={m.ref}>
                        {m.ref} · {m.kind}
                        {m.history && ` · Tarteel history: ${m.history}`}
                      </div>
                    ))}
                  </article>
                ))}

                <button
                  type="button"
                  className={backButton}
                  onClick={() => setByReading(true)}
                >
                  All readings
                </button>
              </details>
            </section>
          ))}

          {manual.length > 0 && (
            <section aria-label="Unassigned">
              <details>
                <summary className={dialogSummary}>
                  Unassigned · {manual.length}
                </summary>

                {manual.map((read) => (
                  <p key={read.scheduled_date}>
                    {formatBookDate(read.completed_date, 'full')} ·{' '}
                    {mistakeLabel(read.mistakes)}
                  </p>
                ))}
              </details>
            </section>
          )}
        </>
      )}
    </>
  )
}

export function PassageHistory({
  page,
  selected,
}: {
  readonly page: BookPage
  readonly selected?: Reading
}) {
  return (
    <DialogRoot>
      <DialogTrigger asChild>
        <button type="button" className={backButton}>
          <Icon name="history" />

          {selected ? 'History' : 'Mistake history'}
        </button>
      </DialogTrigger>

      <DialogContent className="book-dialog bg-book-paper! text-book-ink! px-3 pb-3">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-book-paper py-2">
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

        <SalahHistory page={page} />

        <HistoryRows page={page} selected={selected} />
      </DialogContent>
    </DialogRoot>
  )
}
