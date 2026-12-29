import assert from 'node:assert/strict'
import test from 'node:test'
import { parseGymHeroCsv, buildModel, updateSetup } from './data.js'
import { validateBackup } from './backup.js'
import { createState } from './storage.js'
import { createPrefill, recordWorkout } from './training.js'

const csv = [
  'Workout #,Date,Workout,Exercise,Set #,Reps,Weight,Unit,Workout note',
  '1,2025-01-05,Pull (Deload),,,,,,"Seat 2, low pin.\nSlow finish."',
  '1,2025-01-05,,Cable row (wide) (8-10),1,10,25,kg,',
  '1,2025-01-05,,Cable row (wide) (8-10),2,8,,kg,',
  '1,2025-01-05,,Cable row (wide) (8-10),1,,5,lb,',
  '2,2025-02-03,Pull,,,,,,',
  '2,2025-02-03,,Cable row (narrow)**,1,12,17.5,kg,',
].join('\r\n')

const gyms = [
  { id: 'g1', name: 'East' },
  { id: 'g2', name: 'West' },
]
const machines = [
  { id: 'm1', gymId: 'g1', name: 'Cable' },
  { id: 'm2', gymId: 'g2', name: 'Cable' },
]
const selection = { gymId: 'g1', machineIds: ['m1', ''], purpose: 'trial' }

test('CSV retains notes, repeated set numbers, units and unknown values', () => {
  const imported = parseGymHeroCsv(csv)
  const model = buildModel(imported)
  assert.equal(model.notes[0].text, 'Seat 2, low pin.\nSlow finish.')
  assert.equal(model.stats.workoutCount, 2)
  assert.equal(model.stats.setCount, 4)
  assert.equal(model.stats.variantCount, 2)
  assert.equal(model.stats.familyCount, 2)
  assert.equal(model.variants[0].repTarget, '8-10')
  assert.equal(model.variants[1].name, 'Cable row (narrow)**')
  const workout = model.workouts[1]
  assert.equal(workout.purpose, 'deload')
  assert.equal(workout.exercises.length, 2)
  assert.equal(workout.exercises[0].sets[1].weight, null)
  assert.equal(workout.exercises[1].sets[0].reps, null)
  assert.equal(workout.exercises[1].sets[0].unit, 'lb')
  assert.equal(imported.source.rawRows.length, 6)
})

test('machine assignments follow the identified import, preserve source and survive backups', () => {
  const imported = parseGymHeroCsv(csv)
  const workout = imported.workouts[0]
  const state = {
    ...createState(),
    gyms,
    machines,
    csv: { name: 'synthetic.csv', text: csv },
  }
  assert.throws(
    () => updateSetup(state, workout, { ...selection, machineIds: ['m2', ''] }),
    /selected gym/,
  )
  const updated = updateSetup(state, workout, selection)
  const restored = validateBackup(
    JSON.parse(JSON.stringify({ version: 2, ...updated })),
  )
  assert.equal(workout.exercises[0].machineId, undefined)
  assert.equal(workout.purpose, 'deload')
  const model = buildModel(imported, restored)
  assert.equal(model.workouts[1].purpose, 'trial')
  assert.equal(model.variants[0].history[0].machineId, 'm1')
  const otherArchive = parseGymHeroCsv(
    csv.replace('Pull (Deload)', 'Different workout'),
  )
  assert.equal(buildModel(otherArchive, restored).workouts[1].gymId, undefined)
  restored.importedSetups[workout.id].machineIds[0] = 'm2'
  assert.throws(
    () => validateBackup({ version: 2, ...restored }),
    /historical workout/,
  )
})

test('prefill copies individual loads, nests drops, and rejects another gym’s equipment', () => {
  const exercise = {
    name: 'Row',
    machineId: 'm1',
    sets: [
      {
        reps: 8,
        weight: 30,
        unit: 'kg',
        drops: [{ reps: 4, weight: 20, unit: 'kg' }],
      },
    ],
  }
  const template = {
    gymId: 'g1',
    exercises: [exercise, { ...exercise, name: 'Press' }],
  }
  const slot = {
    title: 'Test day',
    id: 'day',
    date: '2025-02-04',
    purpose: '1rm',
  }
  const draft = createPrefill(slot, template, [], machines)
  assert.equal(draft.purpose, '1rm')
  assert.equal(draft.exercises[0].folded, false)
  assert.equal(draft.exercises[1].folded, true)
  draft.exercises[0].sets[0].drops[0].weight = 12
  assert.equal(exercise.sets[0].drops[0].weight, 20)
  const wrongGym = createPrefill(
    slot,
    { ...template, gymId: 'g2' },
    [],
    machines,
  )
  assert.equal(wrongGym.exercises[0].machineId, '')
  assert.deepEqual(wrongGym.exercises[0].sets, [])
})

test('saving a planned workout is idempotent and completes just the linked session', () => {
  const planState = {
    templates: [],
    blocks: [
      {
        sessions: [
          { id: 'a', status: 'planned' },
          { id: 'b', status: 'planned' },
        ],
      },
    ],
  }
  const state = { ...createState(), gyms, machines, planState }
  const workout = {
    id: 'w',
    source: 'local',
    plannedSessionId: 'b',
    gymId: 'g1',
    exercises: [
      { id: 'e', name: 'Row', variantId: 'Row', familyName: 'Back', sets: [] },
    ],
  }
  const saved = recordWorkout(recordWorkout(state, workout), workout)
  assert.equal(saved.workouts.length, 1)
  assert.equal(saved.variantProfiles.Row.familyName, 'Back')
  assert.equal(saved.planState.blocks[0].sessions[0].status, 'planned')
  assert.equal(saved.planState.blocks[0].sessions[1].workoutId, 'w')
  assert.equal(state.planState.blocks[0].sessions[1].status, 'planned')
  assert.throws(
    () => recordWorkout(saved, { ...workout, id: 'duplicate' }),
    /already been logged/,
  )
  const corrected = updateSetup(saved, workout, {
    ...selection,
    machineIds: ['m1'],
  })
  assert.equal(corrected.workouts[0].exercises[0].machineId, 'm1')
  assert.equal(corrected.workouts[0].plannedSessionId, 'b')
})
