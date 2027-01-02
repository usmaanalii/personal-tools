import { Button, Icon } from '@scratch-pages/ui'
import { useRef } from 'react'
import { purposes } from './draft.ts'
import type {
  PlanState,
  Workout,
  Template,
  PlannedSession,
  Prefill,
} from './model.ts'
import { createPrefill } from './training.ts'

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function dateLabel(date: string) {
  const parsed = new Date(`${date}T12:00:00`)
  return Number.isNaN(parsed.getTime()) ? date : dateFormat.format(parsed)
}

type Choice = Workout | Template | PlannedSession

function Group<T extends Choice>({
  title,
  records,
  choose,
}: {
  title: string
  records: T[]
  choose: (record: T) => void
}) {
  if (!records.length) return null
  return (
    <section>
      <h3>{title}</h3>

      {records.map((record) => (
        <button
          key={record.id}
          type="button"
          className="prefill-row"
          onClick={() => choose(record)}
        >
          <span>
            {record.title}{' '}
            {record.purpose && record.purpose !== 'normal' && (
              <span className="archive-pill">{purposes[record.purpose]}</span>
            )}
          </span>

          <small>
            {'date' in record
              ? record.date && dateLabel(record.date)
              : record.exercises.length +
                (record.exercises.length === 1 ? ' exercise' : ' exercises')}
          </small>

          <Icon name="next" />
        </button>
      ))}
    </section>
  )
}

type QuickStartProps = {
  workouts: Workout[]
  planState: PlanState
  start: (plan: Prefill) => void
  variants: Parameters<typeof createPrefill>[2]
  machines: Parameters<typeof createPrefill>[3]
}

export function QuickStart({
  workouts,
  planState,
  start,
  variants,
  machines,
}: QuickStartProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { templates, blocks } = planState
  const recent = workouts
    .filter((workout) => workout.exercises.length)
    .slice(0, 6)
  const sessions = blocks
    .flatMap((block) => block.sessions)
    .filter((session) => session.status !== 'completed')
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5)
  if (!sessions.length && !templates.length && !recent.length)
    return (
      <a href="#plans" className="text-link">
        <Icon name="add" />
        Plan a workout
      </a>
    )

  function choose(
    session: Parameters<typeof createPrefill>[0],
    template: Template | Workout | undefined,
  ) {
    dialog.current?.close()
    start(createPrefill(session, template, variants, machines))
  }

  return (
    <div>
      <Button
        variant="outline"
        className="button secondary"
        data-quick-start=""
        icon="reset"
        onClick={() => dialog.current?.showModal()}
      >
        Prefill
      </Button>

      <dialog
        ref={dialog}
        className="prefill-dialog"
        aria-labelledby="prefill-heading"
      >
        <div className="prefill-heading">
          <h2 id="prefill-heading">Prefill workout</h2>

          <Button
            variant="ghost"
            className="button ghost"
            onClick={() => dialog.current?.close()}
          >
            Close
          </Button>
        </div>

        <Group
          title="Scheduled"
          records={sessions}
          choose={(session) =>
            choose(
              session,
              templates.find((t) => t.id === session.templateId),
            )
          }
        />

        <Group
          title="Templates"
          records={templates}
          choose={(template) => choose({ ...template, id: '' }, template)}
        />

        <Group
          title="Recent workouts"
          records={recent}
          choose={(workout) =>
            choose(
              {
                id: '',
                title: workout.title,
                purpose: workout.purpose || 'normal',
              },
              { ...workout, note: '' },
            )
          }
        />

        <a href="#plans" className="text-link">
          All plans <Icon name="forward" />
        </a>
      </dialog>
    </div>
  )
}
