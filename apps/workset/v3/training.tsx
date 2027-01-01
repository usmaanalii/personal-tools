import { useState } from 'react'
import { Logger } from './logger.tsx'
import { Rule } from './rule.tsx'
import { SetupEditor } from './setup.tsx'
import { getDescription, matches, stations } from './equipment.ts'
import {
  type Revision,
  hasOtherSetup,
  getPlanned,
  getSummary,
  getRule,
  getLoads,
  getSource,
  getScheme,
  startWorkout,
  upper,
  sampleSchema,
  type Sample,
  squat,
  type Adjustment,
} from './plan.ts'
import { Adjust } from './editor.tsx'
import { ReviewTargets, ChooseLoad } from './review.tsx'
import { getOptions } from './weights.ts'
import { SampleConflict } from './storage.ts'
import { Evidence, History, SeparateExercises } from './history.tsx'
import { Progress } from './progress.tsx'
import {
  Bar,
  Navigation,
  Row,
  primary,
  shell,
  focusElement,
} from './controls.tsx'

type Page =
  | 'Today'
  | 'Plan'
  | 'Base'
  | 'Upper A'
  | 'Exercise'
  | 'Setup'
  | 'Review'
  | 'Saved'
  | 'History'
  | 'Workout'
  | 'Evidence'
  | 'Progress'
  | 'Squat'
  | 'Target'
  | 'Progression'

export function Training({
  initial,
  save,
}: {
  initial?: Sample
  save?: (next: Sample) => Promise<void>
}) {
  const [sample, setSample] = useState(
    () => initial ?? sampleSchema.parse({ draft: null }),
  )
  const { draft } = sample
  const current = sample.revisions.at(-1)
  const lowerChoice = sample.choices.findLast(
    (choice) => choice.slot === squat.slot,
  )
  const planned = getPlanned(sample)
  const { lift } = planned
  const lastChoice = sample.choices.findLast((item) => item.slot === lift.slot)
  const consumed = current?.plan.lift.adjustment?.revision
  const choice =
    lastChoice?.cancelled || (consumed && consumed === lastChoice?.revision)
      ? undefined
      : lastChoice
  const changed =
    current &&
    (!matches(current.plan.lift.equipment, lift.equipment) ||
      sample.configured.at(-1)?.after === current.operation.id)
  const source = getSource(lift)
  const stale = choice && choice.source !== source
  const upcoming =
    changed || !current
      ? lift.targets.at(0)
      : current?.recommendation.targets.at(0)
  const nextSetup = changed ? `${getDescription(lift.equipment)} · ` : ''
  const nextLabel =
    choice && !stale
      ? `${choice.kg} kg · Once`
      : getLoads(
          changed
            ? lift.targets
            : (current?.recommendation.targets ?? lift.targets),
        )
  const [page, go] = useState<Page>('Today')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState<Adjustment>()

  async function commit(next: Sample) {
    if (saving) return false

    setSaving(true)
    setError('')

    try {
      const candidate = { ...next, version: sample.version + 1 }
      await save?.(candidate)
      setSample(candidate)

      return true
    } catch (error) {
      const message = draft
        ? 'Your workout is still open. Check storage and try again.'
        : 'Couldn’t save on this device. Check storage and try again.'

      setError(
        error instanceof SampleConflict
          ? 'This sample changed in another tab. Your copy is safe. Reload and check History.'
          : message,
      )

      return false
    } finally {
      setSaving(false)
    }
  }

  const warning = error && (
    <p role="alert" className="mx-auto max-w-md bg-tint p-4 text-action">
      {error}
    </p>
  )

  if (draft && page === 'Review') {
    const finish = async (revision: Revision) => {
      const saved = await commit({
        ...sample,
        draft: null,
        revisions: [revision],
      })

      if (saved) go('Saved')
    }

    return (
      <main className={shell}>
        <button
          type="button"
          className="min-h-11 self-start font-semibold text-action"
          onClick={() => go('Today')}
        >
          Back to workout
        </button>

        <h1
          ref={focusElement}
          tabIndex={-1}
          className="text-3xl font-bold outline-none"
        >
          Review workout
        </h1>

        <p>
          {draft.plan.name} · Round {draft.plan.round}
        </p>

        <Row title={draft.plan.lift.name} note={getSummary(draft.results)} />

        {hasOtherSetup(draft) && (
          <p className="text-action">Different setups used</p>
        )}

        <SeparateExercises extras={draft.extras} />

        {draft.plan.remaining.map((item) => (
          <Row
            key={item.slot}
            title={item.name}
            note="Not started · Keep target"
          />
        ))}

        {warning}

        <ReviewTargets draft={draft} saving={saving} save={finish} />
      </main>
    )
  }

  if (draft) {
    return (
      <>
        {warning}

        <Logger
          sample={sample}
          review={() => go('Review')}
          draft={draft}
          update={(next) => commit({ ...sample, draft: next })}
        />
      </>
    )
  }

  if (page === 'Setup')
    return (
      <>
        {warning}

        <SetupEditor
          initial={lift.equipment}
          sample={sample}
          cancel={() => go('Exercise')}
          save={async (equipment, kg) => {
            const configured = [
              ...sample.configured,
              {
                prescription: crypto.randomUUID(),
                equipment,
                kg,
                after: current?.operation.id,
              },
            ]

            if (await commit({ ...sample, configured })) go('Exercise')
          }}
        />
      </>
    )

  const exercise = (
    <Row
      title={lift.name}
      note={getScheme(lift)}
      onClick={() => go('Exercise')}
    />
  )

  const discard = choice && (
    <button
      type="button"
      className="min-h-11 text-action"
      onClick={() =>
        commit({
          ...sample,
          choices: [
            ...sample.choices,
            { ...choice, cancelled: true, revision: sample.choices.length + 1 },
          ],
        })
      }
    >
      Discard adjustment
    </button>
  )

  async function adjust(choice: Adjustment) {
    if (
      choice.slot === lift.slot &&
      !choice.selection &&
      getOptions(lift.equipment, choice.kg).length
    )
      return setPending(choice)

    const choices = [
      ...sample.choices,
      {
        ...choice,
        revision: sample.choices.length + 1,
        unit: 'kg',
        affected:
          choice.slot === lift.slot
            ? lift.targets.map((row) => row.id)
            : [squat.slot],
      } satisfies Adjustment,
    ]

    if (await commit({ ...sample, choices })) {
      setPending(undefined)
      go('Today')
    }
  }

  function content() {
    switch (page) {
      case 'Progression':
        return (
          <Rule
            plan={planned}
            cancel={() => go('Exercise')}
            save={async (row) => {
              const rule = { ...row.rule, version: sample.rules.length + 2 }
              const rules = [...sample.rules, { ...row, rule }]

              if (await commit({ ...sample, rules })) go('Exercise')
            }}
          />
        )
      case 'Setup':
        return null
      case 'Target':
        if (!upcoming) return null

        if (pending)
          return (
            <>
              <ChooseLoad
                ids={lift.targets.map((item) => item.id)}
                equipment={lift.equipment}
                calculated={pending.kg}
                choose={(selection) =>
                  adjust({
                    ...pending,
                    kg: selection.stack + selection.addition,
                    selection,
                  })
                }
              />

              <button
                type="button"
                className="min-h-11 text-action"
                onClick={() => setPending(undefined)}
              >
                Cancel
              </button>
            </>
          )

        return (
          <>
            {choice && <p>Previous choice · {choice.kg} kg</p>}

            <Adjust
              original={getLoads(lift.targets)}
              target={{
                slot: lift.slot,
                kg: upcoming.kg,
                step: stations[lift.equipment.station].step,
                source,
              }}
              submit={adjust}
              cancel={() => go('Today')}
            />
          </>
        )
      case 'Squat':
        return (
          <Adjust target={squat} submit={adjust} cancel={() => go('Today')} />
        )
      case 'Progress':
        if (!current) return <p>Finish Upper A to compare with Base R4.</p>

        return <Progress current={current} />
      case 'History':
        return <History sample={sample} open={() => go('Workout')} />
      case 'Workout':
        if (!current) return null

        return (
          <>
            <p>
              Base · Round {current.plan.round} ·{' '}
              {new Date(current.finished).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
              })}
            </p>

            <Row
              title={current.plan.lift.name}
              note={getSummary(current.results)}
              onClick={() => go('Evidence')}
            />
          </>
        )
      case 'Evidence':
        if (!current) return null

        return (
          <Evidence
            current={current}
            earlier={sample.revisions.slice(0, -1)}
            progress={() => go('Progress')}
            correct={(revision) =>
              commit({ ...sample, revisions: [...sample.revisions, revision] })
            }
          />
        )
      case 'Review':
        return null
      case 'Saved':
        if (!current) return null

        return (
          <>
            <p className="text-muted">
              Partial workout · Round {current.plan.round}
            </p>

            <Row
              title="Next workout"
              note={`Lower A · Round ${current.plan.round}`}
            />

            <h2 className="mt-2 text-lg font-bold">
              Upper A · Round {current.plan.round + 1}
            </h2>

            <div className="flex items-center justify-between">
              <Row
                title={current.plan.lift.name}
                note={getSummary(current.results)}
                onClick={() => go('Evidence')}
              />

              <strong className="shrink-0 text-action">
                {getLoads(current.recommendation.targets)}
              </strong>
            </div>

            {current.plan.remaining.map((item) => (
              <Row
                key={item.slot}
                title={item.name}
                note={`${item.scheme} · ${item.kg} kg`}
              />
            ))}

            <button
              type="button"
              className={primary}
              onClick={() => go('Today')}
            >
              Continue to Lower A
            </button>
          </>
        )
      case 'Plan':
        return (
          <Row title="Base" note="Round 5 of 12" onClick={() => go('Base')} />
        )
      case 'Base':
        return (
          <Row
            title={upper.name}
            note="3 exercises"
            onClick={() => go('Upper A')}
          />
        )
      case 'Upper A':
        return exercise
      case 'Exercise':
        return (
          <>
            <p className="text-muted">Base · {upper.name}</p>

            <div className="flex items-center gap-4 border-b border-line py-4">
              <Bar />

              <div>
                <strong>{lift.setup}</strong>

                <p>{lift.attachment}</p>
              </div>
            </div>

            <Row
              title="Setup"
              note={lift.equipment.cue || stations[lift.equipment.station].gym}
              onClick={() => go('Setup')}
            />

            <Row title="Working sets" note={getScheme(lift)} />

            <Row
              title="Progression"
              note={getRule(lift)}
              onClick={() => go('Progression')}
            />

            {lift.rule.method === 'Double progression' &&
              lift.rule.increment === 'Equipment step' &&
              lift.rule.scope === 'Together' && (
                <p>
                  At {lift.max} reps on all sets, use the next equipment
                  position.
                </p>
              )}

            {lift.rule.method === 'Double progression' &&
              lift.rule.increment !== 'Equipment step' &&
              lift.rule.scope === 'Together' && (
                <p>
                  When all {lift.targets.length} sets reach {lift.max} reps, add{' '}
                  {lift.rule.step} kg to each set.
                </p>
              )}
          </>
        )
      case 'Today':
        if (current)
          return (
            <>
              <p className="text-muted">
                Base · Round {current.plan.round} of 12
              </p>

              <strong>Workout 2 of 4</strong>

              <Row
                title="Squat"
                note={
                  lowerChoice ? `${lowerChoice.kg} kg · Once` : `${squat.kg} kg`
                }
                onClick={() => go('Squat')}
              />

              <Row
                title="Next Upper A"
                note={`Round ${current.plan.round + 1} · ${current.plan.lift.name} · ${nextSetup}${nextLabel}`}
                onClick={() => go('Target')}
              />

              {choice && stale && (
                <p role="status" className="rounded-xl bg-tint p-3 text-action">
                  Review your {choice.kg} kg choice. The recommendation changed.
                </p>
              )}

              {discard}
            </>
          )

        return (
          <>
            <p className="text-muted">Base · Round {upper.round} of 12</p>

            <div className="flex justify-between border-t border-line pt-3 text-sm">
              <strong>Workout 1 of 4</strong>

              <span>Then Lower A</span>
            </div>

            <div className="grid grid-cols-4 gap-1" aria-hidden="true">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-1 rounded bg-line first:bg-action" />
              ))}
            </div>

            <div>
              {exercise}

              {upper.remaining.map((item) => (
                <Row
                  key={item.slot}
                  title={item.name}
                  note={`${item.scheme} · ${item.kg} kg`}
                />
              ))}
            </div>

            <button
              type="button"
              className="min-h-11 font-semibold text-action"
              onClick={() => go('Target')}
            >
              Adjust once
            </button>

            {choice && !stale && <p>{nextLabel}</p>}

            {stale && (
              <p role="status">Review your adjustment. The plan changed.</p>
            )}

            {discard}

            <button
              type="button"
              className={primary}
              disabled={!!stale || saving}
              onClick={() =>
                commit({ ...sample, draft: startWorkout(planned, choice) })
              }
            >
              Start workout
            </button>

            <p className="text-sm text-muted">Warm-ups off</p>
          </>
        )
    }
  }

  const titles = {
    Progression: 'Progression',
    Setup: 'Setup',
    Squat: 'Squat',
    Target: lift.name,
    History: 'History',
    Workout: upper.name,
    Evidence: lift.name,
    Progress: lift.name,
    Today: current ? 'Lower A' : upper.name,
    Saved: 'Upper A saved',
    Review: 'Review workout',
    Exercise: lift.name,
    Plan: 'Plan',
    Base: 'Base',
    'Upper A': upper.name,
  }

  return (
    <main className={shell}>
      {warning}

      <header className="flex items-center justify-between py-2">
        <strong className="flex items-center gap-2 text-xl tracking-tight">
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            className="text-action"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M1 10v4m3-9v14m3-12v10m0-5h10m0-5v10m3-12v14m3-9v4" />
          </svg>
          Workset
        </strong>

        <span className="text-sm text-muted">Sample data · Local only</span>
      </header>

      <div className="flex items-center justify-between">
        <h1
          key={page}
          ref={focusElement}
          tabIndex={-1}
          className="text-4xl font-bold tracking-tight outline-none"
        >
          {titles[page]}
        </h1>

        {page === 'Today' && !current && <Bar large />}
      </div>

      {content()}

      <Navigation
        page={page}
        go={(next) => {
          setPending(undefined)
          go(next)
        }}
      />
    </main>
  )
}
