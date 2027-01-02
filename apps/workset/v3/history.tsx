import { Fragment, useState, type ReactNode } from 'react'
import { TrialRows } from './freestyle.tsx'
import {
  getExpected,
  getOutcome,
  type FinishChoice,
  type FinishAction,
  type Outcome,
} from './journal.ts'
import { PrimaryAction, SaveConfirmation, chevron } from './review-controls.tsx'
import { equal } from '../sync.ts'
import { getSessions, getOrder, getLocalDate } from './rounds.ts'
import { duration } from '../rest.ts'
import {
  buildRevision,
  getScheme,
  getSummary,
  previous,
  type Revision,
  type Sample,
  type Draft,
} from './plan.ts'
import { Editor } from './editor.tsx'
import { Details, getTotals } from './details.tsx'
import { ReviewTargets } from './review.tsx'
import { getOptions } from './weights.ts'
import { Row, focusElement } from './controls.tsx'
import { Why } from './progress.tsx'
import { getDescription, stations } from './equipment.ts'

function getResult(outcome: Outcome) {
  if (!('plan' in outcome)) return 'Skipped'

  const drops = outcome.results.flatMap((row) =>
    row.drops.map(
      (drop) =>
        `Drop · ${drop.kg} ${drop.equipment?.unit ?? row.equipment.unit} × ${drop.reps}`,
    ),
  )

  return [getSummary(outcome.results), ...drops].join(' · ')
}

function FinishReview({
  local,
  saved,
  saving,
  choose,
}: {
  local: Outcome
  saved: Outcome
  saving: boolean
  choose: (choice: FinishChoice) => void
}) {
  const [choice, select] = useState<FinishChoice>()
  const comparable =
    !('plan' in local && 'plan' in saved) || equal(local.plan, saved.plan)
  const selected = choice === 'offline' ? local : saved
  const confirmation =
    'plan' in selected ? `Keep ${getResult(selected)}` : 'Keep skipped'

  function option(value: FinishChoice, outcome: Outcome, label: string) {
    return (
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <span>{label}</span>

        <strong className="ml-auto text-right">{getResult(outcome)}</strong>

        <input
          type="radio"
          aria-label={`${label} ${getResult(outcome)}`}
          name="result"
          className="size-5 shrink-0 accent-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          checked={choice === value}
          onChange={() => select(value)}
        />
      </label>
    )
  }

  return (
    <fieldset className="mt-2 min-w-0" disabled={saving}>
      <legend className="sr-only">Choose a result</legend>

      {option('synced', saved, 'Synced')}

      {comparable ? (
        option('offline', local, 'This device')
      ) : (
        <div className="text-muted">
          <p>This device · {getResult(local)}</p>

          <p className="mt-2 text-sm">
            Different prescriptions. Both copies are saved.
          </p>
        </div>
      )}

      <div className="mt-3">
        <PrimaryAction
          disabled={!choice || saving}
          onClick={() => choice && choose(choice)}
        >
          {choice ? confirmation : 'Choose a result'}
        </PrimaryAction>
      </div>
    </fieldset>
  )
}

export function History({
  imports,
  sample,
  open,
  saving,
  choose,
}: {
  imports?: ReactNode
  sample: Sample
  open: (id: string) => void
  saving: boolean
  choose:
    | ((id: string, expected: string, choice: FinishAction) => Promise<boolean>)
    | undefined
}) {
  const [expanded, expand] = useState<string>()
  const [confirmation, confirm] = useState<Sample['conflicts'][number]>()
  const entries = [
    ...getSessions(sample).map((row) => ({ ...row.plan, row })),
    ...sample.skips,
  ]
  const reviews = new Map(
    sample.conflicts.flatMap((copy) => {
      if (!choose || !copy.finishId) return []

      const local = getOutcome(copy, copy.finishId)
      const saved = getOutcome(sample, copy.finishId)

      if (!local || !saved) return []

      return [[copy.finishId, { local, saved, copy }] as const]
    }),
  )

  async function decide(
    copy: Sample['conflicts'][number],
    saved: Outcome,
    choice: FinishAction,
  ) {
    if (!choose || !(await choose(copy.id, getExpected(saved), choice))) return

    expand(undefined)
    confirm(choice === 'undo' ? undefined : copy)
  }

  function renderWorkout(item: (typeof entries)[number]) {
    const review = reviews.get(item.id)
    const saved = 'row' in item ? item.row : item
    const lift = 'row' in item ? item.lift : undefined
    const local = review?.local
    const exercise =
      local && 'plan' in local ? local.plan.lift.name : lift?.name
    const active = expanded === item.id
    const summary = [exercise, getResult(saved)].filter(Boolean).join(' · ')
    const day =
      'plan' in saved
        ? (saved.date ?? getLocalDate(saved.started).date)
        : saved.date
    const date = new Date(day).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
    const description = active ? exercise : summary

    return (
      <div key={item.id} className="border-b border-line py-3">
        <time className="block text-sm text-muted" dateTime={day}>
          {date}
        </time>

        <div className="relative flex flex-wrap items-center justify-between gap-x-2">
          {review || !('row' in item) ? (
            <span className="text-lg font-medium">{item.name}</span>
          ) : (
            <button
              type="button"
              className="min-h-11 text-lg font-medium"
              aria-label={`R${item.round} · ${item.name} · ${item.row.status === 'complete' ? 'Complete' : 'Partial'}`}
              onClick={() => open(item.id)}
            >
              {item.name}
            </button>
          )}

          {review && (
            <button
              type="button"
              className="min-h-11 text-action after:absolute after:inset-0"
              disabled={saving}
              aria-expanded={active}
              aria-label={`${active ? 'Close' : 'Review'} ${item.name}`}
              onClick={() => expand(active ? undefined : item.id)}
            >
              {active ? 'Close' : 'Review ›'}
            </button>
          )}

          {confirmation?.finishId === item.id && (
            <SaveConfirmation
              compact
              disabled={saving}
              onUndo={() => decide(confirmation, saved, 'undo')}
            >
              Saved
            </SaveConfirmation>
          )}

          {!review && !confirmation && lift && (
            <span aria-hidden="true" className={chevron + ' border-muted'} />
          )}
        </div>

        <p className="text-sm text-muted">
          {description}

          {review && !active && ` or ${getResult(review.local)}`}
        </p>

        {review && active && (
          <FinishReview
            key={review.copy.id}
            local={review.local}
            saved={saved}
            saving={saving}
            choose={(choice) => decide(review.copy, saved, choice)}
          />
        )}
      </div>
    )
  }

  const blocks = Array.from(
    new Set(['base', ...sample.blocks.map((block) => block.id)]),
  )
  const rounds = blocks.toReversed().flatMap((id) => {
    const items = entries.filter((entry) => entry.id.startsWith(`${id}:`))
    const numbers = Array.from(new Set(items.map((item) => item.round))).sort(
      (a, b) => b - a,
    )

    return numbers.map((round) => ({
      id,
      round,
      name: items[0]?.blockName ?? 'Base',
      count: items.filter(
        (item) => item.round === round && reviews.has(item.id),
      ).length,
      items: items.filter((item) => item.round === round),
    }))
  })
  return (
    <div>
      {sample.conflicts.map((conflict) => {
        if (conflict.finishId && reviews.has(conflict.finishId)) return null

        const local = conflict.revisions.findLast(
          ({ plan }) => plan.id === conflict.finishId,
        )
        const copy = local ?? conflict.draft ?? conflict.revisions.at(-1)

        if (!copy) return null

        return (
          <details key={conflict.id} className="mb-3 rounded-xl bg-tint p-3">
            <summary className="min-h-11 cursor-pointer font-semibold text-action">
              For review · {getSummary(copy.results)}
            </summary>

            <p>
              {!choose && 'From another tab · '}
              {copy.plan.lift.name} · {copy.plan.lift.setup}
            </p>

            {copy.results.flatMap((row) =>
              row.drops.map((drop) => (
                <p key={drop.at}>
                  Drop · {drop.kg} {drop.equipment?.unit ?? row.equipment.unit}{' '}
                  × {drop.reps}
                </p>
              )),
            )}
          </details>
        )
      })}

      {sample.sessions.toReversed().map((session) => (
        <section key={session.id}>
          <h2 className="mt-3 font-semibold">Freestyle · {session.date}</h2>

          <TrialRows trials={session.trials} />
        </section>
      ))}

      {rounds.map(({ id, round, name, items, count }) => (
        <section key={id + round}>
          <div
            className={
              choose
                ? 'mt-4 flex flex-wrap justify-between gap-2 border-b border-line pb-3 text-muted'
                : 'mt-3'
            }
          >
            <h2 className="font-semibold">
              {name} · Round {round}
            </h2>

            {count > 0 && <span className="text-sm">{count} to review</span>}
          </div>

          {items
            .toSorted(
              (a, b) =>
                (a.order ?? getOrder(a.name)) - (b.order ?? getOrder(b.name)),
            )
            .map((item) => {
              if (choose) return renderWorkout(item)

              const title = `R${round} · ${item.name}`

              if (!('row' in item))
                return (
                  <Row
                    key={item.id}
                    title={`${title} · Skipped`}
                    note={item.date}
                  />
                )

              return (
                <div key={item.id}>
                  <time className="text-sm text-muted">{item.row.date}</time>

                  <Row
                    title={
                      title +
                      (item.row.status === 'complete'
                        ? ' · Complete'
                        : ' · Partial')
                    }
                    note={`${item.lift.name} · ${getSummary(item.row.results)}`}
                    onClick={() => open(item.id)}
                  />
                </div>
              )
            })}
        </section>
      ))}

      {choose && (
        <h2 className="mt-4 border-b border-line pb-3 font-semibold text-muted">
          Base · Round {previous.round}
        </h2>
      )}

      <Row
        title={choose ? previous.name : `R${previous.round} · ${previous.name}`}
        note={`${previous.lift.name} · ${getSummary(previous.results)}`}
      />

      {imports ?? <SampleImport />}
    </div>
  )
}

function SampleImport() {
  const [expanded, expand] = useState(false)

  return (
    <>
      <h2 className="mt-5 text-sm font-semibold text-muted">Sample import</h2>

      <button
        type="button"
        className="min-h-12 w-full text-left font-bold text-action"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        Lat Pulldown (single)
      </button>

      {expanded && (
        <div className="space-y-1 rounded-xl bg-soft p-4">
          <strong>Setup unknown</strong>

          <p>70 kg × 8</p>

          <p className="text-sm text-muted">
            Grip, machine and load basis unconfirmed. Excluded from progression.
          </p>
        </div>
      )}
    </>
  )
}

export function SeparateExercises({
  extras,
  skipped,
  finished = false,
}: Pick<Draft, 'extras' | 'skipped'> & { finished?: boolean }) {
  return extras.map((extra) => (
    <section key={extra.id} className="space-y-2 border-y border-line py-3">
      <h2 className="font-bold">
        {extra.name ?? `Separate exercise · ${getDescription(extra.equipment)}`}
      </h2>

      <p>
        {extra.results.length
          ? getSummary(extra.results)
          : 'Not started · Keep target'}
      </p>

      {extra.name && (
        <p>
          Target · {extra.targets.length} ×{' '}
          {extra.reps === 8 ? '6–8' : extra.reps} · {extra.targets[0]?.kg} kg
        </p>
      )}

      {finished && extra.results.length > 0 && (
        <Stats results={extra.results} />
      )}

      {extra.targets.map((target, index) => {
        if (extra.results.some((row) => row.target === target.id)) return null

        if (!extra.results.length && !skipped.includes(target.id)) return null

        return (
          <p key={target.id}>
            Set {index + 1} ·{' '}
            {skipped.includes(target.id) ? 'Skipped' : 'Not logged'}
          </p>
        )
      })}

      {extra.results.map((row) => (
        <div key={row.target} className="text-sm text-muted">
          <Details row={row} />

          <p>
            {getSummary([row])}

            {row.rest !== undefined && ` · Rest ${duration(row.rest)}`}
          </p>

          <p>
            {row.additional
              ? 'Additional set'
              : `Set ${extra.targets.findIndex((target) => target.id === row.target) + 1}`}{' '}
            · {getDescription(row.equipment)}
          </p>

          {row.drops.map((drop, i) => (
            <p key={drop.at}>
              Drop {i + 1} · {drop.kg}{' '}
              {drop.equipment?.unit ?? row.equipment.unit} × {drop.reps}
            </p>
          ))}
        </div>
      ))}
    </section>
  ))
}

function Totals({ revision }: { revision: Revision }) {
  const { results } = revision

  return (
    <>
      <strong>
        Revision {revision.number} · {getSummary(results)}
      </strong>

      <Stats results={results} />
    </>
  )
}

function Stats({ results }: Pick<Draft, 'results'>) {
  const { total, groups } = getTotals(results)

  return (
    <>
      <p className="text-sm text-muted">
        {results.length} working {results.length === 1 ? 'set' : 'sets'} ·{' '}
        {total} total reps
      </p>

      {groups.map(({ key, volume, heaviest, label }) => {
        const unit = groups.length > 1 ? key : label

        return (
          <div key={key}>
            <p>
              Volume · {volume} {unit}
            </p>

            {!!heaviest && (
              <p>
                Heaviest · {heaviest} {unit}
              </p>
            )}
          </div>
        )
      })}
    </>
  )
}

export function Evidence({
  current,
  earlier,
  correct,
  progress,
}: {
  progress: () => void
  current: Revision
  earlier: Revision[]
  correct: (revision: Revision) => Promise<boolean>
}) {
  const [editing, setEditing] = useState<string>()
  const [pending, setPending] = useState<Revision>()
  const [returnTo, setReturnTo] = useState<string>()
  const [expanded, setExpanded] = useState(false)
  const { results, plan } = current
  const { lift } = plan
  const selected = results.find((result) => result.target === editing)

  async function recalculate(kg: number, reps: number) {
    if (kg === selected?.kg && reps === selected.reps)
      return setEditing(undefined)

    const updated = results.map((row) =>
      row.target === editing ? { ...row, kg, reps } : row,
    )
    const next = buildRevision({ ...current, results: updated }, current)

    if (
      lift.targets.some((target) =>
        updated.some((row) => row.target === target.id && row.kg > target.kg),
      ) ||
      next.recommendation.targets.some(
        (row) => getOptions(lift.equipment, row.kg).length,
      )
    )
      return setPending(next)

    if (await correct(next)) setEditing(undefined)
  }

  if (pending)
    return (
      <>
        <button
          type="button"
          className="min-h-11 text-action"
          onClick={() => setPending(undefined)}
        >
          Cancel
        </button>

        <ReviewTargets
          draft={pending}
          prior={current}
          saving={false}
          save={async (next) => {
            if (!(await correct(next))) return

            setPending(undefined)
            setEditing(undefined)
          }}
        />
      </>
    )

  if (selected)
    return (
      <>
        <button
          type="button"
          className="min-h-11 self-start font-semibold text-action"
          onClick={() => setEditing(undefined)}
        >
          Cancel
        </button>

        <h2
          ref={focusElement}
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          Set{' '}
          {lift.targets.findIndex((target) => target.id === selected.target) +
            1}
        </h2>

        <p>{getDescription(selected.equipment)}</p>

        <Editor
          action="Save & recalculate"
          unit={selected.equipment.unit}
          kg={selected.kg}
          step={stations[selected.equipment.station].step}
          reps={selected.reps}
          submit={recalculate}
        />
      </>
    )

  return (
    <>
      <p className="text-sm text-muted">
        {plan.blockName ?? 'Base'} · Round {plan.round} · {plan.name}
      </p>

      <strong>
        {lift.setup} · {lift.attachment}
      </strong>

      <div className="rounded-2xl bg-soft p-4">
        <p>Target · {getScheme(lift)}</p>

        {current.switches.map((change) => (
          <p key={change.targets.join(',') + change.scope + change.to.station}>
            {change.scope} · {stations[change.from.station].name} →{' '}
            {stations[change.to.station].name} · {change.kg} kg
          </p>
        ))}

        <Totals revision={current} />

        {current.skippedWarmups && <p>Warm-up skipped</p>}

        {current.warmups.map((row, index) => (
          <p key={row.at}>
            Warm-up {index + 1} · {row.kg} kg × {row.reps}
          </p>
        ))}
      </div>

      <Why current={current} />

      {earlier.length > 0 && (
        <button
          type="button"
          className="min-h-11 text-left font-semibold text-action"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          Earlier versions
        </button>
      )}

      {expanded &&
        earlier.map((revision) => (
          <div
            className="border-b border-line pb-3"
            key={revision.operation.id}
          >
            <Totals revision={revision} />

            <p>{revision.recommendation.targets[0]?.kg} kg</p>

            <p>{revision.recommendation.reason}</p>
          </div>
        ))}

      <SeparateExercises
        finished
        skipped={current.skipped}
        extras={current.extras.filter((row) => !row.name)}
      />

      <h2 className="text-lg font-bold">Working sets</h2>

      <div>
        {[
          ...lift.targets,
          ...results
            .filter((row) => row.additional)
            .map((row) => ({ id: row.target })),
        ].map((target, index) => {
          const row = results.find((result) => result.target === target.id)

          if (!row)
            return (
              <p key={target.id}>
                Set {index + 1} ·{' '}
                {current.skipped.includes(target.id) ? 'Skipped' : 'Not logged'}
              </p>
            )

          const rest =
            row.rest === undefined ? '' : ` · Rest ${duration(row.rest)}`

          return (
            <Fragment key={target.id}>
              {row.additional && <p>Additional set</p>}

              <Details row={row} />

              <Row
                restoreFocus={returnTo === row.target}
                title={`Set ${index + 1}`}
                note={`${getSummary([row])}${rest} · ${getDescription(row.equipment)}`}
                onClick={() => {
                  setReturnTo(row.target)
                  setEditing(row.target)
                }}
              />

              {row.drops.map((drop, i) => (
                <p
                  key={drop.at}
                  className="border-b border-line py-2 pl-5 text-sm"
                >
                  Drop {i + 1} · {drop.kg}{' '}
                  {drop.equipment?.unit ?? row.equipment.unit} × {drop.reps}
                </p>
              ))}
            </Fragment>
          )
        })}
      </div>

      <button
        type="button"
        className="min-h-13 rounded-2xl bg-action font-semibold text-white"
        onClick={progress}
      >
        View progress
      </button>
    </>
  )
}
