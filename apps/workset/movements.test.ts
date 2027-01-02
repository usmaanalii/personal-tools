import { assert, test } from 'vitest'
import {
  buildModel,
  inferFamily,
  labelParts,
  nameForRange,
  parseGymHeroCsv,
} from './data.ts'

test('the four bench movements each get their own range choices', () => {
  const exercises: [string, string][] = [
    ['Bench press', 'Bench Press'],
    ['Incline Bench press', 'Incline Bench Press'],
    ['Dumbell Bench Press', 'Dumbbell Bench Press'],
    ['Incline Dumbbell Press', 'Incline Dumbbell Bench Press'],
  ]
  const variantProfiles: Record<string, { name: string }> = {}
  for (const [sourceName] of exercises) {
    for (const range of ['6-8', '10-12']) {
      const name = nameForRange(sourceName, range)
      variantProfiles[name] = { name }
    }
  }
  const { families } = buildModel(null, { variantProfiles })
  assert.equal(families.length, 4)
  for (const [, movement] of exercises) {
    const family = families.find((candidate) => candidate.name === movement)
    assert.ok(family)
    const { variants } = family
    assert.deepEqual(variants.map((v) => v.repTarget).sort(), ['10-12', '6-8'])
    assert.ok(variants.every((v) => v.familyName === movement))
  }
})

test('equivalent source labels retain independent IDs, histories and measurements', () => {
  const first = 'Dumbbell Incline Bench Press (6–8)'
  const second = 'Incline dumbbell press** (6 - 8 reps)'
  const csv = [
    'Workout #,Date,Workout,Exercise,Set #,Reps,Weight,Unit',
    '1,2025-01-01,Upper,,,,,',
    '1,2025-01-01,,' + first + ',1,7,25,kg',
    '2,2025-01-02,Upper,,,,,',
    '2,2025-01-02,,' + second + ',1,8,30,kg',
  ].join('\n')
  const model = buildModel(parseGymHeroCsv(csv))
  assert.equal(model.families.length, 1)
  const [movement] = model.families
  assert.ok(movement)
  assert.equal(movement.name, 'Incline Dumbbell Bench Press')
  assert.equal(movement.workoutCount, 2)
  assert.equal(movement.setCount, 2)
  for (const [label, weight] of [
    [first, 25],
    [second, 30],
  ] as const) {
    const variant = movement.variants.find((v) => v.id === label)
    assert.ok(variant)
    assert.equal(variant.name, label)
    assert.equal(variant.repTarget, '6-8')
    assert.equal(variant.history.length, 1)
    assert.equal(variant.history[0]?.sets[0]?.weight, weight)
  }
  assert.equal(
    nameForRange(movement.name, '6 – 8'),
    'Incline Dumbbell Bench Press (6-8)',
  )
  assert.equal(nameForRange(movement.name, ''), movement.name)
})

test('implement, stance, grip, position and unknown setups stay distinct', () => {
  for (const group of [
    [
      'Squat',
      'Hack Squat',
      'Front Squat',
      'Squat (High Bar)',
      'Squat (narrow)',
    ],
    ['SLDL', 'RDL', 'Deadlift', 'SLDL (Deficit)'],
    [
      'Lateral Raise',
      'Lateral Raise (dumbbell)',
      'Cable Lateral Raise',
      'Lateral Raise Machine',
    ],
    ['Cable Row (narrow)', 'Cable Row (wide)', 'Cable Row (wide) (Station A)'],
    ['Bench Press', 'Bench Press (Pause)', 'CGBP', 'Smith Bench Press'],
    ['Push-up', 'Kneeling Push Up', 'Push up (diamond)'],
  ]) {
    assert.equal(new Set(group.map(inferFamily)).size, group.length)
    for (const label of group) {
      const movement = inferFamily(label)
      assert.equal(inferFamily(nameForRange(movement, '8-12')), movement)
    }
  }
  assert.equal(
    inferFamily('Lateral Raise (8-10) (Dumbbell)'),
    'Dumbbell Lateral Raise',
  )
  assert.equal(
    inferFamily('Bench Press (Dumbbell) (Incline)'),
    'Incline Dumbbell Bench Press',
  )
  assert.equal(inferFamily('CGBP'), 'Close Grip Bench Press')
  assert.equal(
    inferFamily('Cable Row (wide) (6-8) (Single)'),
    inferFamily('Cable Row (Single) (Wide) (10-12)'),
  )
})

test('target extraction recognizes prescriptions and leaves other information intact', () => {
  for (const [suffix, target] of [
    ['(6-8)', '6-8'],
    ['(8 – 10 reps)', '8-10'],
    ['(12-15', '12-15'],
    ['(20+)', '20+'],
    ['(3 × 8)', '3x8'],
    ['(15)', '15'],
    ['5-7 reps', '5-7'],
  ]) {
    const name = 'Row ' + suffix
    assert.equal(labelParts(name).repTarget, target)
    assert.equal(inferFamily(name), 'Row')
  }
  assert.deepEqual(labelParts('Row (2) (8-12) (rope) (Pyramid)'), {
    repTarget: '8-12',
    setupTags: ['2', 'rope', 'Pyramid'],
  })
  assert.equal(inferFamily('Row (Pyramid) (8-12)'), 'Row')
  assert.equal(inferFamily('Row (Deload)'), 'Row')
  for (const tag of [
    'Deload',
    '555',
    '333',
    '531',
    'Pyramid',
    '2:1',
    '45 degrees',
    '1RM',
    'Station 7',
  ]) {
    assert.deepEqual(labelParts('Row (' + tag + ')'), {
      repTarget: '',
      setupTags: [tag],
    })
  }
})

test('saved custom movements and explicit corrections take priority over inferred labels', () => {
  const variantProfiles = {
    a: { name: 'Dumbbell Press (8-10)', familyName: 'Custom press' },
  }
  const original = buildModel(null, { variantProfiles }).variants[0]
  assert.equal(original?.familyName, 'Custom press')
  const corrected = buildModel(null, {
    variantProfiles,
    familyOverrides: { a: 'My press' },
  }).variants[0]
  assert.ok(corrected)
  assert.equal(corrected.familyName, 'My press')
  assert.equal(corrected.defaultFamilyName, 'Custom press')
  assert.equal(corrected.repTarget, '8-10')
  assert.equal(corrected.id, 'a')
})
