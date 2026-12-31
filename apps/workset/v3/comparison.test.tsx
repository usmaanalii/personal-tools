// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, test } from 'vitest'
import { openTraining, openPlanSetup } from '../test-utils/training.tsx'

afterEach(cleanup)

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
