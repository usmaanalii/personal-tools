import { expect, test } from 'vitest'
import { validateBackup, validateRecords } from './backup.ts'
import type { ArchiveRecords, Workout, Exercise } from './model.ts'

const photo =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zti8AAAAASUVORK5CYII='

function first<T>(values: T[]): T {
  const value = values[0]
  if (value === undefined) throw new Error('Expected a saved record')
  return value
}

type LegacyBackup = Pick<
  ArchiveRecords,
  'csv' | 'workouts' | 'familyOverrides'
> & { version: 1 }
function legacyBackup(): LegacyBackup {
  return {
    version: 1,
    csv: { name: 'gym-hero-export.csv', text: 'workout rows' },
    workouts: [
      {
        id: 'local:1',
        date: '2024-02-29',
        title: 'Back day',
        note: 'First line\r\nSecond line',
        source: 'local',
        durationSeconds: null,
        link: '',
        exercises: [
          {
            id: 'exercise:1',
            name: 'Lat Pulldown (wide) (6-8)',
            variantId: 'Lat Pulldown (wide) (6-8)',
            note: 'Slow descent',
            sets: [{ number: 1, reps: 8, weight: null, unit: 'lb' }],
          },
        ],
      },
    ],
    familyOverrides: { 'Lat Pulldown (wide) (6-8)': 'Vertical pull' },
  }
}

function modernBackup(): ArchiveRecords & { version: 2 } {
  const backup = legacyBackup()
  const workout = first(backup.workouts)
  const exercise = first(workout.exercises)
  const variantId = exercise.variantId
  workout.gymId = 'gym:1'
  workout.purpose = 'deload'
  workout.plannedSessionId = 'session:1'
  exercise.machineId = 'machine:1'
  exercise.familyName = 'Vertical pull'
  first(exercise.sets).drops = [{ reps: 4, weight: 18.5, unit: 'kg' }]
  return {
    ...backup,
    version: 2,
    importedSetups: {},
    gyms: [{ id: 'gym:1', name: 'Gym One', location: 'City centre' }],
    machines: [
      {
        id: 'machine:1',
        gymId: 'gym:1',
        name: 'Blue station',
        description: 'Long bar',
        type: 'Lat Pulldown',
        cableTension: '2:1 pulley',
        photo,
        variationIds: [variantId],
      },
    ],
    lastGymId: 'gym:1',
    variantProfiles: {
      [variantId]: {
        name: variantId,
        familyName: 'Vertical pull',
        description: 'Hands beyond the marker',
        photo,
      },
    },
    planState: {
      templates: [
        {
          id: 'template:1',
          title: 'Back day',
          gymId: 'gym:1',
          note: 'Preparation',
          purpose: 'normal',
          exercises: [
            { ...exercise, sets: [{ reps: null, weight: 27, unit: 'kg' }] },
          ],
        },
      ],
      blocks: [
        {
          id: 'block:1',
          title: 'Training block',
          startDate: '2024-02-29',
          weeks: 2,
          deloadWeeks: [2],
          sessions: [
            {
              id: 'session:1',
              title: 'Back day',
              date: '2024-02-29',
              status: 'completed',
              templateId: 'template:1',
              workoutId: 'local:1',
              purpose: 'deload',
            },
          ],
        },
      ],
    },
  }
}

test('migrates v1 data and retains notes, blank values and exact names', () => {
  const backup = legacyBackup()
  const saved = validateBackup(backup)
  expect(saved).not.toHaveProperty('version')
  expect(saved).toMatchObject({
    csv: backup.csv,
    gyms: [],
    machines: [],
    planState: { templates: [], blocks: [] },
    variantProfiles: {},
    lastGymId: '',
    workouts: [
      {
        purpose: 'normal',
        note: 'First line\r\nSecond line',
        exercises: [
          {
            variantId: 'Lat Pulldown (wide) (6-8)',
            sets: [{ number: 1, reps: 8, weight: null, unit: 'lb', drops: [] }],
          },
        ],
      },
    ],
  })
})

test('restores v2 equipment, placements, completed plans, targets and drop sets', () => {
  const backup = modernBackup()
  const target = { movement: 'Lat Pulldown (Wide)', repTarget: '6-8' }
  Object.assign(first(first(backup.workouts).exercises), target)
  const saved = validateBackup(JSON.parse(JSON.stringify(backup)))
  expect(saved).toMatchObject({
    gyms: backup.gyms,
    machines: backup.machines,
    variantProfiles: backup.variantProfiles,
    lastGymId: 'gym:1',
    workouts: [
      {
        gymId: 'gym:1',
        purpose: 'deload',
        plannedSessionId: 'session:1',
        exercises: [
          {
            ...target,
            machineId: 'machine:1',
            sets: [{ drops: [{ reps: 4, weight: 18.5, unit: 'kg' }] }],
          },
        ],
      },
    ],
    planState: {
      blocks: backup.planState.blocks,
      templates: [
        {
          exercises: [
            { sets: [{ reps: null, weight: 27, unit: 'kg', drops: [] }] },
          ],
        },
      ],
    },
  })
  expect(validateBackup({ version: 2, ...saved })).toStrictEqual(saved)
})

test('allows exact names that match object properties and strips unrecognized fields', () => {
  const backup = modernBackup()
  const saved = validateBackup({
    ...backup,
    variantProfiles: {
      ['__proto__']: { description: 'An exact name' },
      constructor: {},
    },
    familyOverrides: { ['__proto__']: 'Named lift' },
    workouts: backup.workouts.map((workout) => ({
      ...workout,
      unknown: '<img src=x onerror="alert(1)">',
    })),
    machines: backup.machines.map((machine) => ({
      ...machine,
      unknown: { encoded: true },
    })),
  })
  expect(
    Object.getOwnPropertyDescriptor(saved.variantProfiles, '__proto__'),
  ).toMatchObject({ value: { description: 'An exact name' } })
  expect(Object.hasOwn(saved.variantProfiles, 'constructor')).toBe(true)
  expect(Object.getPrototypeOf(saved.variantProfiles)).toBe(Object.prototype)
  expect(
    Object.getOwnPropertyDescriptor(saved.familyOverrides, '__proto__'),
  ).toMatchObject({ value: 'Named lift' })
  expect(first(saved.workouts)).not.toHaveProperty('unknown')
  expect(first(saved.machines)).not.toHaveProperty('unknown')
})

test('rejects invalid backups before replacing the current archive', () => {
  const backup = modernBackup()
  const workout: Workout = first(backup.workouts)
  const exercise: Exercise = first(workout.exercises)
  const machine = first(backup.machines)
  const block = first(backup.planState.blocks)
  const session = first(block.sessions)
  const malformed: [unknown, RegExp][] = [
    [{ version: 3 }, /Workset JSON/],
    [{ csv: { name: '' } }, /CSV attachment/],
    [{ workouts: [{ ...workout, date: '2025-02-29' }] }, /workout/],
    [{ workouts: [{ ...workout, date: '2024-02-29"><img' }] }, /workout/],
    [{ workouts: [{ ...workout, source: 'imported' }] }, /workout/],
    [{ workouts: [{ ...workout, link: 'javascript:void(0)' }] }, /workout/],
    [
      {
        workouts: [
          {
            ...workout,
            exercises: [
              {
                ...exercise,
                sets: [
                  {
                    ...first(exercise.sets),
                    drops: [{ reps: '4', weight: 18.5, unit: 'kg' }],
                  },
                ],
              },
            ],
          },
        ],
      },
      /workout/,
    ],
    [{ familyOverrides: ['Wrong'] }, /exercise grouping/],
    [{ gyms: null }, /gym/],
    [
      { machines: [{ ...machine, photo: 'https://example.com/photo.png' }] },
      /machine photo/,
    ],
    [
      {
        machines: [{ ...machine, photo: 'data:image/svg+xml;base64,PHN2Zz4=' }],
      },
      /machine photo/,
    ],
    [
      { variantProfiles: { name: { photo: photo + '" onerror="alert(1)' } } },
      /variation photo/,
    ],
    [
      {
        planState: {
          blocks: [{ ...block, sessions: [{ ...session, status: 'invalid' }] }],
        },
      },
      /planned session/,
    ],
    [
      { planState: { blocks: [{ ...block, sessions: [session, session] }] } },
      /planned session/,
    ],
    [
      { planState: { blocks: [{ ...block, deloadWeeks: [4] }] } },
      /training block/,
    ],
  ]
  for (const [patch, error] of malformed) {
    expect(() => validateBackup(Object.assign({}, backup, patch))).toThrow(
      error,
    )
  }
})

test('requires every historical machine to belong to the selected gym', () => {
  const backup = modernBackup()
  const setup = {
    gymId: 'gym:1',
    date: '',
    dateTime: '',
    purpose: '',
    title: 'Push',
    variantIds: ['Press'],
    machineIds: ['machine:1'],
  }
  const record = { ...backup, importedSetups: { 'gym-hero:42': setup } }
  expect(validateRecords(record).importedSetups).toEqual(record.importedSetups)
  setup.gymId = ''
  expect(() => validateRecords(record)).toThrow(/historical workout setup/)
})

test('restores both legacy formats alongside the device draft and merge base after a v3 round trip', async () => {
  const { buildRecovery, restoreRecovery } = await import('./v3/recovery.ts')
  const { createDraft } = await import('./draft.ts')
  const draft = createDraft('gym:1')
  const base = validateBackup(legacyBackup())
  const device = { draft, sync: { revision: 7, dirty: true, base } }

  for (const backup of [legacyBackup(), modernBackup()]) {
    const snapshot = buildRecovery(backup, device)
    const restored = restoreRecovery(JSON.parse(JSON.stringify(snapshot)))

    expect(restored).toEqual({
      version: 3,
      records: validateBackup(backup),
      device,
    })
  }
})

test('recovery retains the protected source, accepted receipt and pending draft edit together', async () => {
  const { buildRecovery, restoreRecovery } = await import('./v3/recovery.ts')
  const { enqueue, getTraining, journalSchema, receive } = await import(
    './v3/journal.ts'
  )
  const { startWorkout, upper } = await import('./v3/plan.ts')
  const empty = journalSchema.parse({})
  const draft = startWorkout(upper)
  const started = enqueue(empty, { ...getTraining(empty), draft })
  const synced = receive(empty, started.pending)
  const edited = enqueue(synced, {
    ...getTraining(synced),
    draft: { ...draft, restSeconds: 90 },
  })
  const archive = {
    singleton: {
      revision: 2,
      settings: { preferredUnit: 'kg' },
      seed: 'synthetic-gzip',
    },
    imported: [
      {
        id: 'gym-hero:7',
        position: 1,
        record: { title: 'Rest', exercises: [] },
      },
    ],
    journal: edited,
  }

  const copy = buildRecovery(modernBackup(), { draft: null }, archive)
  const restored = restoreRecovery(JSON.parse(JSON.stringify(copy)))

  expect(restored.archive).toEqual(archive)
})
