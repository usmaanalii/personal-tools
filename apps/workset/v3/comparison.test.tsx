// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, test, expect } from 'vitest'
import { openTraining, openPlanSetup } from '../test-utils/training.tsx'
import { buildRevision, sampleSchema, startWorkout, upper } from './plan.ts'

afterEach(cleanup)

test('equal working sets still distinguish the device drop from the synced result in History', async () => {
  const draft = startWorkout(upper)
  const set = {
    target: 'pull-a',
    kg: 50,
    reps: 7,
    equipment: upper.lift.equipment,
    at: draft.started,
    drops: [],
  }
  const saved = buildRevision({ ...draft, results: [set] })
  const drop = { at: draft.started + 1, kg: 40, reps: 4 }
  const local = buildRevision({
    ...draft,
    results: [{ ...set, drops: [drop] }],
  })
  const initial = sampleSchema.parse({
    draft: null,
    revisions: [saved],
    conflicts: [
      { draft: null, id: 'device', finishId: upper.id, revisions: [local] },
    ],
  })

  const { tap } = openTraining({ initial, resolve: async () => initial })
  await tap('History')

  await tap('Review Upper A')

  screen.getByRole('radio', {
    name: /This device.*50 kg × 7.*Drop · 40 kg × 4/,
  })
  screen.getByRole('radio', { name: 'Synced 50 kg × 7' })
})

test('a tower change after a skip keeps the recorded set number without comparison arrows', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Skip set 1')
  await tap('Switch')
  await tap('Machine')
  await tap('Tower 1')
  await tap('Continue')
  await tap('This set only')
  await tap('Log set 2')
  await tap('Finish')
  await tap('Save & finish')

  await tap('Progress')

  screen.getByText('Set 1 · Skipped')
  screen.getByText('Set 2 · Tower 1 · Wide neutral · Multi-grip bar')
  screen.getByText('Set 3 · Not logged')
  expect(screen.queryByRole('img', { name: /increased|decreased/ })).toBeNull()
})

test('review and Next workout both show the fixed ten-rep Cable Row target', async () => {
  const { tap, user } = openTraining()
  await tap('Start workout')
  await tap('Cable Row')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  const review = within(screen.getByRole('dialog'))

  review.getByRole('button', {
    name: 'Cable Row 45 kg × 10 / 10 / 10',
    expanded: false,
  })
  review.getByText('45 kg × 10 / 10 / 10')

  await tap(/^Cable Row 45 kg/)

  review.getByText('Target · 3 × 10 · 45 kg')

  await tap('Save & finish')
  await tap('Progress')
  await tap('Change')
  await user.selectOptions(
    screen.getByLabelText('Compare workout'),
    'R5 · Upper A · Cable Row',
  )

  await tap('Next workout')

  screen.getByText('3 sets × 10 reps')
})

test('staggered sets identify the heavier sets and the extra rep at the original weight', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Increase kg')
  await tap('Log set 1')
  await tap('Increase kg')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('All heavier sets')
  await tap('Keep the weight I used')
  await tap('Save & finish')

  await tap('Progress')

  screen.getByText('Heavier on sets 1 and 2')
  const third = screen.getByRole('row', { name: /Set 3 50 kg × 7 50 kg × 8/ })
  within(third).getByRole('img', { name: 'Reps increased by 1 rep' })
  expect(screen.queryByText(/prescribed reps/)).toBeNull()
})

test('a lighter matched workout shows unchanged reps instead of a decrease', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  for (const index of [1, 2, 3]) {
    await tap('Decrease kg')
    if (index === 3) await tap('Decrease reps')
    await tap(`Log set ${index}`)
  }
  await tap('Finish')
  await tap('Save & finish')

  await tap('Progress')

  screen.getByRole('img', { name: 'Weight decreased by 2.5 kg' })
  screen.getByText('Same reps')
  expect(screen.queryByRole('img', { name: /Reps decreased/ })).toBeNull()
})

test('finish opens staggered sets in review and Edit returns to the logged workout', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Decrease kg')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')

  await tap('Finish')

  const review = within(screen.getByRole('dialog', { name: 'Review workout' }))
  review.getByText('Round 5 · 3 sets')
  review.getByRole('button', { name: /Lat Pulldown Tower 2/, expanded: true })
  review.getByText('47.5 kg × 8')
  expect(review.getAllByText('50 kg × 8')).toHaveLength(2)

  await tap('Edit')

  expect(screen.queryByRole('dialog')).toBeNull()
  screen.getByRole('button', { name: 'Edit set 3' })
})

test('bench history distinguishes skipped from missing and keeps the logged set number and volume', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Bench Press')
  await tap('Skip set 1')
  await tap('Log set 2')
  await tap('Finish')
  await tap('Save & finish')

  await tap('History')
  await tap('R5 · Upper A · Partial')

  screen.getByText('Set 1 · Skipped')
  screen.getByText('Set 2 · Rack · Barbell · Total')
  screen.getByText('Set 3 · Not logged')
  screen.getByText('Volume · 680 kg')
})

test('mixed results show load and reps per row without a gain and keep extras out of the comparison', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Decrease kg')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Skip set 3')
  await tap('Additional set')
  await tap('Log additional set')
  await tap('Finish')
  await tap('Save & finish')

  await tap('Progress')

  const lighter = screen.getByRole('row', {
    name: /Set 1 50 kg × 8 47.5 kg × 8/,
  })
  within(lighter).getByRole('img', { name: 'Weight decreased by 2.5 kg' })
  const skipped = screen.getByRole('row', { name: 'Set 3 50 kg × 7 Skipped' })
  expect(within(skipped).queryByRole('img')).toBeNull()
  await tap('Workout totals')
  screen.getByRole('button', {
    name: 'Base R5 50 kg 24',
  })
  expect(screen.queryByText(/prescribed reps/)).toBeNull()
})

test('one next weight after a skipped set and mixed loads shows no shared change', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Decrease kg')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Skip set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Progress')

  await tap('Next workout')

  const next = within(screen.getByRole('list', { name: 'Next working sets' }))
  next.getByText('50 kg')
  screen.getByText('3 sets × 6–8 reps')
  expect(next.queryByText(/Up |Down |No change/)).toBeNull()
})

test('different loads keep rep context and each totals row opens the matching round', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Today')
  for (const workout of ['Lower A', 'Upper B', 'Lower B']) {
    screen.getByRole('heading', { name: workout })
    await tap('Skip workout')
    await tap('Confirm skip')
  }
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Decrease reps')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')

  await tap('Progress')

  screen.getByRole('img', { name: 'Weight increased by 2.5 kg' })
  screen.getByRole('img', { name: 'Reps decreased by 1 rep' })
  screen.getByText('50 kg × 24 reps → 52.5 kg × 23 reps')

  await tap('Compare another round')
  await tap('Base · Round 4')

  screen.getByRole('columnheader', { name: 'Base R4' })
  screen.getByText('50 kg × 23 reps → 52.5 kg × 23 reps')
  screen.getByText('Same reps')

  await tap('Workout totals')
  await tap('Base R5 50 kg 24')
  screen.getByText('50 kg × 8 / 8 / 8')
  await tap('Progress')
  await tap('Workout totals')
  await tap('Base R6 52.5 kg 23')
  screen.getByText('52.5 kg × 8 / 8 / 7')
})

test('a seat-only setup edit keeps the prior wide-neutral comparison and earned increase', async () => {
  const { user, tap } = openTraining()
  await openPlanSetup(tap)
  await user.type(screen.getByLabelText('Setup cue'), 'Seat 4')
  await tap('Use setup')
  await tap('Today')
  await tap('Start workout')

  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')
  await tap('Progress')

  screen.getByText('23 → 24 prescribed reps at 50 kg')
  screen.getByRole('img', { name: 'Reps increased by 1 rep' })
  screen.getByRole('row', { name: 'Set 3 7 reps 8 reps' })
  screen.getByText('52.5 kg')
})
