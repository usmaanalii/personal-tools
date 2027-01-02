// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { openTraining } from '../test-utils/training.tsx'
import {
  sampleSchema,
  type Sample,
  buildRevision,
  startWorkout,
  upper,
} from './plan.ts'
import { buildLift } from './rounds.ts'

afterEach(cleanup)

test('Freestyle opens the next draft and shows the original workout and setup when confirming a trial', async () => {
  const bench = benchFinish(4, 6, 8, 85, [8, 8, 8])
  const initial = sampleSchema.parse({ ...betweenBlocks(), revisions: [bench] })
  const { tap, user } = openTraining({ initial })
  await tap('Start freestyle')
  await tap('Add exercise')
  await user.type(screen.getByLabelText('Exercise'), 'Bench Press')
  await user.selectOptions(screen.getByLabelText('Station'), 'Rack')
  await user.type(screen.getByLabelText('Weight (kg)'), '75')
  await user.type(screen.getByLabelText('Reps'), '8')
  await tap('Log trial')
  await tap('Save freestyle')

  await tap('Add next block')
  await tap('Save draft')
  await tap('Today')
  await tap('Strength · Draft')
  await tap('Review Bench Press · 75 kg × 8')
  await user.selectOptions(screen.getByLabelText('Destination'), 'Upper A')
  await tap('Replace Bench Press')

  screen.getByText('Base · Upper A · Rack')
  screen.getByText('6–8 · 85 kg × 8 / 8 / 8')
  screen.getByText('Upper A · Trial · 75 kg × 8')
})

test('editing an active split leaves block-start reductions out of the next round', async () => {
  const { tap, user } = openTraining({ initial: betweenBlocks() })
  await tap('Plan')
  await tap('Copy to new block')
  await tap('Remove Upper A')
  await tap('Remove Upper B')
  await tap('Remove Lower B')
  await user.type(screen.getByLabelText('Reduction (%)'), '10')
  await tap('Save draft')
  await tap('Start Strength')

  await tap('Plan')
  await tap('Edit split')

  expect(screen.queryByLabelText('Reduction (%)')).toBeNull()
  await tap('Lower A')
  await tap('Squat')
  expect(screen.getByLabelText('Starting weight (kg)')).toHaveProperty(
    'value',
    '90',
  )
  expect(screen.queryByLabelText('Continue previous role')).toBeNull()
})

test('a new prescription keeps the individually confirmed load despite the block percentage', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ save })
  await tap('Plan')
  await tap('Copy to new block')
  await user.type(screen.getByLabelText('Reduction (%)'), '10')
  await tap('Upper A')
  await tap('Bench Press')

  const maximum = screen.getByLabelText('Maximum reps')
  await user.clear(maximum)
  await user.type(maximum, '12')
  await user.type(screen.getByLabelText('Starting weight (kg)'), '70')
  await tap('Confirm start')
  await tap('Save draft')

  const lift = sampleSchema.parse(save.mock.lastCall?.[0]).next?.days[0]
    ?.lifts[1]
  expect(lift?.targets.map((row) => row.kg)).toEqual([70, 70, 70])
  expect(lift?.start).toBeUndefined()
})

test('adding and moving a cable exercise to the front retains its selected grip and confirmed scheme in the logger', async () => {
  const { tap, user } = openTraining({ initial: betweenBlocks() })
  await tap('Plan')
  await tap('Copy to new block')
  await tap('Upper A')

  await tap('Add exercise')
  await user.type(screen.getByLabelText('Exercise'), 'Cable curl')
  await user.selectOptions(screen.getByLabelText('Station'), 'Tower 1')
  await user.selectOptions(screen.getByLabelText('Attachment'), 'Lat bar')
  await user.selectOptions(screen.getByLabelText('Grip width'), 'Medium')
  await user.selectOptions(screen.getByLabelText('Palms'), 'Underhand')
  await user.type(screen.getByLabelText('Weight (kg)'), '20')
  await tap('Add exercise')
  await tap('Move Cable curl up')
  await tap('Move Cable curl up')
  await tap('Move Cable curl up')
  await tap('Cable curl')
  const sets = screen.getByLabelText('Working sets')
  await user.clear(sets)
  await user.type(sets, '2')
  await tap('Confirm start')
  await tap('Save draft')
  await tap('Start Strength')
  await tap('Start workout')

  screen.getByRole('heading', { name: 'Cable curl' })
  screen.getByText('Tower 1 · Medium underhand')
  screen.getByText('Lat bar')
  screen.getByText('Work 1 of 2')
})

test('an unavailable reduced load blocks starting until an equipment choice is confirmed', async () => {
  const { tap, user } = openTraining({ initial: betweenBlocks() })
  await tap('Plan')
  await tap('Copy to new block')
  await tap('Remove Upper A')
  await tap('Remove Upper B')
  await tap('Remove Lower A')
  await user.type(screen.getByLabelText('Reduction (%)'), '10')
  await tap('Save draft')

  expect(screen.getByRole('button', { name: 'Start Strength' })).toHaveProperty(
    'disabled',
    true,
  )
  screen.getByText('Choose a starting weight for Lower B · Deadlift.')
  await tap('Strength · Draft')
  await tap('Lower B')
  await tap('Deadlift')
  await tap('97.5 kg')
  await tap('Confirm start')
  await tap('Save draft')
  await tap('Start Strength')

  screen.getByText('3 × 6–8 · 97.5 kg')
})

test('a block reduction reaches every copied workout and reopening keeps individual confirmations', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ save })
  await tap('Plan')
  await tap('Copy to new block')
  await tap('Remove Upper A')
  await tap('Remove Upper B')
  await user.type(screen.getByLabelText('Reduction (%)'), '25')

  await tap('Lower B')
  await tap('Deadlift')
  const weight = screen.getByLabelText('Starting weight (kg)')
  await user.clear(weight)
  await user.type(weight, '80')
  await tap('Confirm start')
  await tap('Save draft')

  const saved = sampleSchema.parse(save.mock.lastCall?.[0])
  expect(saved.next?.days.map((day) => day.lifts[0]?.targets[0]?.kg)).toEqual([
    75, 80,
  ])
  await tap('Strength · Draft')
  await tap('Lower B')
  await tap('Deadlift')
  expect(screen.getByLabelText('Starting weight (kg)')).toHaveProperty(
    'value',
    '80',
  )
})

test('Strength round two uses earned loads and compares a continued role to Base while History keeps both blocks separate', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Plan')
  await tap('Finish Base')
  await tap('Finish & enter freestyle')
  await tap('Plan')
  await tap('Copy to new block')
  await tap('Remove Lower A')
  await tap('Remove Upper B')
  await tap('Remove Lower B')
  await tap('Upper A')
  await tap('Lat Pulldown')
  await user.click(screen.getByLabelText('Continue previous role'))
  await tap('Confirm start')
  await tap('Save draft')
  await tap('Start Strength')

  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Today')

  screen.getByText('Strength · Round 2 of 8')
  screen.getByText('3 × 6–8 · 52.5 kg')
  await tap('Progress')
  screen.getByText('Base R5')
  screen.getByText('Strength R1')
  await tap('History')
  screen.getByRole('heading', { name: 'Strength · Round 1' })
  screen.getByRole('heading', { name: 'Base · Round 5' })
  await tap('R1 · Upper A · Partial')
  screen.getByText(/Strength · Round 1 ·/)
})

test('a fifth workout accepts a manual lift and requires a new start on a different station', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ save })
  await tap('Plan')
  await tap('Copy to new block')

  await tap('Add workout')
  await user.type(screen.getByLabelText('Workout name'), 'Pull')
  await user.type(screen.getByLabelText('Exercise'), 'Curl')
  await user.selectOptions(screen.getByLabelText('Station'), 'Tower 1')
  await user.type(screen.getByLabelText('Weight (kg)'), '20')
  await tap('Add to split')
  await tap('Curl')
  await user.selectOptions(screen.getByLabelText('Station'), 'Tower 2')
  const weight = screen.getByLabelText('Starting weight (kg)')
  expect(weight).toHaveProperty('value', '')
  await user.type(weight, '22.5')
  await tap('Confirm start')
  await tap('Save draft')

  const block = sampleSchema.parse(save.mock.lastCall?.[0]).next
  expect(block?.days).toHaveLength(5)
  expect(block?.days.at(-1)).toMatchObject({
    name: 'Pull',
    lifts: [{ name: 'Curl', equipment: { station: 'central:2' } }],
  })
  expect(block?.days.at(-1)?.lifts[0]?.targets.map((row) => row.kg)).toEqual([
    22.5, 22.5, 22.5,
  ])
})

test('replacing a draft exercise links the 75 kg trial to the chosen workout and rule without changing its source', async () => {
  const bench = benchFinish(4, 6, 8, 85, [8, 8, 8])
  const trial = {
    id: 'trial',
    name: 'Bench Press',
    kg: 75,
    reps: 9,
    equipment: { ...bench.plan.lift.equipment, role: 'trial' },
  }
  const session = {
    id: 'free',
    started: 1,
    finished: 2,
    after: 'base',
    date: '2027-01-02',
    zone: 'UTC',
    trials: [trial],
  }
  const initial = sampleSchema.parse({
    ...betweenBlocks(),
    sessions: [session],
    revisions: [bench],
  })
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ initial, save })

  await tap('Plan')
  await tap('Copy to new block')
  await tap('Review Bench Press · 75 kg × 9')
  screen.getByText('6–8 · 85 kg × 8 / 8 / 8')
  await user.selectOptions(screen.getByLabelText('Destination'), 'Lower A')
  await tap('Replace Squat')
  screen.getByText('Lower A · Trial · 75 kg × 9')
  await user.selectOptions(screen.getByLabelText('Progression rule'), 'Fixed')
  const weight = screen.getByLabelText('Starting weight (kg)')
  await user.clear(weight)
  await user.type(weight, '72.5')
  await tap('Confirm start')
  await tap('Save draft')

  const saved = sampleSchema.parse(save.mock.lastCall?.[0])
  expect(saved.sessions).toEqual(initial.sessions)
  expect(saved.next?.days[1]?.lifts).toMatchObject([
    { name: 'Bench Press', trialId: 'trial', rule: { method: 'Fixed' } },
  ])
  expect(saved.next?.days[1]?.lifts[0]?.targets.map((row) => row.kg)).toEqual([
    72.5, 72.5, 72.5,
  ])
})

function benchFinish(
  round: number,
  min: number,
  max: number,
  kg: number,
  reps: number[],
) {
  const lift = { ...buildLift('upper-a:press', 'Bench Press', kg, max), min }
  const draft = startWorkout({
    ...upper,
    lift,
    id: `base:r${round}:upper-a`,
    round,
    remaining: [],
  })
  const results = lift.targets.map((target, index) => ({
    target: target.id,
    kg,
    reps: reps[index] ?? 0,
    equipment: lift.equipment,
    drops: [],
    at: index,
  }))

  return buildRevision({ ...draft, results })
}

test('a next-round reorder preserves the open split and matches Bench by prescription before requiring a fresh start', async () => {
  const revisions = [
    benchFinish(3, 10, 12, 72.5, [12, 11, 10]),
    benchFinish(4, 6, 8, 85, [10, 10, 10]),
  ]
  const initial = sampleSchema.parse({ draft: null, revisions })
  const { tap, user } = openTraining({ initial })

  await tap('Plan')
  await tap('Edit split')
  await tap('Move up · Lower A')
  await tap('Upper A')
  await tap('Bench Press')
  for (const [label, value] of [
    ['Maximum reps', '12'],
    ['Minimum reps', '10'],
  ] as const) {
    await user.clear(screen.getByLabelText(label))
    await user.type(screen.getByLabelText(label), value)
  }
  screen.getByText('10–12 · 72.5 kg × 12 / 11 / 10')
  expect(screen.queryByText(/85 kg × 10/)).toBeNull()
  const weight = screen.getByLabelText('Starting weight (kg)')
  expect(weight).toHaveProperty('value', '')
  await user.type(weight, '70')
  await tap('Confirm start')
  await tap('Apply from round 6')
  await tap('Today')

  for (const name of ['Upper A', 'Lower A', 'Upper B', 'Lower B', 'Lower A']) {
    screen.getByRole('heading', { name })
    await tap('Skip workout')
    await tap('Confirm skip')
  }
  screen.getByText('Base · Round 6 of 12')
  screen.getByText('3 × 10–12 · 70 kg')
  await tap('Start workout')
  await tap('Bench Press')
  expect(screen.getAllByText('70 kg × 10–12')).toHaveLength(3)
})

test('continuing Bench keeps the 85 kg finish, earned target, block reduction and equipment choice separate', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ save })
  await tap('Start workout')
  await tap('Bench Press')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')

  await tap('Plan')
  await tap('Copy to new block')
  await user.type(screen.getByLabelText('Reduction (%)'), '10')
  await tap('Upper A')
  await tap('Bench Press')
  await user.click(screen.getByLabelText('Continue previous role'))
  screen.getByText('Previous finish · 85 kg × 8 / 8 / 8')
  screen.getByText('Earned 87.5 kg · 10% off · 78.75 kg')
  await tap('77.5 kg')
  await tap('Confirm start')
  await tap('Save draft')

  const bench = sampleSchema.parse(save.mock.lastCall?.[0]).next?.days[0]
    ?.lifts[1]
  expect(bench).toMatchObject({
    equipment: { role: 'upper-a:press', station: 'rack' },
    start: { earned: 87.5, reduction: 10, calculated: 78.75, confirmed: 77.5 },
  })
  expect(bench?.targets.map((row) => row.kg)).toEqual([77.5, 77.5, 77.5])
})

test('cancelling a split edit preserves Base, then a saved three-workout copy starts explicitly at round one with separate roles', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ save })

  await tap('Plan')
  await tap('Copy to new block')
  await tap('Remove Lower B')
  await tap('Cancel edit')
  await tap('Today')
  screen.getByText('Workout 1 of 4')
  await tap('Plan')
  await tap('Copy to new block')
  await tap('Remove Lower B')
  await tap('Move up · Lower A')
  const target = screen.getByLabelText('Target rounds')
  await user.clear(target)
  await user.type(target, '7')
  await tap('Save draft')
  await tap('Finish Base')
  await tap('Finish & enter freestyle')
  screen.getByRole('heading', { name: 'Freestyle' })
  await tap('Plan')
  await tap('Start Strength')
  screen.getByText('Strength · Round 1 of 7')
  screen.getByRole('heading', { name: 'Lower A' })
  screen.getByText('Workout 1 of 3')
  await tap('Skip workout')
  await tap('Confirm skip')
  await tap('Start workout')

  const { draft } = sampleSchema.parse(save.mock.lastCall?.[0])
  expect(draft?.plan.name).toBe('Upper A')
  expect(draft?.plan.lift.equipment.role).not.toBe('upper-a:pull')
  expect(draft?.extras.map((row) => row.name)).toEqual([
    'Bench Press',
    'Cable Row',
  ])
})

function betweenBlocks() {
  return sampleSchema.parse({
    draft: null,
    closed: [{ id: 'base', name: 'Base', round: 13, at: 1 }],
  })
}

test('three freestyle sessions start empty and preserve only manual trials in History outside Progress', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap, user } = openTraining({ initial: betweenBlocks(), save })

  for (const reps of ['8', '7', '6']) {
    await tap('Start freestyle')
    expect(screen.queryByText(/Bench Press/)).toBeNull()
    await tap('Add exercise')
    await user.type(screen.getByLabelText('Exercise'), 'Bench Press')
    await user.selectOptions(screen.getByLabelText('Station'), 'Rack')
    await user.type(screen.getByLabelText('Weight (kg)'), '75')
    await user.type(screen.getByLabelText('Reps'), reps)
    await tap('Log trial')
    await tap('Save freestyle')
  }

  cleanup()
  const restored = sampleSchema.parse(save.mock.lastCall?.[0])
  const reopened = openTraining({ initial: restored })
  await reopened.tap('History')

  screen.getByText('Bench Press · Rack · 75 kg × 8')
  screen.getByText('Bench Press · Rack · 75 kg × 7')
  screen.getByText('Bench Press · Rack · 75 kg × 6')
  expect(restored.revisions).toEqual([])
  await reopened.tap('Progress')
  expect(screen.queryByText(/Bench Press/)).toBeNull()
})

test('Base stays active at 13 of 12 until confirmed finished and reopens in Freestyle', async () => {
  const skips = Array.from({ length: 32 }, (_, index) => {
    const round = 5 + Math.floor(index / 4)
    const name = ['Upper A', 'Lower A', 'Upper B', 'Lower B'][index % 4] ?? ''

    return {
      id: `base:r${round}:${name.toLowerCase().replace(' ', '-')}`,
      round,
      name,
      date: '2027-01-03',
      zone: 'UTC',
      at: index,
    }
  })

  const initial = sampleSchema.parse({ draft: null, skips })
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)
  const { tap } = openTraining({ initial, save })

  screen.getByText('Base · Round 13 of 12')
  screen.getByRole('button', { name: 'Start workout' })
  await tap('Plan')
  await tap('Finish Base')
  await tap('Finish & enter freestyle')
  cleanup()
  openTraining({ initial: sampleSchema.parse(save.mock.lastCall?.[0]) })

  screen.getByRole('heading', { name: 'Freestyle' })
  expect(screen.queryByRole('button', { name: 'Skip workout' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull()
})
