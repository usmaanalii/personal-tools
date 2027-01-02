import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import {
  Icon,
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
} from '@scratch-pages/ui'
import {
  defaultRepetitions,
  repetitionCounts,
} from '../src/features/recitation/repetitions'
import type { Plan } from '../src/features/recitation/recall'
import { surahNames } from '../src/features/mushaf/surah-names'
import {
  chapters,
  getAayahs,
  reference,
} from '../src/features/recitation/reference'
import { DeleteSession, DeletedSessions, sessionTitle } from './delete-session'
import { Flags } from './flags'
import type { useHistory } from './history'
import {
  displayTime,
  coversRead,
  pageCounts,
  practicePages,
  shortDate,
  threshold,
  timeOfDay,
  type Recitation,
  type Read,
  type Continuation,
} from './recitations'

const primary = 'border-0 bg-green-900 px-3 py-2 text-white'
const secondary =
  'border border-green-900 bg-transparent px-3 py-2 text-green-950'
const section = 'm-0 font-ui-heading text-lg leading-tight text-green-950'
const table =
  'w-full border-collapse text-center text-sm tabular-nums [&_tr]:border-b [&_tr]:border-ui-border [&_th]:py-2 [&_td]:py-3 [&_th:first-child]:text-left [&_td:first-child]:text-left'
type History = ReturnType<typeof useHistory>
const historyTime = new Intl.DateTimeFormat('en-US', { timeStyle: 'short' })

function getDates({
  started_at,
  ended_at,
}: Pick<Recitation, 'started_at' | 'ended_at'>) {
  const start = new Date(started_at)
  const end = new Date(ended_at)
  const years = start.getFullYear() !== end.getFullYear()

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: years ? 'numeric' : undefined,
  })
    .formatRange(start, end)
    .replace(/\s*–\s*/g, '–')
}

type Sitting = NonNullable<Read['sittings']>[number]

function getSittingTime(sitting: Sitting) {
  const start = new Date(sitting.started_at)
  const end = new Date(sitting.ended_at)

  if (historyTime.format(start) !== historyTime.format(end)) {
    return historyTime.formatRange(start, end)
  }

  return new Intl.DateTimeFormat('en-US', { timeStyle: 'medium' }).formatRange(
    start,
    end,
  )
}

function spansDays(session: Recitation) {
  return (
    new Date(session.started_at).toDateString() !==
    new Date(session.ended_at).toDateString()
  )
}

function getHistoryDate(session: Recitation) {
  if (spansDays(session)) return getDates(session)

  return `${shortDate(session.started_at)} · ${historyTime.format(new Date(session.started_at))}`
}

function getPassage({ from, to }: Sitting, multipleSurahs: boolean) {
  if (!to) return 'No words tracked'

  const [first, start] = from.split(':')
  const [last, end] = to.split(':')

  if (first !== last) return `${first}:${start}–${last}:${end}`
  if (multipleSurahs)
    return `${first}:${start}${start === end ? '' : `–${end}`}`
  if (start === end) return `Aayah ${start}`

  return `Aayahs ${start}–${end}`
}

function SessionTimes({ session }: { readonly session: Recitation }) {
  const sittings = session.reads.at(-1)?.sittings
  const paused =
    Date.parse(session.ended_at) -
    Date.parse(session.started_at) -
    session.active_ms -
    (session.reads.at(-1)?.away_ms ?? 0)

  if (!sittings || sittings.length < 2) {
    const timestamp = (value: string) =>
      spansDays(session)
        ? `${shortDate(value)} · ${timeOfDay(value)}`
        : timeOfDay(value)

    return (
      <dl className="m-0 grid grid-cols-[1fr_1fr_auto] gap-1 rounded-xl bg-green-50 p-3 text-sm tabular-nums">
        {Object.entries({
          Started: timestamp(session.started_at),
          Ended: timestamp(session.ended_at),
          Paused: displayTime(paused),
        }).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>

            <dd className="m-0 font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    )
  }

  const days = new Set(
    sittings.flatMap((item) => [
      new Date(item.started_at).toDateString(),
      new Date(item.ended_at).toDateString(),
    ]),
  ).size

  return (
    <details className="group rounded-xl bg-green-50 px-3 text-green-950">
      <summary className="flex cursor-pointer items-start justify-between gap-2 py-3 focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
        <span>
          <strong className="block">
            {sittings.length} sessions over {days} {days === 1 ? 'day' : 'days'}
          </strong>

          <span className="text-sm">
            {displayTime(session.active_ms)} active reading
          </span>
        </span>

        <span className="rotate-90 text-green-800 group-open:-rotate-90">
          <Icon name="next" />
        </span>
      </summary>

      <ol className="m-0 list-none p-0 text-sm tabular-nums">
        {sittings.map((item) => (
          <li key={item.started_at} className="border-t border-ui-border py-2">
            <strong className="flex flex-wrap justify-between gap-x-2">
              <span>
                {getDates(item)} · {getPassage(item, session.reads.length > 1)}
              </span>

              <span>{displayTime(item.active_ms)}</span>
            </strong>

            {getSittingTime(item)}
          </li>
        ))}
      </ol>

      <p className="m-0 border-t border-ui-border py-2 text-sm">
        Paused during sessions · {displayTime(paused)}
      </p>
    </details>
  )
}

function isFullRead(reads: readonly Read[]) {
  return reads.length > 0 && reads.every((read) => read.complete)
}

function SurahPair({
  first,
  last,
}: {
  readonly first: Read
  readonly last: Read
}) {
  const pair = useRef<HTMLElement>(null)
  const [wrapped, setWrapped] = useState(false)

  useEffect(() => {
    const element = pair.current

    if (!element || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(() => {
      const start = element.firstElementChild?.getBoundingClientRect()
      const end = element.lastElementChild?.getBoundingClientRect()

      if (start && end) setWrapped(end.top >= start.bottom)
    })

    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  return (
    <bdi
      ref={pair}
      lang="ar"
      dir="rtl"
      className="col-start-2 row-span-2 row-start-1 min-w-0 self-center text-right font-serif text-xl font-bold leading-8"
    >
      <span className="inline-block">
        {surahNames[first.surah - 1]}{' '}
        <span className="whitespace-nowrap text-lg font-normal text-green-800">
          ({first.from.toLocaleString('ar-EG')})
        </span>
      </span>{' '}
      <span className="inline-block">
        <span className="inline-block w-4 text-center text-sm font-normal text-green-800">
          {wrapped ? 'إلى' : '–'}
        </span>{' '}
        {surahNames[last.surah - 1]}{' '}
        <span className="whitespace-nowrap text-lg font-normal text-green-800">
          ({last.to.toLocaleString('ar-EG')})
        </span>
      </span>
    </bdi>
  )
}

function HistoryPassage({ session }: { readonly session: Recitation }) {
  const { reads } = session
  const first = reads[0]
  const last = reads.at(-1)

  if (first && last && first !== last && !isFullRead(reads)) {
    return <SurahPair first={first} last={last} />
  }

  return (
    <>
      <bdi
        lang={first ? 'ar' : 'en'}
        className="col-start-2 row-start-1 text-right font-serif text-2xl font-bold leading-normal"
      >
        {sessionTitle(session, surahNames)}
      </bdi>{' '}
      {first && !first.complete && <HistoryRange read={first} />}
    </>
  )
}

function HistoryRange({ read }: { readonly read: Read }) {
  return (
    <bdi
      lang="ar"
      dir="rtl"
      className="col-start-2 row-start-2 text-right font-serif text-xl font-normal text-green-800"
    >
      (<bdi dir="ltr">{read.from.toLocaleString('ar-EG')}</bdi>
      {read.from !== read.to && (
        <>
          –<bdi dir="ltr">{read.to.toLocaleString('ar-EG')}</bdi>
        </>
      )}
      )
    </bdi>
  )
}

export function HistoryList({
  history,
  sessions,
  deleted,
  lastDeletedId,
  open,
}: {
  readonly history: History
  readonly sessions: Recitation[]
  readonly deleted: Recitation[]
  readonly lastDeletedId: string | undefined
  readonly open: (s: Recitation) => void
}) {
  const [showDeleted, setShowDeleted] = useState(false)
  const [restored, setRestored] = useState(false)
  const removed = deleted.find((session) => session.id === lastDeletedId)
  function restore(id: string) {
    history.setDeleted(id, false)
    setRestored(true)
    setShowDeleted(false)
  }
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <h2 className={section}>
          {showDeleted ? 'Deleted recitations' : 'Recitation history'}
        </h2>

        {!deleted.length && <Flags rules={history.rules} save={history.save} />}

        {deleted.length > 0 && (
          <button
            type="button"
            className="border-0 bg-transparent px-2 text-sm text-green-900 underline underline-offset-4"
            onClick={() => setShowDeleted(!showDeleted)}
          >
            {showDeleted ? 'Back to history' : `Deleted (${deleted.length})`}
          </button>
        )}
      </div>

      {removed && !showDeleted && !restored && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-green-50 px-3 py-1">
          <span role="status" className="text-sm">
            {sessionTitle(removed)} deleted.
          </span>

          <button
            type="button"
            className="border-0 bg-transparent px-3 text-green-900 underline underline-offset-4"
            onClick={() => restore(removed.id)}
          >
            Undo
          </button>
        </div>
      )}

      {restored && !showDeleted && (
        <span role="status" className="text-sm font-semibold text-green-900">
          Recitation restored.
        </span>
      )}

      {showDeleted ? (
        <DeletedSessions sessions={deleted} restore={restore} />
      ) : (
        <>
          {deleted.length > 0 && (
            <div className="flex justify-end">
              <Flags rules={history.rules} save={history.save} />
            </div>
          )}

          {!sessions.length && !history.loading && (
            <p>
              {deleted.length
                ? 'No active recitations. Restore one from Deleted or finish a new recitation.'
                : 'Finish a recitation to see it here.'}
            </p>
          )}

          {sessions.map((session) => (
            <button
              key={session.id}
              type="button"
              className="grid grid-cols-[auto_1fr] items-baseline gap-x-2 border-0 border-b border-ui-border bg-transparent py-3 text-left text-sm text-green-950"
              onClick={() => open(session)}
            >
              <HistoryPassage session={session} />

              <span className="col-start-1 row-start-1">
                {displayTime(session.active_ms)}{' '}
                <span className="sr-only">
                  {isFullRead(session.reads) ? 'Full surah' : 'Partial read'}
                </span>
              </span>

              <span className="col-start-1 row-start-2 font-normal">
                {getHistoryDate(session)}
              </span>
            </button>
          ))}
        </>
      )}
    </div>
  )
}

function change(now: number, last: number, time = false) {
  const diff = now - last
  if (!diff) return 'Same'
  if (time)
    return `${displayTime(Math.abs(diff) * 1000)} ${diff < 0 ? 'less' : 'more'}`
  return `${Math.abs(diff)} ${diff < 0 ? 'fewer' : 'more'}`
}

function getReadRange(read: Read) {
  return read.from === read.to ? read.from : `${read.from}–${read.to}`
}

function TimeRange({ read }: { readonly read: Read }) {
  return (
    <span className="block text-xs font-normal text-stone-600">
      {getReadRange(read)}

      {read.lastWord && ' · partial'}
    </span>
  )
}

function Metrics({
  session,
  read,
  previous,
  pageOf,
  limit,
  review,
  settings,
}: {
  readonly session: Recitation
  readonly read: Read
  readonly previous: Recitation | undefined
  readonly pageOf: Plan['pageOf']
  readonly limit: number
  readonly review: (page: number) => void
  readonly settings: React.ReactNode
}) {
  const last = previous?.reads.find((r) => r.surah === read.surah)
  const current = pageCounts(session, read, pageOf)
  const prior = previous ? pageCounts(previous, read, pageOf) : []
  const sameRange =
    last &&
    read.from === last.from &&
    read.to === last.to &&
    read.lastWord === last.lastWord
  const count = current.reduce((sum, row) => sum + row.count, 0)
  const before = prior.reduce((sum, row) => sum + row.count, 0)
  return (
    <>
      <h3 className={section}>
        {last
          ? read.complete && last.complete
            ? 'Compared with your last full read'
            : 'Compared with your last read of this passage'
          : read.complete
            ? 'First full read'
            : 'This passage'}
      </h3>

      <table className={table}>
        <thead>
          <tr>
            <th>Metric</th>

            <th>
              This read <br />
              {getDates(session)}
            </th>

            {previous && (
              <>
                <th>
                  Last read <br />
                  {getDates(previous)}
                </th>

                <th>Change</th>
              </>
            )}
          </tr>
        </thead>

        <tbody>
          <tr>
            <th>Mistakes</th>

            <td className="font-bold">{count}</td>

            {last && (
              <>
                <td>{before}</td>

                <td>{change(count, before)}</td>
              </>
            )}
          </tr>

          <tr>
            <th>Active time</th>

            <td className="font-bold">
              {displayTime(read.active_ms)}{' '}
              {last && !sameRange && <TimeRange read={read} />}
            </td>

            {last && (
              <>
                <td>
                  {displayTime(last.active_ms)}{' '}
                  {!sameRange && <TimeRange read={last} />}
                </td>

                <td>
                  {sameRange
                    ? change(
                        Math.floor(read.active_ms / 1000),
                        Math.floor(last.active_ms / 1000),
                        true,
                      )
                    : '—'}
                </td>
              </>
            )}
          </tr>
        </tbody>
      </table>

      <p className="m-0 text-sm text-stone-600">
        Active time excludes pauses and aayah practice.
        {last &&
          !sameRange &&
          ' Each time covers the range shown. Only mistakes in the current passage are compared.'}
        {!last &&
          read.complete &&
          ' Your next full read will be compared with this one.'}
        {!last &&
          !read.complete &&
          ' No earlier read covers this whole passage.'}
      </p>

      <div className="flex items-center justify-between gap-2">
        <h3 className={section}>Mistakes per page</h3>

        {settings}
      </div>

      <table className={table}>
        <thead>
          <tr>
            <th>Page</th>

            <th>This read</th>

            {last && <th>Last read</th>}

            <th>Flag</th>
          </tr>
        </thead>

        <tbody>
          {current.map(({ page, count }) => (
            <tr key={page} className={count > limit ? 'bg-amber-50' : ''}>
              <td className="py-0!">
                <button
                  type="button"
                  className="min-w-11 border-0 bg-transparent text-green-900 underline underline-offset-4"
                  aria-label={`Review page ${page}`}
                  onClick={() => review(page)}
                >
                  {page}
                </button>
              </td>

              <td>{count}</td>

              {last && (
                <td>{prior.find((p) => p.page === page)?.count ?? '—'}</td>
              )}

              <td className="font-semibold text-amber-900">
                {count > limit ? 'Flagged' : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="m-0 text-sm text-stone-600">
        Each retained mark counts once. Tap a page, then a highlighted word to
        exclude or restore it.
      </p>
    </>
  )
}

export function ResumeSession({
  preparation,
  continuation,
  resume,
}: {
  readonly preparation: ReactNode
  readonly continuation: Continuation
  readonly resume: () => void
}) {
  const description = useId()
  const { from, to, plan, restartAt } = continuation
  const words = getAayahs(from.surah)[from.ayah - 1]?.[2]

  if (!words) throw new Error('Missing resume aayah')

  // A printed word can span two Tilawa tokens, as in As-Saffat 130.
  const hasFourthWord = plan.words[restartAt + 3]?.startsWith(
    `${from.surah}:${from.ayah}:`,
  )
  const opening = (hasFourthWord ? words.slice(0, 3) : words)
    .map((id) => {
      const text = reference.dict[id]?.[0]

      if (!text) throw new Error('Missing resume word')

      return text
    })
    .join(' ')
  const excerpt = (
    <bdi
      lang="ar"
      dir="rtl"
      className="block font-serif text-2xl leading-loose"
    >
      {opening}
    </bdi>
  )

  const end =
    from.surah === to.surah ? to.ayah : `${chapters[to.surah - 1]} · ${to.ayah}`
  const range = from === to ? from.ayah : `${from.ayah}–${end}`

  return (
    <DialogRoot>
      <DialogTrigger className={primary}>Resume from {excerpt}</DialogTrigger>

      <DialogContent
        aria-describedby={description}
        className="grid gap-4 p-5 max-sm:top-auto! max-sm:mb-0! max-sm:w-full! max-sm:rounded-b-none! max-sm:pb-[max(20px,env(safe-area-inset-bottom))] [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold"
      >
        <DialogTitle className="m-0 font-ui-heading text-xl">
          Resume session?
        </DialogTitle>

        <div id={description} className="grid gap-2">
          <strong>
            {chapters[from.surah - 1]} · {range}
          </strong>

          <div className="text-center">{excerpt}</div>

          <span>Your marks and active time carry over.</span>
        </div>

        {preparation ?? (
          <DialogClose className={primary} onClick={resume}>
            Resume recitation
          </DialogClose>
        )}

        <DialogClose className="border-0 bg-transparent text-green-900">
          Cancel
        </DialogClose>
      </DialogContent>
    </DialogRoot>
  )
}

export function Report({
  resume,
  session,
  history,
  sessions,
  pageOf,
  review,
  practise,
  onDelete,
  prepared,
}: {
  readonly session: Recitation
  readonly history: History
  readonly sessions: Recitation[]
  readonly pageOf: Plan['pageOf']
  readonly review: (page: number) => void
  readonly practise: (surah: number, page: number, rounds: number) => void
  readonly onDelete: () => void
  readonly prepared: boolean
  readonly resume: ReactNode
}) {
  const [index, setIndex] = useState(
    Math.max(
      0,
      session.reads.findIndex((r) => r.complete),
    ),
  )
  const [practice, setPractice] = useState(false)
  const [rounds, setRounds] = useState(defaultRepetitions)
  const read = session.reads[index]
  const firstHint = session.hints[0]
  const excluded = session.hints.length - session.mistakes.length
  const limit = threshold(history.rules, read?.surah ?? 0)
  const previous = read
    ? sessions.find(
        (candidate) =>
          Date.parse(candidate.ended_at) < Date.parse(session.ended_at) &&
          candidate.reads.some((prior) => coversRead(prior, read)),
      )
    : undefined
  const settings = read && (
    <Flags surah={read.surah} rules={history.rules} save={history.save} />
  )
  const pages =
    read && practice ? practicePages(sessions, read.surah, limit, pageOf) : []

  return (
    <div className="grid gap-3 py-3">
      {session.reads.length > 1 && (
        <select
          aria-label="Surah in this session"
          className="min-h-11 rounded-lg border border-ui-border bg-transparent px-2 text-base"
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
        >
          {session.reads.map((r, i) => (
            <option key={r.surah} value={i}>
              {chapters[r.surah - 1]} ·{' '}
              {r.complete ? 'Full surah' : 'Partial read'}
            </option>
          ))}
        </select>
      )}

      {practice && read ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className={section}>Pages to practise</h2>

            {settings}
          </div>

          <p className="m-0 text-sm">
            {chapters[read.surah - 1]} · Flagged in at least two of your last
            four full reads, latest first.
          </p>

          {!pages.length ? (
            <p>No pages have repeated flags at this threshold.</p>
          ) : (
            <>
              <label className="flex items-center justify-between">
                Repetitions
                <select
                  className="min-h-11 rounded-lg border border-ui-border bg-transparent px-5 text-base"
                  value={rounds}
                  onChange={(e) => setRounds(Number(e.target.value))}
                >
                  {repetitionCounts.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>

              {!prepared && (
                <p>Prepare offline before starting page practice.</p>
              )}

              {pages.map(({ page, counts, flags }) => (
                <section
                  key={page}
                  className="grid gap-3 rounded-xl border border-ui-border p-3"
                >
                  <h3 className={section}>
                    Page {page} · {flags} flags
                  </h3>

                  <div className="flex justify-around text-center text-sm">
                    {counts.map(({ date, count }) => (
                      <div key={date}>
                        {shortDate(date)}

                        <strong
                          className={
                            count > limit
                              ? 'block rounded bg-amber-100 p-2 text-amber-950'
                              : 'block p-2'
                          }
                        >
                          {count}
                        </strong>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!prepared}
                    className={primary}
                    onClick={() => practise(read.surah, page, rounds)}
                  >
                    Practise page {page}
                  </button>
                </section>
              ))}
            </>
          )}

          <button
            type="button"
            className={secondary}
            onClick={() => setPractice(false)}
          >
            Back to summary
          </button>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="m-0 text-sm font-semibold text-green-800">
                {read
                  ? read.complete
                    ? 'Full surah completed'
                    : 'Partial read'
                  : 'Session summary'}{' '}
                · {getDates(session)}
              </p>

              <h2 className="my-1 font-ui-heading text-2xl text-green-950">
                {read
                  ? `${chapters[read.surah - 1]} · ${getReadRange(read)}`
                  : 'No words tracked'}
              </h2>
            </div>

            <DeleteSession session={session} onDelete={onDelete} />
          </div>

          <SessionTimes session={session} />

          {resume}

          {!firstHint ? (
            <p className="m-0 text-sm">No hints used this session.</p>
          ) : (
            <button
              type="button"
              className={secondary}
              onClick={() => review(pageOf(firstHint))}
            >
              Review marked words ({session.hints.length})
              {session.reads.length > 1 && ' · All surahs'}
              {excluded > 0 && ` · ${excluded} excluded`}
            </button>
          )}

          {read ? (
            <>
              <Metrics
                session={session}
                read={read}
                previous={previous}
                pageOf={pageOf}
                limit={limit}
                review={review}
                settings={settings}
              />

              <button
                type="button"
                className={primary}
                onClick={() => setPractice(true)}
              >
                Pages to practise
              </button>
            </>
          ) : (
            <p>Active time · {displayTime(session.active_ms)}</p>
          )}
        </>
      )}
    </div>
  )
}
