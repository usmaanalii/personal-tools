// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, test, expect } from 'vitest'
import { openTraining, openPlanSetup } from '../test-utils/training.tsx'

afterEach(cleanup)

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

  screen.getByText('Set 1 · 50 kg × 8 → 47.5 kg × 8')
  screen.getByText('Set 3 · 50 kg × 7 → Skipped')
  screen.getByRole('button', { name: 'R5 · Total reps · 24' })
  expect(screen.queryByText(/prescribed reps/)).toBeNull()
})

test('different loads keep rep context and both trends open the matching round', async () => {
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

  screen.getByText('50 kg × 24 reps → 52.5 kg × 23 reps')
  await tap('R5 · Heaviest set · 50 kg')
  screen.getByText('50 kg × 8 / 8 / 8')
  await tap('Progress')
  await tap('R6 · Total reps · 23')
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
  screen.getByText('52.5 kg')
})
