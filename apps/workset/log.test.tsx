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

afterEach(() => {
  cleanup()
  discardDraft()
  vi.restoreAllMocks()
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
