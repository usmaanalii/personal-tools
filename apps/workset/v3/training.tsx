import { useState } from 'react'
import { Logger } from './logger.tsx'
import { getRule, getScheme, startWorkout, upper, type Sample } from './plan.ts'
import { Bar, Navigation, Row, primary, shell } from './controls.tsx'

type Page = 'Today' | 'Plan' | 'Base' | 'Upper A' | 'Exercise'

export function Training({
  initial = { draft: null },
  save,
}: {
  initial?: Sample
  save?: (next: Sample) => Promise<void>
}) {
  const [sample, setSample] = useState(initial)
  const { draft } = sample
  const [page, go] = useState<Page>('Today')
  const { lift } = upper
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function commit(next: Sample) {
    if (saving) return false

    setSaving(true)
    setError('')

    try {
      await save?.(next)
      setSample(next)

      return true
    } catch {
      setError('Couldn’t save on this device. Check storage and try again.')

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

  if (draft) {
    return (
      <>
        {warning}

        <Logger
          draft={draft}
          update={(next) => commit({ ...sample, draft: next })}
        />
      </>
    )
  }

  const exercise = (
    <Row
      title={lift.name}
      note={getScheme(lift)}
      onClick={() => go('Exercise')}
    />
  )

  function content() {
    switch (page) {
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

            <Row title="Working sets" note={getScheme(lift)} />

            <Row title="Progression" note={getRule(lift)} />

            <p>
              When all {lift.targets.length} sets reach {lift.max} reps, add{' '}
              {lift.rule.step} kg to each set.
            </p>
          </>
        )
      case 'Today':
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
              className={primary}
              onClick={() => commit({ ...sample, draft: startWorkout(upper) })}
            >
              Start workout
            </button>

            <p className="text-sm text-muted">Warm-ups off</p>
          </>
        )
    }
  }

  const titles = {
    Today: upper.name,
    Exercise: lift.name,
    Plan: 'Plan',
    Base: 'Base',
    'Upper A': upper.name,
  }

  return (
    <main className={shell}>
      {warning}

      <header className="flex items-center justify-between py-2">
        <strong className="text-xl tracking-tight">Workset</strong>

        <span className="text-sm text-muted">Sample data · Local only</span>
      </header>

      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-bold tracking-tight">{titles[page]}</h1>

        {page === 'Today' && <Bar large />}
      </div>

      {content()}

      <Navigation page={page} go={go} />
    </main>
  )
}
