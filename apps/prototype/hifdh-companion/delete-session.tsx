import {
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
} from '@scratch-pages/ui'
import { useId } from 'react'
import { chapters } from '../src/features/recitation/reference'
import { displayTime, timeOfDay, type Recitation } from './recitations'

export function sessionTitle(
  session: Recitation,
  names: readonly string[] = chapters,
) {
  const first = session.reads[0]
  const last = session.reads.at(-1)

  if (!first) return 'Session'

  const title = names[first.surah - 1]

  return last && first !== last ? `${title} – ${names[last.surah - 1]}` : title
}

function sessionDate(session: Recitation) {
  const day = new Date(session.started_at).toLocaleDateString('en-GB', {
    dateStyle: 'medium',
  })
  return `${day} · ${timeOfDay(session.started_at)}`
}

export function DeleteSession({
  session,
  onDelete,
}: {
  readonly session: Recitation
  readonly onDelete: () => void
}) {
  const description = useId()
  return (
    <DialogRoot>
      <DialogTrigger
        aria-label="Delete recitation"
        className="shrink-0 border-0 bg-transparent px-2 text-sm text-red-800 underline underline-offset-4"
      >
        Delete
      </DialogTrigger>

      <DialogContent
        aria-describedby={description}
        className="grid gap-4 p-5 [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:px-3 [&_button]:text-base [&_button]:font-semibold"
      >
        <DialogTitle className="m-0 font-ui-heading text-xl">
          Delete this recitation?
        </DialogTitle>

        <div id={description} className="grid gap-3">
          <div className="grid gap-1 border-y border-ui-border py-3">
            <strong>{sessionTitle(session)}</strong>

            <span className="text-sm">{sessionDate(session)}</span>

            <span className="text-sm">
              {displayTime(session.active_ms)} active ·{' '}
              {session.mistakes.length}{' '}
              {session.mistakes.length === 1 ? 'mistake' : 'mistakes'}
            </span>
          </div>

          <p className="m-0">
            {session.reads.length > 1
              ? `This removes the whole session, including all ${session.reads.length} surahs, from your record.`
              : 'This removes the whole session from your record.'}{' '}
            Comparisons and page flags will update.
          </p>

          <p className="m-0 text-sm">
            You can undo this or restore the session later from Deleted in your
            history.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <DialogClose className="border border-green-900 bg-transparent text-green-950">
            Cancel
          </DialogClose>

          <DialogClose
            className="border-0 bg-red-800 text-white"
            onClick={onDelete}
          >
            Delete
          </DialogClose>
        </div>
      </DialogContent>
    </DialogRoot>
  )
}

export function DeletedSessions({
  sessions,
  restore,
}: {
  readonly sessions: Recitation[]
  readonly restore: (id: string) => void
}) {
  return (
    <section>
      <p className="m-0 text-sm text-stone-600">
        These sessions stay out of comparisons and page flags until you restore
        them.
      </p>

      {sessions.map((session) => (
        <div
          key={session.id}
          className="flex items-center justify-between gap-2 border-b border-ui-border py-3"
        >
          <div>
            <strong>{sessionTitle(session)}</strong>

            <span className="block text-sm">{sessionDate(session)}</span>

            <span className="block text-sm">
              {displayTime(session.active_ms)} active
            </span>
          </div>

          <button
            type="button"
            className="border border-green-900 bg-transparent px-3 text-green-950"
            onClick={() => restore(session.id)}
          >
            Restore
          </button>
        </div>
      ))}
    </section>
  )
}
