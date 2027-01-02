// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, test, expect, vi } from 'vitest'
import { sampleSchema, type Sample, upper } from './plan.ts'
import { openTraining } from '../test-utils/training.tsx'

afterEach(cleanup)

test('one fixed-rep working set shows the rep count once in Next workout', async () => {
  const lift = {
    ...upper.lift,
    min: 8,
    targets: upper.lift.targets.slice(0, 1),
  }
  const initial = sampleSchema.parse({
    draft: { plan: { ...upper, lift }, started: 1, results: [] },
  })

  const { tap } = openTraining({ initial })
  await tap('Log set 1')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Progress')

  await tap('Next workout')

  screen.getByText('1 set × 8 reps')
})

test('a paired prescription logs each side against its own target and preserves the right side on resume', async () => {
  const targets = upper.lift.targets.slice(0, 2).map((row, index) => ({
    ...row,
    pair: 'one',
    side: index === 0 ? 'left' : 'right',
  }))
  const plan = { ...upper, lift: { ...upper.lift, targets } }
  const initial = sampleSchema.parse({
    draft: { plan, started: 1, results: [] },
  })
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap } = openTraining({ initial, save })

  await tap('Log set 1')
  const restored = sampleSchema.parse(save.mock.lastCall?.[0])
  cleanup()
  const second = openTraining({ initial: restored, save })

  screen.getByText('Right · Work 2 of 2')
  await second.tap('Log set 2')
  await second.tap('Finish')
  await second.tap('Save & finish')
  const saved = sampleSchema.parse(save.mock.lastCall?.[0])
  expect(saved.revisions.at(-1)?.results.map((row) => row.side)).toEqual([
    'Left',
    'Right',
  ])
  screen.getByText('52.5 kg')
})

test('switching exercise disables the old log action until its local write completes', async () => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValueOnce(undefined)
    .mockReturnValueOnce(pending)
  const { tap } = openTraining({ save })
  await tap('Start workout')

  await tap('Bench Press')

  const action = screen.getByRole('button', { name: 'Log set 1' })
  expect(action.matches(':disabled')).toBe(true)
  release()
  await screen.findByRole('heading', { name: 'Bench Press' })
  expect(
    screen.getByRole('button', { name: 'Log set 1' }).matches(':disabled'),
  ).toBe(false)
})

test('skipping the first set keeps drops on set two with the load unit used when they were logged', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Skip set 1')
  await tap('Log set 2')
  await tap('Drop on set 2')
  await tap('Log drop')
  await tap('Edit set 2')
  await user.click(screen.getByText('Set options'))
  await user.selectOptions(screen.getByLabelText('Unit'), 'lb')
  await tap('Save set')

  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')

  screen.getByText('Drop 1 · 35 kg × 6')
  screen.getByText('Volume · 210 kg · stack')
  screen.getByText('Volume · 400 lb · stack')
})

test('reopening the second warm-up keeps the start date, zone and extended deadline across midnight', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const midnight = new Date(2027, 0, 2).getTime()
  vi.setSystemTime(midnight - 20000)
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ save })

  try {
    await tap('Settings')
    await user.selectOptions(screen.getByLabelText('Warm-ups'), 'Use plan')
    await tap('Save defaults')
    await tap('Start workout')
    await tap('Log warm-up 1')
    await tap('Add 30 seconds')
    const initial = sampleSchema.parse(save.mock.lastCall?.[0])
    cleanup()
    vi.setSystemTime(midnight + 20000)

    openTraining({ initial })

    screen.getByText('1:50')
    expect(initial.draft).toMatchObject({
      started: midnight - 20000,
      date: '2027-01-01',
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      restSeconds: 120,
      timer: { start: midnight - 20000, seconds: 150 },
    })
  } finally {
    vi.useRealTimers()
  }
})

test('a consumed adjustment stays retired two rounds later and a new squat adjustment starts from the earned weight', async () => {
  const { tap } = openTraining()
  await tap('Adjust once')
  await tap('Decrease kg')
  await tap('Resume 50 kg')
  await tap('Save adjustment')

  for (const round of [5, 6]) {
    screen.getByText(`Base · Round ${round} of 12`)
    await tap('Start workout')
    await tap('Log set 1')
    await tap('Finish')
    await tap('Save & finish')
    await tap('Today')
    if (round === 6) break

    await tap('Start workout')
    await tap('Log set 1')
    await tap('Log set 2')
    await tap('Log set 3')
    await tap('Finish')
    await tap('Save & finish')
    await tap('Today')
    for (const name of ['Upper B', 'Lower B']) {
      screen.getByRole('heading', { name })
      await tap('Skip workout')
      await tap('Confirm skip')
    }
  }

  expect(screen.queryByText(/Review your 47.5 kg choice/)).toBeNull()
  await tap('Squat')
  screen.getByDisplayValue('102.5')
  await tap('Decrease kg')
  await tap('Resume 102.5 kg')
  await tap('Save adjustment')
  await tap('Start workout')
  screen.getByDisplayValue('100')
})

test('a draft from the previous sample still offers its remaining prescribed exercises on resume', async () => {
  const initial = sampleSchema.parse({
    draft: { plan: upper, started: 1, results: [] },
  })
  const { tap } = openTraining({ initial })

  await tap('Cable Row')

  screen.getByRole('heading', { name: 'Cable Row' })
  screen.getByDisplayValue('45')
})

test('history keeps resolved split order, frozen targets and switch scope after a skip', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')
  await tap('Continue')
  await tap('This set only')
  await tap('Log set 2')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Today')
  await tap('Skip workout')
  await tap('Confirm skip')
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Finish')
  await tap('Save & finish')

  await tap('History')

  const skipped = screen.getByText('R5 · Lower A · Skipped')
  expect(
    screen.getByText('R5 · Upper A · Partial').compareDocumentPosition(skipped),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  expect(
    skipped.compareDocumentPosition(screen.getByText('R5 · Upper B · Partial')),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  await tap('R5 · Upper A · Partial')
  await tap('Lat Pulldown')
  screen.getByText('Target · 3 × 6–8 · 50 kg')
  screen.getByText('This set only · Tower 2 → Tower 1 · 40 kg')
})

test('Upper A bench shows one increased target, reveals its calculation on request and links to the partial session', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Bench Press')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')

  screen.getByText('3 × 6–8 · 87.5 kg')
  await tap('Progress')
  await tap('Change')
  await user.selectOptions(
    screen.getByLabelText('Compare workout'),
    'R5 · Upper A · Bench Press',
  )
  screen.getByRole('heading', { name: 'Bench Press' })

  await tap('Next workout')

  screen.getByText('87.5 kg')
  screen.getByText('3 sets × 6–8 reps')
  screen.getByText('Up 2.5 kg')
  expect(screen.queryByText('85 + 2.5 = 87.5 kg')).toBeNull()

  await tap('Why this weight?')

  screen.getByText('85 + 2.5 = 87.5 kg')
  await tap('Workout totals')
  await tap('Base R5 85 kg 24')
  screen.getByText('85 kg × 8 / 8 / 8')
  screen.getByText('Target · 3 × 6–8 · 85 kg')
})

test('failed finish preserves a recoverable draft and a retry queues one bound revision', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap } = openTraining({ save })
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Finish')
  const persisted = sampleSchema.parse(save.mock.lastCall?.[0])
  save.mockRejectedValueOnce(new Error('Quota exceeded'))

  await tap('Save & finish')

  screen.getByRole('alert')
  cleanup()
  const reopened = openTraining({ initial: persisted, save })
  screen.getByText('1 logged')
  await reopened.tap('Finish')
  await reopened.tap('Save & finish')
  screen.getByText('Lower A · Round 5')
  expect(sampleSchema.parse(save.mock.lastCall?.[0])).toMatchObject({
    draft: null,
    queue: ['base:r5:upper-a:1'],
    revisions: [
      {
        plan: { id: 'base:r5:upper-a' },
        status: 'partial',
        operation: { id: 'base:r5:upper-a:1' },
      },
    ],
  })
})

test('a unilateral decimal load retains its unit, basis, components and watch rest without increasing a bilateral target', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Edit set 1')
  await user.click(screen.getByText('Set options'))
  await user.selectOptions(screen.getByLabelText('Side'), 'Right')
  await user.selectOptions(screen.getByLabelText('Unit'), 'lb')
  await user.selectOptions(screen.getByLabelText('Load basis'), 'Per hand')
  const weight = screen.getByLabelText('Weight in lb')
  await user.clear(weight)
  await user.type(weight, '62.75')
  await user.type(screen.getByLabelText('Stack reading'), '60')
  await user.type(screen.getByLabelText('Added weight'), '2.75')
  await user.type(screen.getByLabelText('Measured rest in seconds'), '95')
  await tap('Save set')
  await tap('Log set 2')
  await tap('Log set 3')

  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')
  await tap('Why this load?')

  screen.getByText(/62.75 lb × 8 · Rest 1:35/)
  screen.getByText('Right · Per hand · 60 lb stack + 2.75 lb')
  screen.getByText('Volume · 502 lb · Per hand')
  screen.getByText('Volume · 800 kg · stack')
  screen.getByText('Hold · Different setups used. Only planned setups qualify.')
})

test('additional work and drops count toward volume while partials and rest-pause stay separate from prescribed reps', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Decrease reps')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Additional set')
  await tap('Increase kg')
  await user.type(screen.getByLabelText('Set note'), 'Straps')
  await user.click(screen.getByText('Set options'))
  await user.type(screen.getByLabelText('Extra partial reps'), '3')
  await user.selectOptions(screen.getByLabelText('Side'), 'Left')
  await user.type(screen.getByLabelText('Rest-pause reps'), '2')
  await tap('Log additional set')
  await tap('Drop on set 4')
  await tap('Log drop')
  await tap('Drop on set 4')
  await tap('Log drop')

  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')
  await tap('Why this load?')

  screen.getByText('Hold · Set 1 missed the target of 8 reps.')
  screen.getByText('4 working sets · 43 total reps')
  screen.getByText('Volume · 2020 kg')
  screen.getByText('Heaviest · 52.5 kg')
  screen.getByText('Straps')
  screen.getByText('Left · 3 lengthened partials')
  screen.getByText('Rest-pause · 2 reps')
  screen.getByText('Drop 2 · 37.5 kg × 6')
})

test('undo and edit keep zero reps distinct from skipped and missing targets', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Undo')
  await tap('Edit set 1')
  const reps = screen.getByLabelText('Reps')
  await user.clear(reps)
  await user.type(reps, '0')
  await tap('Save set')
  await tap('Skip set 2')

  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')

  screen.getByText(/50 kg × 0 · Tower 2/)
  screen.getByText('Set 2 · Skipped')
  screen.getByText('Set 3 · Not logged')
  screen.getByText('1 working set · 0 total reps')
})

test('session timer changes keep watch rest blank and attach measured time to the following set', async () => {
  const { tap, user } = openTraining()
  await tap('Settings')
  await user.selectOptions(screen.getByLabelText('Warm-ups'), 'Use plan')
  await user.selectOptions(screen.getByLabelText('Rest timer'), 'Off')
  await tap('Save defaults')
  await tap('Start workout')
  await tap('Skip warm-up')
  await tap('Log set 1')
  await tap('Rest · Off')
  await user.selectOptions(screen.getByLabelText('Rest timer'), 'Custom')
  await tap('Apply timer')
  await tap('Log set 2')
  screen.getByText('Rest · 90 seconds')
  await tap('End rest')
  await tap('Log set 3')

  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')

  screen.getByText(/50 kg × 8 · Rest 0:0[0-9] · Tower 2/)
  screen.getByText('Warm-up skipped')
})

test('asked warm-up and extended rest survive resume after the defaults change', async () => {
  const { tap, user } = openTraining()
  await tap('Settings')
  await user.selectOptions(screen.getByLabelText('Warm-ups'), 'Ask each time')
  await tap('Save defaults')
  await tap('Start workout')
  await tap('Include warm-ups')
  await tap('Log warm-up 1')
  await tap('Add 30 seconds')
  await tap('Resume later')

  await tap('Settings')
  await user.selectOptions(screen.getByLabelText('Warm-ups'), 'Off')
  await user.selectOptions(screen.getByLabelText('Rest timer'), 'Custom')
  await tap('Save defaults')
  await tap('Resume workout')

  screen.getByText('Warm-up 1 · 25 kg × 10')
  screen.getByText('Warm-up 2 · 40 kg × 5')
  screen.getByRole('timer', { name: 'Rest remaining' })
  screen.getByText('Rest · 120 seconds')
  await tap('Log warm-up 2')
  await tap('Log set 1')
  screen.getByText('1 logged')
})

test('finishing all three prescribed exercises shows a complete workout and their actual results', async () => {
  const { tap } = openTraining()
  await tap('Start workout')

  for (const lift of ['Lat Pulldown', 'Bench Press', 'Cable Row']) {
    if (lift !== 'Lat Pulldown') await tap(lift)

    await tap('Log set 1')
    await tap('Log set 2')
    await tap('Log set 3')
  }

  await tap('Finish')
  screen.getByText('85 kg × 8 / 8 / 8')
  screen.getByText('45 kg × 10 / 10 / 10')
  await tap('Save & finish')
  screen.getByText('Complete workout · Round 5')
  await tap('History')
  await tap('R5 · Upper A · Complete')
  screen.getByText('85 kg × 8 / 8 / 8')
})

test('four sessions over eight days resolve one round with earned Upper A targets and the original local dates', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  vi.setSystemTime(new Date(2027, 0, 1, 12))

  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Continue to Lower A')

  for (const [exercise, day] of [
    ['Squat', 3],
    ['Bench Press', 6],
    ['Deadlift', 8],
  ] as const) {
    vi.setSystemTime(new Date(2027, 0, day, 12))
    await tap('Start workout')
    screen.getByRole('heading', { name: exercise })
    await tap('Log set 1')
    await tap('Finish')
    await tap('Save & finish')
    await tap('Today')
  }

  screen.getByText('Base · Round 6 of 12')
  screen.getByText('3 × 6–8 · 52.5 kg')
  await tap('History')
  screen.getByRole('heading', { name: 'Base · Round 5' })
  screen.getByText('2027-01-01')
  screen.getByText('2027-01-08')
  await tap('R5 · Lower A · Partial')
  screen.getByText(
    `Base · Round 5 · 2027-01-03 · ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
  )
  screen.getByText('100 kg × 8')
})

test('four explicit skips resolve one round without changing the load or earning training credit', async () => {
  const { tap } = openTraining()

  for (const name of ['Upper A', 'Lower A', 'Upper B', 'Lower B']) {
    screen.getByRole('heading', { name })
    await tap('Skip workout')
    await tap('Confirm skip')
  }

  screen.getByText('Base · Round 6 of 12')
  screen.getByText('3 × 6–8 · 50 kg')
  await tap('History')
  screen.getByText('R5 · Upper A · Skipped')
  screen.getByText('R5 · Lower B · Skipped')
  await tap('Progress')
  screen.getByText('Finish Upper A to compare with Base R4.')
})
