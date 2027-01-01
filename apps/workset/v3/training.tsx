import { useState, type ReactNode } from 'react'
import type { FinishChoice } from './journal.ts'
import { Logger } from './logger.tsx'
import { Freestyle, action } from './freestyle.tsx'
import { BlockDraft } from './blocks.tsx'
import { Settings, getSeconds } from './settings.tsx'
import {
  getPosition,
  getLocalDate,
  getLatest,
  getWorkout,
  getSessions,
} from './rounds.ts'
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
  | 'Skip'
  | 'Settings'
  | 'Paused'
  | 'Warm-ups'
  | 'Plan'
  | 'Finish block'
  | 'Draft block'
  | 'Edit split'
  | 'Base'
  | 'Upper A'
  | 'Exercise'
  | 'Setup'
  | 'Review'
  | 'Saved'
  | 'History'
  | 'Imports'
  | 'Workout'
  | 'Evidence'
  | 'Progress'
  | 'Squat'
  | 'Target'
  | 'Progression'

export function Training({
  offline,
  rehearsal,
  resolve,
  initial,
  save,
}: {
  initial?: Sample
  offline?: string
  rehearsal?: (
    reviewing: boolean,
    navigate: (page: 'Imports' | 'History') => void,
  ) => ReactNode
  resolve?: (
    id: string,
    expected: string,
    choice: FinishChoice,
  ) => Promise<Sample>
  save?: (next: Sample) => Promise<void>
}) {
  const [sample, setSample] = useState(
    () => initial ?? sampleSchema.parse({ draft: null }),
  )
  const { draft } = sample
  const position = getPosition(sample)
  const closed = sample.closed.at(-1)
  const block = position.block
  const blockName = block?.name ?? 'Base'
  const between = closed?.id === (block?.id ?? 'base')
  const missing = sample.next?.days.flatMap((day) =>
    day.lifts
      .filter((item) => item.start && !item.start.confirmed)
      .map((item) => `${day.name} · ${item.name}`),
  )
  const [selected, select] = useState<string>()
  const sessions = getSessions(sample)
  const viewed =
    sessions.find((row) => row.plan.id === selected) ?? sessions.at(-1)
  const current = getLatest(sample, upper.lift.slot)
  const planned = getPlanned(sample)
  const workout = getWorkout(sample, planned)

  function getOpenChoice(slot: string) {
    const last = sample.choices.findLast((item) => item.slot === slot)

    if (!last || last.cancelled) return

    const used = sessions.some(
      (row) =>
        row.plan.lift.slot === slot &&
        row.plan.lift.adjustment?.revision === last.revision,
    )

    return used ? undefined : last
  }

  const lowerChoice = getOpenChoice(squat.slot)
  const squatTarget = {
    ...squat,
    kg: workout.lift.targets[0]?.kg ?? squat.kg,
    source: getSource(workout.lift),
  }
  const { lift } = planned
  const choice = getOpenChoice(lift.slot)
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

  async function chooseFinish(
    id: string,
    expected: string,
    choice: FinishChoice,
  ) {
    if (!resolve || saving) return

    setSaving(true)
    setError('')

    try {
      setSample(await resolve(id, expected, choice))
    } catch {
      setError('Couldn’t save that choice. Reload and check History.')
    } finally {
      setSaving(false)
    }
  }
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
        revisions: [...sample.revisions, revision],
        queue: [...sample.queue, revision.operation.id],
      })

      if (!saved) return

      select(revision.plan.id)
      go('Saved')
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

        <SeparateExercises skipped={draft.skipped} extras={draft.extras} />

        {warning}

        <ReviewTargets draft={draft} saving={saving} save={finish} />
      </main>
    )
  }

  if (draft && page === 'Today') {
    return (
      <>
        {warning}

        <fieldset className="min-w-0" disabled={saving}>
          <Logger
            pause={() => go('Paused')}
            sample={sample}
            review={() => go('Review')}
            draft={draft}
            update={(next) => commit({ ...sample, draft: next })}
          />
        </fieldset>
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

  function begin(warmups: boolean) {
    const session = startWorkout(
      { ...workout, warmups },
      !block && position.index ? lowerChoice : choice,
    )
    const restSeconds = getSeconds(sample.preferences, workout.restSeconds)

    return commit({
      ...sample,
      draft: { ...session, restSeconds, timerMode: sample.preferences.rest },
    }).then((saved) => {
      if (saved) go('Today')
    })
  }

  function start() {
    if (sample.preferences.warmups === 'Ask each time') return go('Warm-ups')

    return begin(sample.preferences.warmups === 'Use plan')
  }

  function content() {
    switch (page) {
      case 'Paused':
        return (
          <>
            <p>
              {draft?.plan.name} · Round {draft?.plan.round}
            </p>

            <button
              type="button"
              className={primary}
              onClick={() => go('Today')}
            >
              Resume workout
            </button>
          </>
        )
      case 'Settings': {
        const close = () => go(draft ? 'Paused' : 'Today')

        return (
          <Settings
            initial={sample.preferences}
            cancel={close}
            save={async (preferences) => {
              if (await commit({ ...sample, preferences })) close()
            }}
          />
        )
      }
      case 'Warm-ups':
        return (
          <>
            <p>Include warm-ups for this workout?</p>

            <button
              type="button"
              className={primary}
              onClick={() => begin(true)}
            >
              Include warm-ups
            </button>

            <button
              type="button"
              className="min-h-11"
              onClick={() => begin(false)}
            >
              Skip warm-ups
            </button>
          </>
        )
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
          <Adjust
            target={squatTarget}
            submit={adjust}
            cancel={() => go('Today')}
          />
        )
      case 'Progress':
        if (!viewed) return <p>Finish Upper A to compare with Base R4.</p>

        return (
          <Progress
            current={viewed}
            sessions={sessions}
            select={select}
            open={(id) => {
              select(id)
              go('Workout')
            }}
          />
        )
      case 'Imports':
        return rehearsal?.(true, go)
      case 'History':
        return (
          <History
            imports={rehearsal?.(false, go)}
            sample={sample}
            saving={saving}
            choose={resolve && chooseFinish}
            open={(id) => {
              select(id)
              go('Workout')
            }}
          />
        )
      case 'Workout':
        return showWorkout(viewed)
      case 'Evidence':
        return showEvidence(viewed)
      case 'Review':
        return null
      case 'Saved':
        return showSaved(viewed)
      default:
        return showPlan(page)
    }
  }

  function showWorkout(current: Revision | undefined) {
    if (!current) return null

    return (
      <>
        <p>
          {current.plan.blockName ?? 'Base'} · Round {current.plan.round} ·{' '}
          {current.date && current.zone
            ? `${current.date} · ${current.zone}`
            : new Date(current.started).toLocaleDateString('en-GB')}
        </p>

        <Row
          title={current.plan.lift.name}
          note={getSummary(current.results)}
          onClick={() => go('Evidence')}
        />

        <SeparateExercises
          finished
          skipped={current.skipped}
          extras={current.extras.filter((row) => row.name)}
        />
      </>
    )
  }

  function showEvidence(current: Revision | undefined) {
    if (!current) return null

    return (
      <Evidence
        current={current}
        earlier={sample.revisions
          .filter((row) => row.plan.id === current.plan.id)
          .slice(0, -1)}
        progress={() => go('Progress')}
        correct={(revision) =>
          commit({
            ...sample,
            queue: [...sample.queue, revision.operation.id],
            revisions: [...sample.revisions, revision],
          })
        }
      />
    )
  }

  function showSaved(current: Revision | undefined) {
    if (!current) return null

    return (
      <>
        <p className="text-muted">
          {current.status === 'complete' ? 'Complete' : 'Partial'} workout ·
          Round {current.plan.round}
        </p>

        <Row
          title="Next workout"
          note={`${position.name} · Round ${position.round}`}
        />

        <h2 className="mt-2 text-lg font-bold">
          {current.plan.name} · Round {current.plan.round + 1}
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

        {planned.remaining
          .filter((item) =>
            current.plan.remaining.some((row) => row.slot === item.slot),
          )
          .map((item) => (
            <Row
              key={item.slot}
              title={item.name}
              note={`${item.scheme} · ${item.kg} kg`}
            />
          ))}

        <button type="button" className={primary} onClick={() => go('Today')}>
          Continue to {position.name}
        </button>
      </>
    )
  }

  function showPlan(view: Page) {
    switch (view) {
      case 'Edit split':
        return (
          <BlockDraft
            effective={position.round + 1}
            sample={sample}
            cancel={() => go('Plan')}
            save={async (next) => {
              if (await commit({ ...sample, blocks: [...sample.blocks, next] }))
                go('Plan')
            }}
          />
        )
      case 'Draft block':
        return (
          <BlockDraft
            sample={sample}
            cancel={() => go('Plan')}
            save={async (next) => {
              if (await commit({ ...sample, next })) go('Plan')
            }}
          />
        )
      case 'Plan':
        return (
          <>
            {sample.closed.map((item) => (
              <Row
                key={item.id}
                title={item.name}
                note={`Finished · Round ${item.round}`}
              />
            ))}

            {!between && (
              <Row
                title={blockName}
                note={`Round ${position.round} of ${block?.target ?? 12}`}
                onClick={() => go(block ? 'Today' : 'Base')}
              />
            )}

            {sample.next && (
              <Row
                title={`${sample.next.name} · Draft`}
                note={`${sample.next.target} rounds · ${sample.next.days.length} workouts`}
                onClick={() => go('Draft block')}
              />
            )}

            {!sample.next && (
              <button
                type="button"
                className={action}
                onClick={() => go('Draft block')}
              >
                Copy to new block
              </button>
            )}

            {!between && (
              <button
                type="button"
                className={action}
                onClick={() => go('Edit split')}
              >
                Edit split
              </button>
            )}

            {!between && (
              <button
                type="button"
                className={action}
                onClick={() => go('Finish block')}
              >
                Finish {blockName}
              </button>
            )}

            {missing?.map((name) => (
              <p role="status" key={name}>
                Choose a starting weight for {name}.
              </p>
            ))}

            {between && sample.next && (
              <button
                type="button"
                className={primary}
                disabled={saving || Boolean(missing?.length)}
                onClick={async () => {
                  if (!sample.next) return

                  if (
                    await commit({
                      ...sample,
                      next: undefined,
                      blocks: [...sample.blocks, sample.next],
                    })
                  )
                    go('Today')
                }}
              >
                Start {sample.next.name}
              </button>
            )}
          </>
        )
      case 'Finish block':
        return (
          <>
            <p>
              Finish {blockName} and keep your results? Start the next block
              manually when you’re ready.
            </p>

            <button
              type="button"
              className={primary}
              disabled={saving}
              onClick={async () => {
                const end = {
                  id: block?.id ?? 'base',
                  name: blockName,
                  round: position.round,
                  at: Date.now(),
                }

                if (
                  await commit({ ...sample, closed: [...sample.closed, end] })
                )
                  go('Today')
              }}
            >
              Finish &amp; enter freestyle
            </button>

            <button
              type="button"
              className="min-h-11"
              onClick={() => go('Plan')}
            >
              Cancel
            </button>
          </>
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
      case 'Skip':
        return (
          <>
            <p>
              Skip {position.name} without logging any training? Your targets
              stay the same.
            </p>

            <button
              type="button"
              className={primary}
              disabled={saving}
              onClick={async () => {
                const at = Date.now()
                const { name, round, id } = position
                const skips = [
                  ...sample.skips,
                  {
                    name,
                    round,
                    id,
                    at,
                    blockName,
                    order: position.index,
                    ...getLocalDate(at),
                  },
                ]

                if (
                  await commit({
                    ...sample,
                    skips,
                    queue: [...sample.queue, `${id}:skip`],
                  })
                )
                  go('Today')
              }}
            >
              Confirm skip
            </button>

            <button
              type="button"
              className="min-h-11"
              onClick={() => go('Today')}
            >
              Cancel
            </button>
          </>
        )
      case 'Today':
        if (between)
          return (
            <fieldset className="grid min-w-0 gap-3" disabled={saving}>
              <Freestyle
                sample={sample}
                commit={commit}
                edit={() => go('Draft block')}
              />
            </fieldset>
          )

        if (block)
          return (
            <>
              <p className="text-muted">
                {block.name} · Round {position.round} of {block.target}
              </p>

              <strong>
                Workout {position.index + 1} of {block.days.length}
              </strong>

              {[workout.lift, ...(workout.others ?? [])].map((item) => (
                <Row key={item.slot} title={item.name} note={getScheme(item)} />
              ))}

              <button
                type="button"
                className={primary}
                disabled={saving}
                onClick={start}
              >
                Start workout
              </button>
            </>
          )

        if (position.index)
          return (
            <>
              <p className="text-muted">Base · Round {position.round} of 12</p>

              <strong>Workout {position.index + 1} of 4</strong>

              <Row
                title={workout.lift.name}
                note={
                  position.index === 1 && lowerChoice
                    ? `${lowerChoice.kg} kg · Once`
                    : getScheme(workout.lift)
                }
                {...(position.index === 1 && { onClick: () => go('Squat') })}
              />

              <Row
                title="Next Upper A"
                note={`Round ${planned.round} · ${lift.name} · ${nextSetup}${nextLabel}`}
                onClick={() => go('Target')}
              />

              {choice && stale && (
                <p role="status" className="rounded-xl bg-tint p-3 text-action">
                  Review your {choice.kg} kg choice. The recommendation changed.
                </p>
              )}

              {discard}

              <button
                type="button"
                className={primary}
                disabled={saving}
                onClick={start}
              >
                Start workout
              </button>
            </>
          )

        return (
          <>
            <p className="text-muted">Base · Round {position.round} of 12</p>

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

              {planned.remaining.map((item) => (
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
              onClick={start}
            >
              Start workout
            </button>
          </>
        )
      default:
        return null
    }
  }

  const scope = rehearsal ? 'Synthetic rehearsal' : 'Sample data · Local only'
  const titles = {
    Settings: 'Settings',
    Paused: 'Workout paused',
    'Warm-ups': 'Warm-ups',
    Progression: 'Progression',
    Setup: 'Setup',
    Squat: 'Squat',
    Target: lift.name,
    History: 'History',
    Imports: '',
    Workout: viewed?.plan.name ?? upper.name,
    Evidence: viewed?.plan.lift.name ?? lift.name,
    Progress: viewed?.plan.lift.name ?? lift.name,
    Today: between ? 'Freestyle' : position.name,
    'Finish block': 'Finish block',
    'Draft block': 'Draft block',
    'Edit split': 'Edit split',
    Skip: 'Skip workout',
    Saved: `${viewed?.plan.name} saved`,
    Review: 'Review workout',
    Exercise: lift.name,
    Plan: 'Plan',
    Base: 'Base',
    'Upper A': upper.name,
  }

  return (
    <main className={shell} data-page={page}>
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

        <div className="text-right text-sm text-muted">
          <span>
            {page === 'Imports' ? 'Imports · This device only' : scope}
          </span>

          {offline && (
            <p role="status" className="text-xs">
              {offline}
            </p>
          )}
        </div>
      </header>

      {page !== 'Imports' && (
        <div className="flex items-center justify-between">
          <h1
            key={page + sample.conflicts.length}
            ref={focusElement}
            tabIndex={-1}
            className="text-4xl font-bold tracking-tight outline-none"
          >
            {titles[page]}
          </h1>

          {page === 'Today' && !between && !current && <Bar large />}
        </div>
      )}

      {content()}

      {page === 'Today' && !between && (
        <p className="text-sm text-muted">
          Warm-ups {sample.preferences.warmups.toLowerCase()}
        </p>
      )}

      {(page === 'Today' || page === 'Paused') && (
        <div className="flex justify-between text-muted">
          <button
            type="button"
            className="min-h-11"
            onClick={() => go('Settings')}
          >
            Settings
          </button>

          {!draft && !between && (
            <button
              type="button"
              className="min-h-11"
              onClick={() => go('Skip')}
            >
              Skip workout
            </button>
          )}
        </div>
      )}

      {!draft && !sample.freestyle && (
        <Navigation
          page={page === 'Imports' ? 'History' : page}
          go={(next) => {
            setPending(undefined)
            go(next)
          }}
        />
      )}
    </main>
  )
}
