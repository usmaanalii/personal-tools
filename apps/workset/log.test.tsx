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

function openTraining() {
  const user = userEvent.setup()
  render(<Training />)

  return {
    tap: (name: string | RegExp) =>
      user.click(screen.getByRole('button', { name })),
  }
}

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
  const user = userEvent.setup()
  const save = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Full'))
  render(<Training save={save} />)

  await user.click(screen.getByRole('button', { name: 'Start workout' }))
  await user.click(screen.getByRole('button', { name: 'Decrease reps' }))
  await user.click(screen.getByRole('button', { name: 'Log set 1' }))

  expect((await screen.findByRole('alert')).textContent).toMatch(/try again/i)
  screen.getByText('0 logged')
  expect(screen.getByRole('spinbutton', { name: 'Reps' })).toHaveProperty(
    'value',
    '7',
  )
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
