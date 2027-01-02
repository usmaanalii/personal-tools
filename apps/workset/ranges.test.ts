import { assert, test } from 'vitest'
import { rangeOptions, resolveRange } from './ranges.ts'
import { buildModel } from './data.ts'

test('range selection preserves exact sources and only suggests same-movement targets', () => {
  const names = [
    'Dumbell Bench Press (17-19)',
    'Dumbbell Bench Press (17-19)',
    'Incline Dumbbell Bench Press (21-23)',
  ] as const
  const { variants } = buildModel(null, {
    variantProfiles: Object.fromEntries(names.map((name) => [name, { name }])),
  })
  const choice = resolveRange(variants, names[0])
  assert.equal(choice.movement, 'Dumbbell Bench Press')
  assert.equal(choice.repTarget, '17-19')
  assert.equal(
    resolveRange(variants, choice.movement, '17-19', names[0]).variantId,
    names[0],
  )
  const options = rangeOptions(variants, choice.movement, choice.repTarget)
  assert.equal(options.match(/value="17-19"/g)?.length, 1)
  assert.ok(!options.includes('21-23'))
  assert.equal(
    resolveRange(variants, choice.movement, '6 – 8').name,
    'Dumbbell Bench Press (6-8)',
  )
  assert.equal(resolveRange(variants, names[0], '').name, choice.movement)
  assert.equal(resolveRange(variants, '').name, '')
})

test('a template adds a target to the movement picker without recording a set', () => {
  const exercise = resolveRange([], 'Incline Dumbell Bench Press', '22-25')
  const model = buildModel(null, {
    planState: {
      blocks: [],
      templates: [
        {
          id: 't',
          title: 'Upper',
          note: '',
          gymId: '',
          purpose: 'normal',
          exercises: [{ ...exercise, id: 'e', sets: [] }],
        },
      ],
    },
  })
  assert.equal(model.families[0]?.name, 'Incline Dumbbell Bench Press')
  assert.equal(model.variants[0]?.repTarget, '22-25')
  assert.equal(model.variants[0]?.history.length, 0)
})
