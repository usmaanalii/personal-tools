import { useEffect, useState } from 'react'
import { duration, elapsed } from '../rest.ts'
import {
  type Draft,
  type Sample,
  type SwitchChoice,
  buildSwitchedDraft,
  buildRecommendation,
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
import { Bar, shell, focusElement } from './controls.tsx'
import { Editor } from './editor.tsx'
import { SetFields, Details, getDetails } from './details.tsx'
import { Settings, getSeconds } from './settings.tsx'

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
  pause,
  sample,
  review,
  draft,
  update,
}: {
  draft: Draft
  pause: () => void
  sample: Sample
  review: () => void
  update: (draft: Draft) => Promise<boolean>
}) {
  const { plan } = draft
  const seconds = draft.restSeconds ?? plan.restSeconds

  function getTimer(start: number) {
    return seconds ? { start, seconds } : undefined
  }
  const entry = getEntry(draft)
  const { results } = entry
  const { lift } = plan
  const prescribed = getTargets(draft)
  const scheme = plan.others?.find((item) => item.slot === entry.id)
  const repRange = scheme
    ? `${scheme.min}–${scheme.max}`
    : (entry.reps ?? `${lift.min}–${lift.max}`)
  const targets = [
    ...prescribed,
    ...results
      .filter((row) => row.additional)
      .map((row): (typeof prescribed)[number] => ({
        id: row.target,
        kg: row.kg,
        equipment: row.equipment,
        side: 'both',
      })),
  ]
  const showSetups = targets.some(
    (target) => !matches(target.equipment, entry.equipment),
  )
  const pending = targets.filter(
    (target) =>
      !draft.skipped.includes(target.id) &&
      !results.some((row) => row.target === target.id),
  )
  const [active] = pending
  const sides = { both: 'Both', left: 'Left', right: 'Right' } satisfies Record<
    (typeof targets)[number]['side'],
    NonNullable<Draft['results'][number]['side']>
  >
  const last = results.at(-1)
  const dropStep =
    stations[last?.equipment.station ?? entry.equipment.station].step
  const number = targets.length - pending.length + 1
  const previous = targets[number - 2]
  const [editing, edit] = useState<string>()
  const selected = results.find((row) => row.target === editing)
  const logged =
    draft.results.length +
    draft.extras.reduce((total, row) => total + row.results.length, 0)
  const [dropping, setDropping] = useState(false)
  const [adding, add] = useState(false)
  const [timing, setTiming] = useState(false)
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

  function saveResults(next: Draft['results'], timer: Rest | undefined) {
    if (!entry.id) return update({ ...draft, results: next, timer })

    const extras = draft.extras.map((item) =>
      item.id === entry.id ? { ...item, results: next } : item,
    )

    return update({ ...draft, extras, timer })
  }

  function undo() {
    if (!previous) return

    if (draft.skipped.includes(previous.id))
      return update({
        ...draft,
        skipped: draft.skipped.filter((id) => id !== previous.id),
      })

    if (last?.drops.length)
      return saveResults(
        results.map((row) =>
          row === last ? { ...row, drops: row.drops.slice(0, -1) } : row,
        ),
        undefined,
      )

    return saveResults(results.slice(0, -1), undefined)
  }

  async function logDrop(kg: number, reps: number) {
    if (!last) return

    const drop = { kg, reps, at: Date.now(), equipment: last.equipment }
    const next = results.map((row) =>
      row.target === last.target
        ? { ...row, drops: [...row.drops, drop] }
        : row,
    )

    const timer = getTimer(drop.at)

    if (await saveResults(next, timer)) setDropping(false)
  }

  async function logSet(kg: number, reps: number, fields: FormData) {
    const target = adding ? crypto.randomUUID() : active?.id

    if (!target) return

    const at = Date.now()
    const details = getDetails(fields, equipment)
    const result = {
      target,
      additional: adding,
      ...details,
      side: !adding && active ? sides[active.side] : details.side,
      kg,
      reps,
      at,
      rest: draft.timer && elapsed(draft.timer.start, draft.timer.ended ?? at),
      drops: [],
    }

    if (await saveResults([...results, result], getTimer(at))) add(false)
  }

  if (adding && last)
    return (
      <main className={shell}>
        <h1 className="text-3xl font-bold" tabIndex={-1} ref={focusElement}>
          Additional set
        </h1>

        <Editor
          kg={last.kg}
          unit={equipment.unit}
          reps={last.reps}
          step={dropStep}
          action="Log additional set"
          submit={logSet}
        >
          <SetFields setup={equipment} />
        </Editor>

        <button type="button" className="min-h-11" onClick={() => add(false)}>
          Cancel
        </button>
      </main>
    )

  if (selected)
    return (
      <main className={shell}>
        <h1 className="text-3xl font-bold" tabIndex={-1} ref={focusElement}>
          Edit set
        </h1>

        <Editor
          kg={selected.kg}
          unit={selected.equipment.unit}
          reps={selected.reps}
          step={stations[selected.equipment.station].step}
          action="Save set"
          setNote={selected.note ?? ''}
          submit={async (kg, reps, fields) => {
            const rest = fields.get('rest')
              ? Number(fields.get('rest'))
              : undefined
            const next = results.map((row) =>
              row === selected
                ? {
                    ...row,
                    kg,
                    reps,
                    rest,
                    ...getDetails(fields, row.equipment),
                  }
                : row,
            )

            if (await saveResults(next, draft.timer)) edit(undefined)
          }}
        >
          <SetFields row={selected} setup={selected.equipment} />
        </Editor>

        <button
          type="button"
          className="min-h-11"
          onClick={() => edit(undefined)}
        >
          Cancel
        </button>
      </main>
    )

  if (timing)
    return (
      <main className={shell}>
        <h1 ref={focusElement} tabIndex={-1} className="text-3xl font-bold">
          Rest
        </h1>

        <Settings
          session
          initial={{
            ...sample.preferences,
            rest: draft.timerMode ?? 'Planned',
            seconds:
              draft.timerMode === 'Custom'
                ? seconds
                : sample.preferences.seconds,
          }}
          cancel={() => setTiming(false)}
          save={async (value) => {
            const restSeconds = getSeconds(value, plan.restSeconds)
            const timer =
              draft.timer && restSeconds
                ? { ...draft.timer, seconds: restSeconds }
                : undefined

            if (
              await update({
                ...draft,
                restSeconds,
                timer,
                timerMode: value.rest,
              })
            )
              setTiming(false)
          }}
        />
      </main>
    )

  const rest = draft.timer && draft.timer.ended === undefined && (
    <Timer
      key={draft.timer.start}
      timer={draft.timer}
      change={(timer) => update({ ...draft, timer })}
    />
  )
  const timerChoice = (
    <button
      type="button"
      className="min-h-11 text-left"
      onClick={() => setTiming(true)}
    >
      Rest · {seconds ? `${seconds} seconds` : 'Off'}
    </button>
  )
  const warmups = draft.warmups.map((row, index) => (
    <p key={row.at}>
      Warm-up {index + 1} · {row.kg} kg × {row.reps}
    </p>
  ))

  if (plan.warmups && !draft.skippedWarmups && draft.warmups.length < 2) {
    const n = draft.warmups.length + 1
    const step = stations[equipment.station].step
    const kg =
      step *
      Math.max(
        1,
        Math.round(((lift.targets[0]?.kg ?? 0) * (n === 1 ? 0.5 : 0.8)) / step),
      )
    const reps = n === 1 ? 10 : 5

    return (
      <main className={shell}>
        <button
          type="button"
          className="min-h-11 text-left text-action"
          onClick={pause}
        >
          Resume later
        </button>

        <h1 className="text-3xl font-bold" ref={focusElement} tabIndex={-1}>
          {lift.name}
        </h1>

        <p>{lift.setup}</p>

        {warmups}

        <strong className="bg-tint p-2 text-action">
          Warm-up {n} · {kg} kg × {reps}
        </strong>

        {lift.targets.map((row, i) => (
          <p key={row.id}>
            Set {i + 1} · {row.kg} kg × {lift.min}–{lift.max}
          </p>
        ))}

        {rest}

        <Editor
          key={n}
          kg={kg}
          reps={reps}
          step={step}
          action={`Log warm-up ${n}`}
          submit={(kg, reps) => {
            const at = Date.now()
            const rest =
              draft.timer && elapsed(draft.timer.start, draft.timer.ended ?? at)

            return update({
              ...draft,
              warmups: [...draft.warmups, { kg, reps, at, rest }],
              timer: getTimer(at),
            })
          }}
        />

        <div className="flex justify-between">
          {timerChoice}

          <button
            type="button"
            className="min-h-11 text-action"
            onClick={() => update({ ...draft, skippedWarmups: true })}
          >
            Skip warm-up
          </button>
        </div>
      </main>
    )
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
        <main className={`${shell} max-[360px]:gap-0.5 min-[360px]:gap-1.5!`}>
          <header className="sticky top-0 z-10 -mt-3 flex items-center justify-between bg-white pt-3 font-semibold text-action min-[360px]:-mt-4 min-[360px]:pt-4">
            <button type="button" className="min-h-11" onClick={pause}>
              Resume later
            </button>

            <span role="status">{results.length} logged</span>

            {logged > 0 && !dropping && (
              <button type="button" className="min-h-11" onClick={review}>
                Finish
              </button>
            )}
          </header>

          {entry.id && !entry.name && !dropping && (
            <button
              type="button"
              className="min-h-11 text-left font-semibold text-action"
              onClick={() => update({ ...draft, activeEntry: null })}
            >
              Resume planned exercise
            </button>
          )}

          {!dropping &&
            draft.extras
              .filter((item) => !item.name)
              .map(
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
            {entry.name ?? lift.name}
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

            {active &&
              !dropping &&
              equipment.station !== 'rack' &&
              (!entry.id || !entry.name) && (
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

          {!entry.id && warmups}

          <ol>
            {targets.map((target, index) => {
              const result = results.find((row) => row.target === target.id)

              return (
                <li key={target.id} aria-label={`Set ${index + 1}`}>
                  <div
                    aria-current={active?.id === target.id ? 'step' : undefined}
                    className="flex items-center justify-between px-2 py-1 aria-[current]:bg-tint aria-[current]:text-action"
                  >
                    {result ? (
                      <button
                        type="button"
                        className="min-h-11"
                        aria-label={`Edit set ${index + 1}`}
                        onClick={() => edit(target.id)}
                      >
                        Set {index + 1}
                      </button>
                    ) : (
                      <span>Set {index + 1}</span>
                    )}

                    <span className="sr-only">
                      {result
                        ? 'Logged'
                        : !draft.skipped.includes(target.id) && 'Planned'}
                    </span>

                    {draft.skipped.includes(target.id) && <span>Skipped</span>}

                    <strong className="ml-auto mr-2">
                      {result
                        ? getSummary([result])
                        : `${target.kg} kg × ${repRange}`}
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

                  {result?.additional && <span>Additional</span>}

                  {result &&
                    (result.note ||
                      result.partials ||
                      result.pauseReps ||
                      result.side !== 'Both' ||
                      result.equipment.unit !== 'kg') && (
                      <Details row={result} />
                    )}

                  {showSetups && (
                    <p className="pl-2 text-sm text-muted">
                      {getDescription(result?.equipment ?? target.equipment)}
                    </p>
                  )}

                  {result?.drops.map((drop, i) => (
                    <div
                      key={drop.at}
                      className="flex justify-between py-1 pl-6 pr-10 text-sm"
                    >
                      <span>Drop {i + 1}</span>

                      <strong>
                        {drop.kg}{' '}
                        {drop.equipment?.unit ?? result.equipment.unit} ×{' '}
                        {drop.reps}
                      </strong>
                    </div>
                  ))}
                </li>
              )
            })}
          </ol>

          {rest}

          <div className="flex min-h-11 items-center justify-between">
            {active && (
              <strong>
                {active.side !== 'both' && `${sides[active.side]} · `}Work{' '}
                {number} of {targets.length}
              </strong>
            )}

            {last && (
              <button
                type="button"
                className="min-h-11 font-semibold text-action"
                onClick={() => setDropping(!dropping)}
              >
                {dropping
                  ? 'Cancel drop'
                  : `Drop on set ${targets.findIndex((row) => row.id === last.target) + 1}`}
              </button>
            )}
          </div>

          {dropping && last && (
            <Editor
              key="drop"
              unit={last.equipment.unit}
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
              {getLoads(buildRecommendation(draft).targets)}
            </p>
          )}

          {!dropping && (
            <div className="flex flex-wrap justify-between gap-x-3 text-muted">
              {timerChoice}

              {previous && (
                <button type="button" className="min-h-11" onClick={undo}>
                  Undo
                </button>
              )}

              {active && (
                <button
                  type="button"
                  className="min-h-11"
                  onClick={() =>
                    update({ ...draft, skipped: [...draft.skipped, active.id] })
                  }
                >
                  Skip set {number}
                </button>
              )}
            </div>
          )}

          {!dropping && plan.remaining.length > 0 && (
            <nav
              aria-label="Exercises"
              className="flex flex-wrap gap-x-4 text-action"
            >
              {[
                { id: null, name: lift.name },
                ...draft.extras.filter((item) => item.name),
              ].map(
                (item) =>
                  item.id !== entry.id && (
                    <button
                      key={item.id ?? lift.slot}
                      type="button"
                      className="min-h-11 font-semibold"
                      onClick={() => update({ ...draft, activeEntry: item.id })}
                    >
                      {item.name}
                    </button>
                  ),
              )}
            </nav>
          )}

          {!active && !dropping && last && (
            <button
              type="button"
              className="min-h-11 font-semibold text-action"
              onClick={() => add(true)}
            >
              Additional set
            </button>
          )}
        </main>
      </div>
    </>
  )
}
