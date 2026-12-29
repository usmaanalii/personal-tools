import assert from 'node:assert/strict'
import test from 'node:test'
import { validateBackup } from './backup.js'

const photo =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zti8AAAAASUVORK5CYII='

function legacyBackup() {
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

function modernBackup() {
  const backup = legacyBackup()
  const workout = backup.workouts[0]
  const exercise = workout.exercises[0]
  const variantId = exercise.variantId
  workout.gymId = 'gym:1'
  workout.purpose = 'deload'
  workout.plannedSessionId = 'session:1'
  exercise.machineId = 'machine:1'
  exercise.familyName = 'Vertical pull'
  exercise.sets[0].drops = [{ reps: 4, weight: 18.5, unit: 'kg' }]
  return {
    ...backup,
    version: 2,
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
  assert.equal(Object.hasOwn(saved, 'version'), false)
  assert.deepEqual(saved.csv, backup.csv)
  assert.deepEqual(saved.gyms, [])
  assert.deepEqual(saved.machines, [])
  assert.deepEqual(saved.planState, { templates: [], blocks: [] })
  assert.deepEqual(saved.variantProfiles, {})
  assert.equal(saved.lastGymId, '')
  assert.equal(saved.workouts[0].purpose, 'normal')
  assert.equal(saved.workouts[0].note, 'First line\r\nSecond line')
  assert.equal(
    saved.workouts[0].exercises[0].variantId,
    'Lat Pulldown (wide) (6-8)',
  )
  assert.deepEqual(saved.workouts[0].exercises[0].sets[0], {
    number: 1,
    reps: 8,
    weight: null,
    unit: 'lb',
    drops: [],
  })
})

test('restores v2 equipment, placements, completed plans and drop sets', () => {
  const backup = modernBackup()
  const saved = validateBackup(JSON.parse(JSON.stringify(backup)))
  assert.deepEqual(saved.gyms, backup.gyms)
  assert.deepEqual(saved.machines, backup.machines)
  assert.deepEqual(saved.variantProfiles, backup.variantProfiles)
  assert.equal(saved.lastGymId, 'gym:1')
  assert.equal(saved.workouts[0].gymId, 'gym:1')
  assert.equal(saved.workouts[0].purpose, 'deload')
  assert.equal(saved.workouts[0].plannedSessionId, 'session:1')
  assert.equal(saved.workouts[0].exercises[0].machineId, 'machine:1')
  assert.deepEqual(saved.workouts[0].exercises[0].sets[0].drops, [
    { reps: 4, weight: 18.5, unit: 'kg' },
  ])
  assert.deepEqual(saved.planState.blocks, backup.planState.blocks)
  assert.deepEqual(saved.planState.templates[0].exercises[0].sets[0], {
    reps: null,
    weight: 27,
    unit: 'kg',
    drops: [],
  })
  assert.deepEqual(validateBackup({ version: 2, ...saved }), saved)
})

test('allows exact names that match object properties and strips unrecognized fields', () => {
  const backup = modernBackup()
  backup.variantProfiles = JSON.parse(
    '{"__proto__":{"description":"An exact name"},"constructor":{}}',
  )
  backup.familyOverrides = JSON.parse('{"__proto__":"Named lift"}')
  backup.workouts[0].unknown = '<img src=x onerror="alert(1)">'
  backup.machines[0].unknown = { encoded: true }
  const saved = validateBackup(backup)
  assert.equal(Object.hasOwn(saved.variantProfiles, '__proto__'), true)
  assert.equal(
    Object.getOwnPropertyDescriptor(saved.variantProfiles, '__proto__').value
      .description,
    'An exact name',
  )
  assert.equal(Object.hasOwn(saved.variantProfiles, 'constructor'), true)
  assert.equal(Object.getPrototypeOf(saved.variantProfiles), Object.prototype)
  assert.equal(
    Object.getOwnPropertyDescriptor(saved.familyOverrides, '__proto__').value,
    'Named lift',
  )
  assert.equal(Object.hasOwn(saved.workouts[0], 'unknown'), false)
  assert.equal(Object.hasOwn(saved.machines[0], 'unknown'), false)
})

test('rejects invalid backups before replacing the current archive', () => {
  const malformed = [
    [
      (backup) => {
        backup.version = 3
      },
      /Workset JSON/,
    ],
    [
      (backup) => {
        backup.csv = { name: '' }
      },
      /CSV attachment/,
    ],
    [
      (backup) => {
        backup.workouts[0].date = '2025-02-29'
      },
      /workout/,
    ],
    [
      (backup) => {
        backup.workouts[0].date = '2024-02-29"><img'
      },
      /workout/,
    ],
    [
      (backup) => {
        backup.workouts[0].source = 'imported'
      },
      /workout/,
    ],
    [
      (backup) => {
        backup.workouts[0].link = 'javascript:void(0)'
      },
      /workout/,
    ],
    [
      (backup) => {
        backup.workouts[0].exercises[0].sets[0].drops[0].reps = '4'
      },
      /workout/,
    ],
    [
      (backup) => {
        backup.familyOverrides = ['Wrong']
      },
      /exercise grouping/,
    ],
    [
      (backup) => {
        backup.gyms = null
      },
      /gym/,
    ],
    [
      (backup) => {
        backup.machines[0].photo = 'https://example.com/photo.png'
      },
      /machine photo/,
    ],
    [
      (backup) => {
        backup.machines[0].photo = 'data:image/svg+xml;base64,PHN2Zz4='
      },
      /machine photo/,
    ],
    [
      (backup) => {
        Object.values(backup.variantProfiles)[0].photo =
          `${photo}" onerror="alert(1)`
      },
      /variation photo/,
    ],
    [
      (backup) => {
        backup.planState.blocks[0].sessions[0].status = 'invalid'
      },
      /planned session/,
    ],
    [
      (backup) => {
        backup.planState.blocks[0].sessions.push(
          backup.planState.blocks[0].sessions[0],
        )
      },
      /planned session/,
    ],
    [
      (backup) => {
        backup.planState.blocks[0].deloadWeeks = [4]
      },
      /training block/,
    ],
  ]
  for (const [change, error] of malformed) {
    const backup = modernBackup()
    change(backup)
    assert.throws(() => validateBackup(backup), error)
  }
})
