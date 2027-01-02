// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { validateBackup } from './backup.ts'
import { buildModel } from './data.ts'
import {
  createDraft,
  discardDraft,
  readDraft,
  setDraftOwner,
  storeDraft,
} from './draft.ts'
import { WorkoutLog } from './log.tsx'
import type { Workout } from './model.ts'
import { createState } from './storage.ts'
import { createPrefill } from './training.ts'
import { Training } from './v3/training.tsx'
import { openTraining } from './test-utils/training.tsx'

afterEach(() => {
  cleanup()
  discardDraft()
  vi.restoreAllMocks()
})

test('starting Upper A with warm-ups off shows three planned 50 kg sets of 6–8 and zero logged sets', async () => {
  const user = userEvent.setup()
  render(<Training />)

  screen.getByRole('heading', { name: 'Upper A' })
  screen.getByText('Warm-ups off')
  await user.click(screen.getByRole('button', { name: 'Start workout' }))

  screen.getByRole('heading', { name: 'Lat Pulldown' })
  const sets = screen.getAllByRole('listitem')
  expect(sets).toHaveLength(3)
  sets.forEach((row, index) => {
    within(row).getByText(`Set ${index + 1}`)
    within(row).getByText('Planned')
    within(row).getByText('50 kg × 6–8')
  })
  screen.getByText('0 logged')
  screen.getByRole('button', { name: 'Log set 1' })
})

test('Plan shows the setup, working sets and grouped rule that Today starts', async () => {
  const { tap } = openTraining()

  await tap('Plan')
  await tap('Base')
  await tap('Upper A')
  await tap(/Lat Pulldown/)

  screen.getByText('Tower 2 · Wide neutral')
  screen.getByText('Multi-grip bar')
  screen.getByText('3 × 6–8 · 50 kg')
  screen.getByText('Double progression · Together · v1')
  screen.getByText(/all 3 sets.*8 reps.*2.5 kg/i)

  await tap('Today')
  screen.getByText('Base · Round 5 of 12')
  await tap('Start workout')

  screen.getByText('Tower 2 · Wide neutral')
  screen.getByText('Multi-grip bar')
})

test('one tap confirms set 1, starts rest and readies set 2 beside the previous workout', async () => {
  const { tap } = openTraining()
  await tap('Start workout')

  await tap('Log set 1')

  screen.getByText('1 logged')
  screen.getByText('50 kg × 8')
  screen.getByText('Last time · 50 kg × 8 / 8 / 7')
  screen.getByRole('timer', { name: 'Rest remaining' })
  screen.getByRole('button', { name: 'Log set 2' })
  expect(screen.getAllByText('Planned')).toHaveLength(2)
})

test('a 35 kg × 6 drop stays under set 1 and leaves set 2 ready at 50 kg', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')

  await tap('Drop on set 1')
  await tap('Log drop')

  const first = screen.getByRole('listitem', { name: 'Set 1' })
  within(first).getByText('Drop 1')
  within(first).getByText('35 kg × 6')
  screen.getByText('1 logged')
  screen.getByRole('button', { name: 'Log set 2' })
  expect(
    screen.getByRole('spinbutton', { name: 'Weight in kg' }),
  ).toHaveProperty('value', '50')
})

test('a rejected local save leaves the active set and rep edit ready to retry', async () => {
  const save = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Full'))

  const { tap } = openTraining({ save })
  await tap('Start workout')
  await tap('Decrease reps')

  await tap('Log set 1')

  expect((await screen.findByRole('alert')).textContent).toMatch(/try again/i)
  screen.getByText('0 logged')
  expect(screen.getByRole('spinbutton', { name: 'Reps' })).toHaveProperty(
    'value',
    '7',
  )
})

async function reviewUpper() {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Drop on set 1')
  await tap('Log drop')
  await tap('Log set 2')
  await tap('Decrease reps')
  await tap('Log set 3')
  await tap('Finish')

  return { tap }
}

test('finishing with 8/8/7 holds the next Upper A at 50 kg and advances to Lower A in round 5', async () => {
  const { tap } = await reviewUpper()

  await tap('Save & finish')

  screen.getByRole('heading', { name: 'Upper A saved' })
  screen.getByText('Partial workout · Round 5')
  screen.getByText('Upper A · Round 6')
  screen.getByText('50 kg × 8 / 8 / 7')
  screen.getByText('50 kg')
  screen.getByText('3 × 6–8 · 85 kg')
  screen.getByText('3 × 10 · 45 kg')

  await tap('Continue to Lower A')

  screen.getByRole('heading', { name: 'Lower A' })
  screen.getByText('Base · Round 5 of 12')
})

async function correctUpper() {
  const { tap } = await reviewUpper()
  await tap('Save & finish')
  await tap('History')
  await tap(/R5 · Upper A/)
  await tap('Lat Pulldown')
  await tap('Set 3')
  await tap('Increase reps')
  await tap('Save & recalculate')

  return { tap }
}

test('correcting set 3 preserves the drop and the first revision’s hold on one R5 workout', async () => {
  const { tap } = await correctUpper()

  screen.getByText('Revision 2 · 50 kg × 8 / 8 / 8')
  screen.getByText('Drop 1 · 35 kg × 6')
  screen.getByText('3 working sets · 30 total reps')
  await tap('Earlier versions')
  screen.getByText('Revision 1 · 50 kg × 8 / 8 / 7')
  screen.getByText(/Hold · Set 3.*8 reps/)
  screen.getByText('3 working sets · 29 total reps')

  await tap('History')
  expect(screen.getAllByRole('button', { name: /R5 · Upper A/ })).toHaveLength(
    1,
  )
})

test('Progress compares prescribed reps with R4 and explains the three 52.5 kg targets from revision 2', async () => {
  const { tap } = await correctUpper()

  await tap('View progress')

  screen.getByText('Base R4')
  screen.getByText('Base R5')
  screen.getByRole('img', { name: 'Reps increased by 1 rep' })
  screen.getByText('23 → 24 prescribed reps at 50 kg')

  await tap('Next workout')

  const targets = screen.getByRole('list', { name: 'Next working sets' })
  within(targets).getByText('52.5 kg')
  screen.getByText('3 sets × 6–8 reps')

  await tap('Why this weight?')

  screen.getByText('Revision 2 · 50 kg × 8 / 8 / 8')
  screen.getByText('Double progression · Together · v1')
  screen.getByText('50 + 2.5 = 52.5 kg')

  await tap('Today')
  screen.getByRole('heading', { name: 'Lower A' })
  screen.getByText('Round 6 · Lat Pulldown · 52.5 kg')
})

test('changing Squat to 95 kg once leaves all three 52.5 kg pulldown targets alone', async () => {
  const { tap } = await correctUpper()
  await tap('Today')
  await tap('Squat')
  await tap('Decrease kg')
  await tap('Decrease kg')

  expect(
    screen.getByRole('button', { name: 'Save adjustment' }),
  ).toHaveProperty('disabled', true)
  await tap('Resume 100 kg')
  await tap('Save adjustment')

  screen.getByText('95 kg · Once')
  screen.getByText('Round 6 · Lat Pulldown · 52.5 kg')
  await tap('Progress')
  await tap('Next workout')

  const targets = screen.getByRole('list', { name: 'Next working sets' })
  within(targets).getByText('52.5 kg')
  screen.getByText('3 sets × 6–8 reps')
})

test('a correction flags the earlier 47.5 kg choice for review while keeping the new 52.5 kg recommendation', async () => {
  const { tap } = await reviewUpper()
  await tap('Save & finish')
  await tap('Today')
  await tap('Next Upper A')
  await tap('Decrease kg')
  await tap('Resume 50 kg')
  await tap('Save adjustment')
  screen.getByText('Round 6 · Lat Pulldown · 47.5 kg · Once')

  await tap('History')
  await tap(/R5 · Upper A/)
  await tap('Lat Pulldown')
  await tap('Set 3')
  await tap('Increase reps')
  await tap('Save & recalculate')
  await tap('Today')

  screen.getByText('Round 6 · Lat Pulldown · 52.5 kg')
  screen.getByText('Review your 47.5 kg choice. The recommendation changed.')
})

test('extending and ending rest leaves set 2 ready to log', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(100000)
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')

  await tap('Add 30 seconds')

  expect(screen.getByRole('timer').textContent).toBe('2:30')
  await tap('End rest')
  expect(screen.queryByRole('timer')).toBeNull()
  screen.getByRole('button', { name: 'Log set 2' })
})

test('saving the same correction twice keeps revision 2 and the earned 52.5 kg load', async () => {
  const { tap } = await correctUpper()

  await tap('Set 3')
  await tap('Save & recalculate')

  screen.getByText('Revision 2 · 50 kg × 8 / 8 / 8')
  screen.getByText('52.5 kg')
  expect(screen.queryByText(/Revision 3/)).toBeNull()
})

test('cancelling a correction restores focus to the original set without changing it', async () => {
  const { tap } = await correctUpper()
  await tap('Set 3')
  await tap('Decrease reps')

  await tap('Cancel')

  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Set 3' }),
  )
  screen.getByText('Revision 2 · 50 kg × 8 / 8 / 8')
})

test('starting from Today moves keyboard focus to the active lift', async () => {
  const { tap } = openTraining()

  await tap('Start workout')

  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: 'Lat Pulldown' }),
  )
})

test('a failed finish keeps the draft available and explains how to retry', async () => {
  const save = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Full'))

  const { tap } = openTraining({ save })
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Finish')

  await tap('Save & finish')

  expect(screen.getByRole('alert').textContent).toMatch(
    /workout is still open/i,
  )
  await tap('Edit')
  screen.getByText('1 logged')
  screen.getByRole('button', { name: 'Log set 2' })
})

test('a lighter final set holds the whole group and shows mixed loads without claiming a rep gain', async () => {
  const { tap } = openTraining()
  await tap('Start workout')
  await tap('Log set 1')
  await tap('Log set 2')
  await tap('Decrease kg')
  await tap('Log set 3')
  await tap('Finish')
  await tap('Save & finish')

  await tap('Progress')
  await tap('Next workout')
  await tap('Why this weight?')

  screen.getByText(/Revision 1 · 50 kg × 8 \/ 50 kg × 8 \/ 47.5 kg × 8/)
  screen.getByRole('row', { name: /Set 3 50 kg × 7 47.5 kg × 8/ })
  screen.getByText('Hold · Set 3 was below 50 kg.')
  expect(screen.queryByText(/prescribed reps at/)).toBeNull()
  const targets = screen.getByRole('list', { name: 'Next working sets' })
  within(targets).getByText('50 kg')
  screen.getByText('3 sets × 6–8 reps')
})

test('the saved lift opens the 50 kg hold explanation before Continue', async () => {
  const { tap } = await reviewUpper()
  await tap('Save & finish')

  await tap('Lat Pulldown')
  await tap('Why this load?')

  screen.getByText('Hold · Set 3 missed the target of 8 reps.')
  screen.getByText('Double progression · Together · v1')
})

function openLog() {
  const names = [
    'Bench Press (6-8)',
    'Bench Press (10-12)',
    'Incline Bench Press (18-22)',
    'Dumbell Bench Press (6-8)',
    'Incline Dumbbell Press (8-10)',
  ]
  const variantProfiles = Object.fromEntries(
    names.map((name) => [name, { name }]),
  )
  const { families, variants } = buildModel(null, { variantProfiles })
  const saveWorkout = vi
    .fn<(record: Workout) => Promise<void>>()
    .mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(
    <WorkoutLog
      families={families}
      variants={variants}
      variantProfiles={variantProfiles}
      gyms={[]}
      machines={[]}
      lastGymId=""
      saveTemplate={vi.fn()}
      saveWorkout={saveWorkout}
      navigate={vi.fn()}
    />,
  )
  return { user, saveWorkout, variants }
}

test('the movement picker separates four bench movements and shows their own saved ranges', async () => {
  const { user } = openLog()

  await user.type(
    screen.getByRole('searchbox', { name: 'Movement' }),
    'bench press',
  )

  expect(screen.getAllByRole('button', { name: /Bench Press/ })).toHaveLength(4)

  await user.click(screen.getByRole('button', { name: /^Bench Press/ }))

  const ranges = screen.getByRole('group', { name: 'Saved ranges' })
  expect(
    within(ranges)
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['6–8', '10–12'])
})

test('extended rest stays with the next set and only its target carries into prefill', async () => {
  const { user, saveWorkout, variants } = openLog()
  const clock = vi.spyOn(Date, 'now').mockReturnValue(100000)
  await user.click(screen.getByRole('button', { name: /^Bench Press/ }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Rep range' }),
    '6-8',
  )
  await user.type(
    screen.getByRole('spinbutton', { name: 'Rest target (s)' }),
    '120',
  )
  await user.type(screen.getByRole('spinbutton', { name: 'Reps' }), '7')

  await user.click(screen.getByRole('button', { name: 'Rest & add set' }))
  await user.click(screen.getByRole('button', { name: '+30s' }))
  clock.mockReturnValue(250000)
  await user.click(screen.getByRole('button', { name: 'End rest' }))
  await user.click(screen.getByText('Rest 2:30 · +30s over 2:00'))
  await user.type(screen.getByRole('textbox', { name: 'Rest note' }), 'Fatigue')
  const second = within(screen.getByRole('group', { name: 'Set 2' }))
  await user.type(second.getByRole('spinbutton', { name: 'Reps' }), '8')
  await user.click(screen.getByRole('button', { name: 'Save workout' }))

  const result = saveWorkout.mock.calls[0]?.[0]
  expect(result?.exercises[0]).toMatchObject({
    movement: 'Bench Press',
    repTarget: '6-8',
    restTargetSeconds: 120,
    sets: [
      { reps: 7 },
      {
        reps: 8,
        restTargetSeconds: 120,
        restSeconds: 150,
        restNote: 'Fatigue',
      },
    ],
  })
  const restored = validateBackup({
    version: 2,
    csv: null,
    ...createState(),
    workouts: [result],
  }).workouts[0]
  expect(restored?.exercises[0]?.sets[1]).toMatchObject({
    restSeconds: 150,
    restTargetSeconds: 120,
    restNote: 'Fatigue',
  })
  const next = createPrefill(
    { id: '', title: 'Repeat' },
    restored,
    variants,
    [],
  )
  expect(next.exercises[0]?.sets[1]).toEqual({
    reps: 8,
    weight: null,
    unit: 'kg',
    restTargetSeconds: 120,
    drops: [],
  })
})

test('a draft stays on this device and reopens only for its owner', () => {
  try {
    setDraftOwner('first')
    storeDraft({ ...createDraft(''), title: 'Unfinished push' })
    setDraftOwner('second')
    expect(readDraft()).toBeUndefined()
    setDraftOwner()
    expect(readDraft()).toBeUndefined()
    setDraftOwner('first')
    expect(readDraft()?.title).toBe('Unfinished push')
  } finally {
    setDraftOwner('first')
    discardDraft()
    setDraftOwner()
  }
})
