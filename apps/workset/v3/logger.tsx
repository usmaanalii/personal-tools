import { useEffect, useState } from 'react'
import { duration, elapsed } from '../rest.ts'
import {
  type Draft,
  type Sample,
  type SwitchChoice,
  buildSwitchedDraft,
  buildRevision,
  getLoads,
  getEntry,
  getProfile,
  getSummary,
  getTargets,
} from './plan.ts'
import {
  getLabel,
  getAttachment,
  getDescription,
  stations,
  matches,
} from './equipment.ts'
import { SetupEditor } from './setup.tsx'
import { Bar, primary, shell, focusElement } from './controls.tsx'
import { Editor } from './editor.tsx'

type Rest = NonNullable<Draft['timer']>

function Timer({
  timer,
  change,
}: {
  timer: Rest
  change: (timer: Rest) => void
}) {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)

    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="flex min-h-12 items-center justify-between rounded-2xl bg-soft px-3 font-semibold text-action">
      <span role="timer" aria-label="Rest remaining">
        {duration(Math.max(0, timer.seconds - elapsed(timer.start, now)))}
      </span>

      <button
        type="button"
        className="min-h-11 min-w-11 text-sm text-ink"
        onClick={() => change({ ...timer, seconds: timer.seconds + 30 })}
      >
        Add 30 seconds
      </button>

      <button
        type="button"
        className="min-h-11 text-ink"
        onClick={() => change({ ...timer, ended: Date.now() })}
      >
        End rest
      </button>
    </div>
  )
}

export function Logger({
  sample,
  review,
  draft,
  update,
}: {
  draft: Draft
  sample: Sample
  review: () => void
  update: (draft: Draft) => Promise<boolean>
}) {
  const { plan } = draft
  const entry = getEntry(draft)
  const { results } = entry
  const { lift } = plan
  const targets = getTargets(draft)
  const showSetups = targets.some(
    (target) => !matches(target.equipment, entry.equipment),
  )
  const pending = targets.filter(
    (target) => !results.some((row) => row.target === target.id),
  )
  const [active] = pending
  const last = results.at(-1)
  const dropStep =
    stations[last?.equipment.station ?? entry.equipment.station].step
  const number = results.length + 1
  const [dropping, setDropping] = useState(false)
  const [switching, setSwitching] = useState<
    'open' | 'cancelled' | 'closed' | 'applied'
  >('closed')
  const equipment = active?.equipment ?? last?.equipment ?? entry.equipment
  const { last: prior } = getProfile(equipment)

  async function apply(choice: SwitchChoice) {
    if (!active) return false

    const saved = await update(buildSwitchedDraft(draft, pending, choice))

    if (saved) setSwitching('applied')

    return saved
  }

  function saveResults(next: Draft['results'], timer: Rest) {
    if (!entry.id) return update({ ...draft, results: next, timer })

    const extras = draft.extras.map((item) =>
      item.id === entry.id ? { ...item, results: next } : item,
    )

    return update({ ...draft, extras, timer })
  }

  async function logDrop(kg: number, reps: number) {
    if (!last) return

    const drop = { kg, reps, at: Date.now() }
    const next = results.map((row) =>
      row.target === last.target
        ? { ...row, drops: [...row.drops, drop] }
        : row,
    )

    const timer = { start: drop.at, seconds: plan.restSeconds }

    if (await saveResults(next, timer)) setDropping(false)
  }

  function logSet(kg: number, reps: number) {
    if (!active) return

    const at = Date.now()
    const result = {
      target: active.id,
      equipment,
      kg,
      reps,
      at,
      rest: draft.timer && elapsed(draft.timer.start, draft.timer.ended ?? at),
      drops: [],
    }

    return saveResults([...results, result], {
      start: at,
      seconds: plan.restSeconds,
    })
  }

  return (
    <>
      {switching === 'open' && (
        <SetupEditor
          sample={sample}
          initial={equipment}
          apply={apply}
          pending={pending}
          logged={results.length}
          cancel={() => setSwitching('cancelled')}
        />
      )}

      <div hidden={switching === 'open'}>
        <main className={shell}>
          <header className="flex min-h-11 items-center justify-between font-semibold text-action">
            {plan.name}

            <span role="status">{results.length} logged</span>

            {last && active && (
              <button type="button" className="min-h-11" onClick={review}>
                Finish
              </button>
            )}
          </header>

          {entry.id && !dropping && (
            <button
              type="button"
              className="min-h-11 text-left font-semibold text-action"
              onClick={() => update({ ...draft, activeEntry: null })}
            >
              Resume planned exercise
            </button>
          )}

          {!dropping &&
            draft.extras.map(
              (item, index) =>
                item.id !== entry.id &&
                item.results.length < item.targets.length && (
                  <button
                    key={item.id}
                    type="button"
                    className="min-h-11 text-left font-semibold text-action"
                    onClick={() => update({ ...draft, activeEntry: item.id })}
                  >
                    Resume separate exercise {index + 1}
                  </button>
                ),
            )}

          <h1
            ref={focusElement}
            tabIndex={-1}
            className="text-3xl font-bold tracking-tight outline-none"
          >
            {lift.name}
          </h1>

          <div className="flex items-center gap-3 border-b border-line pb-2">
            <Bar />

            <div>
              <strong>{getLabel(equipment)}</strong>

              <p className="text-sm text-muted">{getAttachment(equipment)}</p>

              {equipment.cue && (
                <p className="break-words text-sm text-action">
                  {equipment.cue}
                </p>
              )}
            </div>

            {active && !dropping && (
              <button
                type="button"
                ref={switching === 'cancelled' ? focusElement : undefined}
                className="ml-auto min-h-11 font-semibold text-action"
                onClick={() => setSwitching('open')}
              >
                Switch
              </button>
            )}
          </div>

          <ol>
            {targets.map((target, index) => {
              const result = results.find((row) => row.target === target.id)

              return (
                <li key={target.id} aria-label={`Set ${index + 1}`}>
                  <div
                    aria-current={active?.id === target.id ? 'step' : undefined}
                    className="flex items-center justify-between px-2 py-1 aria-[current]:bg-tint aria-[current]:text-action"
                  >
                    <span>Set {index + 1}</span>

                    <span className="sr-only">
                      {result ? 'Logged' : 'Planned'}
                    </span>

                    <strong className="ml-auto mr-2">
                      {result
                        ? getSummary([result])
                        : `${target.kg} kg × ${entry.reps ?? `${lift.min}–${lift.max}`}`}
                    </strong>

                    {result && (
                      <svg
                        aria-hidden="true"
                        width="16"
                        height="16"
                        className="text-action"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="m1 8 5 5 9-10" />
                      </svg>
                    )}
                  </div>

                  {showSetups && (
                    <p className="pl-2 text-sm text-muted">
                      {getDescription(result?.equipment ?? target.equipment)}
                    </p>
                  )}

                  {result?.drops.map((drop, i) => (
                    <div
                      key={drop.at}
                      className="flex justify-between py-2 pl-6 pr-10 text-sm"
                    >
                      <span>Drop {i + 1}</span>

                      <strong>
                        {drop.kg} kg × {drop.reps}
                      </strong>
                    </div>
                  ))}
                </li>
              )
            })}
          </ol>

          {draft.timer && draft.timer.ended === undefined && (
            <Timer
              key={draft.timer.start}
              timer={draft.timer}
              change={(timer) => update({ ...draft, timer })}
            />
          )}

          <div className="flex min-h-11 items-center justify-between">
            {active && (
              <strong>
                Work {number} of {targets.length}
              </strong>
            )}

            {last && (
              <button
                type="button"
                className="min-h-11 font-semibold text-action"
                onClick={() => setDropping(!dropping)}
              >
                {dropping ? 'Cancel drop' : `Drop on set ${results.length}`}
              </button>
            )}
          </div>

          {dropping && last && (
            <Editor
              key="drop"
              kg={
                Math.max(1, Math.round((last.kg * 0.7) / dropStep)) * dropStep
              }
              maxKg={last.kg}
              step={dropStep}
              reps={lift.min}
              action="Log drop"
              submit={logDrop}
            />
          )}

          {!dropping && active && (
            <Editor
              key={`${active.id}:${draft.switches.length}`}
              kg={active.kg}
              step={stations[equipment.station].step}
              reps={entry.reps ?? lift.max}
              action={`Log set ${number}`}
              focusAction={switching === 'applied'}
              submit={logSet}
              note={prior ? `Last time · ${prior}` : ''}
            />
          )}

          {!active && !dropping && !entry.id && (
            <p className="rounded-xl bg-tint p-3 font-bold text-action">
              Round {plan.round + 1} ·{' '}
              {getLoads(buildRevision(draft).recommendation.targets)}
            </p>
          )}

          {!active && !dropping && (
            <button type="button" className={primary} onClick={review}>
              Finish
            </button>
          )}
        </main>
      </div>
    </>
  )
}
