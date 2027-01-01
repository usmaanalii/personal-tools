import { Fragment, useState, type ReactNode } from 'react'
import { TrialRows, action } from './freestyle.tsx'
import type { FinishChoice } from './journal.ts'
import { equal } from '../sync.ts'
import { getSessions, getOrder } from './rounds.ts'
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

function FinishReview({
  local,
  saved,
  saving,
  choose,
}: {
  local: Revision
  saved: Revision
  saving: boolean
  choose: (choice: FinishChoice) => void
}) {
  const comparable = equal(local.plan, saved.plan)

  return (
    <fieldset className="mt-2 min-w-0" disabled={saving}>
      <legend className="sr-only">
        Choose which finish counts for {saved.plan.name}
      </legend>

      <p>Synced · {getSummary(saved.results)}</p>

      <p>This device · {getSummary(local.results)}</p>

      {!comparable && (
        <p className="mt-2 text-sm">
          Different prescriptions. Both copies are saved.
        </p>
      )}

      <div className="mt-1 flex flex-wrap justify-between gap-x-3">
        <button
          type="button"
          className={action}
          onClick={() => choose('synced')}
        >
          Keep synced
        </button>

        {comparable && (
          <button
            type="button"
            className={action}
            onClick={() => choose('offline')}
          >
            Use this device
          </button>
        )}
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
    | ((id: string, expected: string, choice: FinishChoice) => void)
    | undefined
}) {
  const entries = [
    ...getSessions(sample).map((row) => ({ ...row.plan, row })),
    ...sample.skips,
  ]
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
      items: items.filter((item) => item.round === round),
    }))
  })
  return (
    <div>
      {sample.conflicts.map((conflict) => {
        const local = conflict.revisions.findLast(
          ({ plan }) => plan.id === conflict.finishId,
        )
        const saved = sample.revisions.findLast(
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

            {choose && local && saved && (
              <FinishReview
                local={local}
                saved={saved}
                saving={saving}
                choose={(choice) =>
                  choose(conflict.id, saved.operation.id, choice)
                }
              />
            )}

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

      {rounds.map(({ id, round, name, items }) => (
        <section key={id + round}>
          <h2 className="mt-3 font-semibold">
            {name} · Round {round}
          </h2>

          {items
            .toSorted(
              (a, b) =>
                (a.order ?? getOrder(a.name)) - (b.order ?? getOrder(b.name)),
            )
            .map((item) => {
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

      <Row
        title={`R${previous.round} · ${previous.name}`}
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
