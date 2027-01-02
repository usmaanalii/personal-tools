// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { sampleSchema, upper, type Sample } from './plan.ts'
import { openTraining, openPlanSetup } from '../test-utils/training.tsx'

afterEach(cleanup)

test('a configured prescription keeps its frozen targets and records the precise remaining IDs and actual setups in the saved draft', async () => {
  const save = vi
    .fn<(next: Sample) => Promise<void>>()
    .mockResolvedValue(undefined)

  const { tap, user } = openTraining({ save })
  await openPlanSetup(tap)
  await user.click(screen.getByRole('radio', { name: 'Close' }))
  await tap('Use setup')
  await tap('Today')
  await tap('Start workout')
  await tap('Log set 1')

  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')
  await tap('Continue')
  await tap('All remaining sets')
  await tap('Log set 2')
  const { draft } = sampleSchema.parse(save.mock.lastCall?.[0])

  expect(draft?.plan.lift.prescription).not.toBe(upper.lift.prescription)
  expect(draft?.plan.lift.targets.map((target) => target.kg)).toEqual([
    55, 55, 55,
  ])
  expect(draft?.switches).toMatchObject([
    {
      scope: 'All remaining sets',
      targets: ['pull-b', 'pull-c'],
      from: { station: 'central:2' },
      to: { station: 'central:1' },
    },
  ])
  expect(draft?.results).toMatchObject([
    { target: 'pull-a', equipment: { station: 'central:2' }, kg: 55 },
    { target: 'pull-b', equipment: { station: 'central:1' }, kg: 45 },
  ])
})

const weight = () =>
  screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Weight in kg' })
const setRow = (index: number) =>
  within(screen.getByRole('listitem', { name: `Set ${index}` }))

async function changeTower() {
  const controls = openTraining()
  const { tap } = controls
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Drop on set 1')
  await tap('Log drop')
  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')
  await tap('Continue')

  return controls
}

test('switching only set 2 logs 40 kg on Tower 1, keeps the first drop and restores Tower 2 at 50 kg', async () => {
  const { tap } = await changeTower()

  await tap('This set only')
  expect(weight().valueAsNumber).toBe(40)
  await tap('Log set 2')

  setRow(1).getByText('35 kg × 6')
  setRow(2).getByText(/Tower 1 · Wide neutral/)
  setRow(2).getByText('40 kg × 8')
  screen.getByText('Tower 2 · Wide neutral')
  screen.getByRole('button', { name: 'Log set 3' })
  expect(weight().valueAsNumber).toBe(50)
})

test('one set over a remaining-sets switch returns to Tower 1 at 40 kg for set 3', async () => {
  const { tap } = await changeTower()
  await tap('All remaining sets')

  await tap('Switch')
  await tap('Machine')
  await tap('Tower 2')
  await tap('Continue')
  await tap('This set only')
  await tap('Log set 2')

  setRow(2).getByText('50 kg × 8')
  setRow(3).getByText('40 kg × 6–8')
  screen.getByRole('button', { name: 'Log set 3' })
  expect(weight().valueAsNumber).toBe(40)
})

test('a separate two-set exercise keeps its own results in History and leaves the original set 2 open', async () => {
  const { user, tap } = await changeTower()
  await tap('Start a separate exercise')
  const count = screen.getByRole('spinbutton', { name: 'Sets' })
  await user.clear(count)
  await user.type(count, '2')
  const reps = screen.getByRole('spinbutton', { name: 'Reps per set' })
  await user.clear(reps)
  await user.type(reps, '10')

  await tap('Start separate exercise')
  screen.getByText('Work 1 of 2')
  await tap('Log set 1')
  await tap('Resume planned exercise')

  screen.getByRole('button', { name: 'Log set 2' })
  expect(weight().valueAsNumber).toBe(50)
  await tap('Finish')
  await tap('Save & finish')
  await tap('History')
  await tap(/R5 · Upper A/)
  await tap('Lat Pulldown')

  screen.getByText('Revision 1 · 50 kg × 8')
  screen.getByText(
    'Separate exercise · Tower 1 · Wide neutral · Multi-grip bar',
  )
  screen.getByText('40 kg × 10')
  await tap('Why this load?')
  screen.getByText('Hold · Set 2 was not logged.')
})

test('keeping the current setup restores Switch focus, pending reps, drop action and rest without changing tower', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Decrease reps')
  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')
  await tap('Continue')

  await tap('Keep current setup')

  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Switch' }),
  )
  expect(
    screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Reps' })
      .valueAsNumber,
  ).toBe(7)
  screen.getByRole('timer', { name: 'Rest remaining' })
  screen.getByText('Tower 2 · Wide neutral')
  screen.getByRole('button', { name: 'Drop on set 1' })
})

test('matching 50 kg on a different tower keeps the planned group at 50 and shows setup evidence without a rep gain', async () => {
  const { tap } = await changeTower()
  await tap('Setup')
  await tap('Increase kg')
  await tap('Increase kg')
  await tap('Continue')
  await tap('All remaining sets')
  await tap('Log set 2')
  await tap('Log set 3')

  await tap('Finish')
  screen.getByText('Different setups used')
  await tap('Save & finish')
  await tap('Lat Pulldown')

  screen.getByRole('button', {
    name: 'Set 2',
    description: /Tower 1 · Wide neutral/,
  })
  await tap('View progress')
  screen.getByText('Set 2 · Tower 1 · Wide neutral · Multi-grip bar')
  expect(screen.queryByText(/prescribed reps/)).toBeNull()

  await tap('Next workout')

  screen.getByText(/Hold · Different setups used/)
  const next = within(screen.getByRole('list', { name: 'Next working sets' }))
  next.getByText('50 kg')
  expect(next.queryByText('No change')).toBeNull()
  screen.getByText('3 sets × 6–8 reps')
})

test('Plan recovers earned wide 52.5 after close neutral holds 55, even with an edited seat cue', async () => {
  const { user, tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await openPlanSetup(tap)

  await user.click(screen.getByRole('radio', { name: 'Close' }))
  screen.getByText('Last time · 55 kg × 8 / 8 / 7')
  expect(workKg().valueAsNumber).toBe(55)
  await user.type(screen.getByLabelText('Setup cue'), 'Seat 4')
  await tap('Use setup')
  screen.getByText('Tower 2 · Close neutral')
  screen.getByText('3 × 6–8 · 55 kg')
  screen.getByText('Seat 4')
  await tap('Setup')
  await user.click(screen.getByRole('radio', { name: 'Wide' }))

  screen.getByText('Last time · 50 kg × 8 / 8 / 8')
  expect(workKg().valueAsNumber).toBe(52.5)
})

function workKg() {
  return screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Work kg' })
}

test('a new palm direction needs a starting load and carries its label and manual load through Start without borrowing R4', async () => {
  const { tap, user } = openTraining()
  await openPlanSetup(tap)

  await user.click(screen.getByRole('radio', { name: 'Overhand' }))
  expect(workKg().value).toBe('')
  await tap('Use setup')
  screen.getByText('Enter a starting load')
  await user.type(workKg(), '45')
  await tap('Use setup')
  await tap('Today')
  await tap('Start workout')

  screen.getByText('Tower 2 · Wide overhand')
  expect(weight().valueAsNumber).toBe(45)
  expect(screen.queryByText(/Last time/)).toBeNull()
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Progress')
  screen.getByText('One comparable workout')
  expect(screen.queryByText('Base R4')).toBeNull()
})

test('attachment changes limit compatible grips, restore their own loads and identify the actual handle in History', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')

  await tap('Switch')
  await tap('Attachment')
  await tap('Lat bar')
  expect(screen.queryByRole('radio', { name: 'Neutral' })).toBeNull()
  expect(workKg().valueAsNumber).toBe(42.5)
  await tap('Attachment')
  await tap('Parallel handle')
  screen.getByText('Close neutral')
  expect(workKg().valueAsNumber).toBe(52.5)
  await tap('Continue')
  await tap('All remaining sets')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')

  screen.getByRole('button', { name: 'Set 1', description: /Multi-grip bar/ })
  screen.getByRole('button', {
    name: 'Set 2',
    description: /Close neutral · Parallel handle/,
  })
  screen.getByRole('button', {
    name: 'Set 3',
    description: /52.5 kg × 8.*Parallel handle/,
  })
  await tap('Why this load?')
  screen.getByText(/Hold · Different setups used/)
})

test('History keeps an unresolved sample import browsable under its original label without supplying planned loads', async () => {
  const { tap } = openTraining()
  await tap('History')

  await tap('Lat Pulldown (single)')

  screen.getByText('Setup unknown')
  screen.getByText(/Grip, machine and load basis unconfirmed/)
  screen.getByText('70 kg × 8')
  await tap('Today')
  await tap('Start workout')
  expect(weight().valueAsNumber).toBe(50)
})

test('back leaves a pending change untouched and continuing an unchanged setup returns to Switch without a scope prompt', async () => {
  const { tap } = await changeTower()
  await tap('Start a separate exercise')
  await tap('Change setup')
  await tap('Setup')
  await tap('Lat Pulldown')
  await tap('Switch')
  await tap('Attachment')
  await tap('Setup')

  await tap('Continue')

  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Switch' }),
  )
  expect(weight().valueAsNumber).toBe(50)
  screen.getByRole('button', { name: 'Log set 2' })
})

test('returning to a setup during logging restores its chosen load and focus without copying a cue across machines', async () => {
  const { tap, user } = openTraining()
  await openPlanSetup(tap)
  await user.type(screen.getByLabelText('Setup cue'), 'Seat 4')
  await tap('Use setup')
  await tap('Today')
  await tap('Start workout')
  screen.getByText('Seat 4')
  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')
  await tap('Increase kg')
  await tap('Continue')
  await tap('This set only')
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Log set 1' }),
  )
  expect(screen.queryByText('Seat 4')).toBeNull()
  await tap('Log set 1')
  screen.getByText('Seat 4')

  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')

  expect(workKg().valueAsNumber).toBe(45)
})

test('resuming the separate exercise reopens its next set and review keeps its drop and actual setups separate', async () => {
  const { tap, user } = await changeTower()
  await tap('Start a separate exercise')
  await tap('Start separate exercise')
  await tap('Log set 1')
  await tap('Drop on set 1')
  await tap('Log drop')
  await tap('Resume planned exercise')

  await tap('Resume separate exercise 1')
  screen.getByRole('button', { name: 'Log set 2' })
  await tap('Switch')
  await user.click(screen.getByRole('radio', { name: 'Close' }))
  await tap('Continue')
  await tap('All remaining sets')
  await tap('Log set 2')
  await tap('Finish')

  screen.getByText(
    'Separate exercise · Tower 1 · Wide neutral · Multi-grip bar',
  )
  screen.getByText('40 kg × 8 / 45 kg × 8')
  await tap('Save & finish')
  await tap('Lat Pulldown')
  screen.getByText('Drop 1 · 30 kg × 6')
  screen.getByText(/Tower 1 · Close neutral · Multi-grip bar/)
  screen.getByText('Revision 1 · 50 kg × 8')
})

test('switching back to a saved custom grip restores its starting load and cue after a different Plan selection', async () => {
  const { tap, user } = openTraining()
  await openPlanSetup(tap)
  await user.click(screen.getByRole('radio', { name: 'Underhand' }))
  await user.type(workKg(), '35')
  await user.type(screen.getByLabelText('Setup cue'), 'Pad 2')
  await tap('Use setup')
  await tap('Setup')
  await user.click(screen.getByRole('radio', { name: 'Neutral' }))
  await tap('Use setup')
  await tap('Today')
  await tap('Start workout')

  await tap('Switch')
  await user.click(screen.getByRole('radio', { name: 'Underhand' }))
  expect(workKg().valueAsNumber).toBe(35)
  await tap('Continue')
  await tap('This set only')

  screen.getByText('Pad 2')
  expect(weight().valueAsNumber).toBe(35)
})

test('machine and grip choices show their own recorded loads, including Cable 4 at West Gym', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Switch')

  await user.click(screen.getByRole('radio', { name: 'Medium' }))
  expect(workKg().valueAsNumber).toBe(47.5)
  await user.click(screen.getByRole('radio', { name: 'Close' }))
  await user.click(screen.getByRole('radio', { name: 'Underhand' }))
  expect(workKg().valueAsNumber).toBe(45)
  await user.click(screen.getByRole('radio', { name: 'Wide' }))
  await user.click(screen.getByRole('radio', { name: 'Neutral' }))
  await tap('Machine')
  await tap('Cable 4')

  screen.getByText('West Gym')
  screen.getByText('Last time · 37.5 kg × 8 / 7 / 6')
  expect(workKg().valueAsNumber).toBe(37.5)
})

test('a new Plan grip updates the upcoming target while History keeps the original prescription', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Finish')
  await tap('Save & finish')
  await openPlanSetup(tap)
  await user.click(screen.getByRole('radio', { name: 'Close' }))
  await tap('Use setup')
  await tap('Today')

  screen.getByRole('button', {
    name: 'Next Upper A',
    description: /Close neutral.*55 kg/,
  })
  await tap('Next Upper A')
  screen.getByText('Resume 55 kg')
  await tap('Cancel')
  await tap('History')
  await tap(/R5 · Upper A/)
  await tap('Lat Pulldown')
  screen.getByText('Tower 2 · Wide neutral · Multi-grip bar')
  screen.getByText('Revision 1 · 50 kg × 8')
})

test('the last switched set keeps its tower on screen and in the correction editor with five-kilo steps', async () => {
  const { tap } = await changeTower()
  await tap('All remaining sets')
  await tap('Log set 2')
  await tap('Log set 3')

  screen.getByText('Tower 1 · Wide neutral')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')
  await tap('Set 3')
  await tap('Decrease kg')

  expect(weight().valueAsNumber).toBe(35)
  screen.getByText('Tower 1 · Wide neutral · Multi-grip bar')
})

test('an explicit starting load saved after earning an increase survives reopening Plan and matches Today', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await openPlanSetup(tap)
  await tap('Decrease kg')

  await tap('Use setup')
  await tap('Setup')

  expect(workKg().valueAsNumber).toBe(50)
  await tap('Lat Pulldown')
  await tap('Today')
  screen.getByRole('button', { name: 'Next Upper A', description: /50 kg$/ })
})
