// @vitest-environment jsdom
import { screen, cleanup, within } from '@testing-library/react'
import { test, afterEach, expect } from 'vitest'
import { openTraining, openPlanSetup } from '../test-utils/training.tsx'

afterEach(cleanup)

test('after 8/8/7 Progress groups the two increases, holds set 3 and explains the independent rule', async () => {
  const { tap, user } = openTraining()
  await tap('Lat Pulldown')
  await tap('Progression')
  await user.selectOptions(
    screen.getByLabelText('Progress sets'),
    'Independently',
  )
  await tap('Done')
  await tap('Today')
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Decrease reps')
  await tap('Log set 3')

  await tap('Finish')
  await tap('Save & finish')

  screen.getByText('52.5 / 52.5 / 50 kg')
  await tap('Progress')

  await tap('Next workout')

  const list = screen.getByRole('list', { name: 'Next working sets' })
  const [raised, held] = within(list).getAllByRole('listitem')

  if (!raised || !held) throw new Error('Expected two groups of sets')

  within(raised).getByText('Sets 1–2')
  within(raised).getByText('52.5 kg')
  within(raised).getByText('Up 2.5 kg')
  within(held).getByText('Set 3')
  within(held).getByText('50 kg')
  within(held).getByText('No change')
  screen.getByText('Aim for 6–8 reps per set.')

  await tap('Why these weights?')

  screen.getByText('Double progression · Independently · v2')
})

test('lifting heavier requires a decision and progressing from the result preserves actuals', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Increase kg')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')

  await tap('Progress from my result')
  await tap('Save & finish')

  screen.getByText('55 / 52.5 / 52.5 kg')
  screen.getByText('52.5 kg × 8 / 50 kg × 8 / 50 kg × 8')
})

test('Progress compares all three choices with the logged 55 kg and explains the held weight', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  for (const n of [1, 2, 3]) {
    await tap('Increase kg')
    await tap('Increase kg')
    await tap(`Log set ${n}`)
  }
  await tap('Finish')

  await tap('Continue planned progression')
  await tap('Keep the weight I used')
  await user.type(screen.getByLabelText('Custom kg'), '60')
  await tap('Choose another weight')
  await tap('Save & finish')
  await tap('Progress')
  await tap('Next workout')

  const table = within(screen.getByRole('table', { name: 'Next working sets' }))
  table.getByRole('row', { name: 'Set Last Next' })
  table.getByRole('row', { name: '1 55 kg Down 2.5 kg 52.5 kg' })
  table.getByRole('row', { name: '2 55 kg No change 55 kg' })
  table.getByRole('row', { name: '3 55 kg Up 5 kg 60 kg' })

  await tap('Why these weights?')

  screen.getByText('Set 2 · Keep the weight I used')
})

test('applying keep to all heavier sets keeps each actual load', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Increase kg')
  await tap('Log set 1')
  await tap('Increase kg')
  await tap('Increase kg')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')

  await tap('All heavier sets')
  await tap('Keep the weight I used')
  await tap('Save & finish')

  screen.getByText('52.5 / 55 / 52.5 kg')
})

test('Tower 1 requires confirmation at 42.5 and records the stack and occasional plate separately', async () => {
  const { tap } = openTraining()
  await openPlanSetup(tap)
  await tap('Machine')
  await tap('Tower 1')
  await tap('Use setup')
  await tap('Today')
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')

  screen.getByRole('button', { name: '40 kg' })
  screen.getByRole('button', { name: '45 kg' })
  expect(screen.queryByRole('button', { name: 'Save & finish' })).toBeNull()
  await tap('Use 42.5 kg')
  await tap('Save & finish')
  await tap('Progress')
  await tap('Next workout')
  await tap('Why this weight?')

  screen.getByText('40 kg stack + 2.5 kg plate')
})

test('a cancelled replacement retains 85 once and resumes 87.5 after 8/8/7', async () => {
  const { tap, user } = openTraining()
  await openPlanSetup(tap)
  const kg = screen.getByLabelText('Work kg')
  await user.clear(kg)
  await user.type(kg, '87.5')
  await tap('Use setup')
  await tap('Today')
  await tap('Adjust once')
  await tap('Decrease kg')
  await tap('Resume 87.5 kg')
  await tap('Save adjustment')
  await tap('Adjust once')
  await tap('Cancel')

  await tap('Start workout')

  expect(screen.getAllByText('85 kg × 6–8')).toHaveLength(3)
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Decrease reps')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  screen.getByText('87.5 kg')
})

test('Cable 4 previews the next stack position at 30 and requires confirmation when adjusting into a gap', async () => {
  const { tap, user } = openTraining()
  await openPlanSetup(tap)
  await tap('Machine')
  await tap('Cable 4')
  const kg = screen.getByLabelText('Work kg')
  await user.clear(kg)
  await user.type(kg, '30')
  await tap('Use setup')
  await tap('Progression')
  await user.selectOptions(screen.getByLabelText('Increment'), 'Equipment step')

  screen.getByText(/move to 37.5 kg/)
  await tap('Done')
  await tap('Today')
  await tap('Adjust once')
  await tap('Increase kg')
  await tap('Resume 30 kg')
  await tap('Save adjustment')

  screen.getByText(/Calculated · 32.5 kg/)
  await tap('37.5 kg')
  await tap('Start workout')
  expect(screen.getAllByText('37.5 kg × 6–8')).toHaveLength(3)
})

test('an upward correction asks again before replacing the prior recommendation', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Lat Pulldown')
  await tap('Set 1')
  await tap('Increase kg')
  await tap('Save & recalculate')

  await tap('Progress from my result')
  await tap('Confirm targets')

  screen.getByText('55 / 52.5 / 52.5 kg')
  await tap('Earlier versions')
  screen.getByText('Revision 1 · 50 kg × 8 / 8 / 8')
})

test('a used adjustment is consumed, with its reason preserved in Progress instead of a stale warning', async () => {
  const { tap, user } = openTraining()
  await tap('Adjust once')
  await tap('Decrease kg')
  await user.type(screen.getByLabelText('Reason (optional)'), 'Short session')
  await tap('Recalculate from this workout')
  await tap('Save adjustment')
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')

  await tap('Today')

  expect(screen.queryByText(/Review your/)).toBeNull()
  await tap('Progress')
  await tap('Next workout')
  await tap('Why this weight?')

  screen.getByText('Adjusted once · 50 → 47.5 kg · Short session')
})

test('linear progression with no minimum advances after three completed sets including 3 reps', async () => {
  const { tap, user } = openTraining()
  await tap('Lat Pulldown')
  await tap('Progression')
  await user.selectOptions(screen.getByLabelText('Method'), 'Linear')
  await user.click(screen.getByLabelText('Require minimum reps'))
  await tap('Done')
  await tap('Today')
  await tap('Start workout')
  const reps = screen.getByLabelText('Reps')
  await user.clear(reps)
  await user.type(reps, '3')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')

  await tap('Finish')
  await tap('Save & finish')

  screen.getByText('52.5 kg')
})

test('a changed rule blocks starting with a stale adjustment until the user reviews or discards it', async () => {
  const { tap, user } = openTraining()
  await tap('Adjust once')
  await tap('Decrease kg')
  await tap('Resume 50 kg')
  await tap('Save adjustment')
  await tap('Lat Pulldown')
  await tap('Progression')
  await user.selectOptions(screen.getByLabelText('Method'), 'Fixed')
  await tap('Done')
  await tap('Today')

  expect(
    screen
      .getByRole('button', { name: 'Start workout' })
      .hasAttribute('disabled'),
  ).toBe(true)
  await tap('Discard adjustment')
  await tap('Start workout')
  expect(screen.getAllByText('50 kg × 6–8')).toHaveLength(3)
})

test('unavailable starting loads require a supported Cable 4 selection before saving', async () => {
  const { tap } = openTraining()
  await openPlanSetup(tap)
  await tap('Machine')
  await tap('Cable 4')
  await tap('Decrease kg')
  await tap('Use setup')

  await tap('30 kg')
  await tap('Today')
  await tap('Start workout')

  expect(screen.getAllByText('30 kg × 6–8')).toHaveLength(3)
})

test('occasional plates can be entered before training and confirmed without rounding up to the next pin', async () => {
  const { tap, user } = openTraining()
  await openPlanSetup(tap)
  await tap('Machine')
  await tap('Tower 1')
  await tap('Use setup')
  await tap('Today')
  await tap('Adjust once')
  const kg = screen.getByLabelText('Weight in kg')
  await user.clear(kg)
  await user.type(kg, '42.5')
  await tap('Resume 40 kg')
  await tap('Save adjustment')

  await tap('Use 42.5 kg')
  await tap('Start workout')
  await tap('Log set 1')

  screen.getByText('42.5 kg × 8')
})

test('equipment steps stay visible in Plan when a later cycle default is masked by a block override', async () => {
  const { tap, user } = openTraining()
  await tap('Lat Pulldown')
  await tap('Progression')
  await user.selectOptions(screen.getByLabelText('Increment'), 'Equipment step')
  await tap('Done')
  await tap('Progression')
  await user.selectOptions(screen.getByLabelText('Rule scope'), 'Cycle default')
  await user.selectOptions(screen.getByLabelText('Method'), 'Fixed')

  await tap('Done')

  screen.getByText('Double progression · Together · v2')
  screen.getByText('At 8 reps on all sets, use the next equipment position.')
})

test('a split suggestion keeps its per-set loads on Plan and Adjust once', async () => {
  const { tap, user } = openTraining()
  await tap('Lat Pulldown')
  await tap('Progression')
  await user.selectOptions(
    screen.getByLabelText('Progress sets'),
    'Independently',
  )
  await tap('Done')
  await tap('Today')
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Decrease reps')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')

  await tap('Plan')
  await tap('Base')
  await tap('Upper A')

  screen.getByText('3 × 6–8 · 52.5 / 52.5 / 50 kg')
  await tap('Today')
  await tap('Next Upper A')
  screen.getByText('Resume 52.5 / 52.5 / 50 kg')
})
