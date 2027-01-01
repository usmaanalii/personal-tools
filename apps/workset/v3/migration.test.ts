import { expect, test } from 'vitest'
import { reconcileSource } from './migration.ts'

function exportFile(reps = 8) {
  return {
    name: 'sample.csv',
    text: [
      '\uFEFFWorkout #,Date,Workout,Exercise,Set #,Reps,Weight,Unit',
      '01,2025-01-01,Pull,"Row, wide",1,8,,lb',
      '01,2025-01-01,Pull,"Row, wide",3,' + reps + ',,lb',
      '01,2025-01-01,Pull,"Row, wide",3,' + reps + ',,lb',
      '07,2025-01-02,Rest,,,,,',
    ].join('\r\n'),
  }
}

test('backfilling the seed twice returns one receipt with ordered repeated rows and the empty workout', async () => {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)

  const again = await reconcileSource({}, seed, first.sources)

  expect(again).toEqual(first)
  expect(again.sources).toHaveLength(1)
  expect(again.active?.file).toEqual(seed)
  expect(again.active?.digest).toMatch(/^[a-f0-9]{64}$/)
  expect(again.active?.workouts).toMatchObject([
    {
      id: 'gym-hero:01',
      exercises: [
        {
          name: 'Row, wide',
          sets: [1, 3, 3].map((number) => ({
            number,
            weight: null,
            unit: 'lb',
          })),
        },
      ],
    },
    { id: 'gym-hero:07', exercises: [] },
  ])
})

test('a replacement quarantines only changed workouts and disabling import keeps the original receipts', async () => {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)
  const csv = exportFile(6)

  const replaced = await reconcileSource({ csv }, seed, first.sources)
  const disabled = await reconcileSource({ csv: null }, seed, replaced.sources)

  expect(replaced.active?.file).toEqual(csv)
  expect(replaced.active?.workouts.map((row) => row.id)).toEqual([
    'gym-hero:07',
  ])
  expect(replaced.active?.review).toMatchObject([{ id: 'gym-hero:01' }])
  expect(disabled.active).toBeNull()
  expect(disabled.sources.map((entry) => entry.file)).toEqual([seed, csv])
})

test('backfill preserves source row numbers and quarantines a mismatch with stored history without merging it', async () => {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)
  const prior = first.active?.workouts[0]

  if (!prior) throw new Error('Expected the imported pull workout')

  const result = await reconcileSource(
    {},
    seed,
    [],
    [{ ...prior, title: 'Different' }],
  )

  expect(result.active?.review).toEqual([prior])
  expect(result.active?.rowNumbers).toEqual({ '01': [2, 3, 4], '07': [5] })
  expect(result.active?.workouts.map((row) => row.id)).toEqual(['gym-hero:07'])
})

test('stored JSON with reordered object keys still matches the same workout', async () => {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)
  const stored = first.active?.workouts.map(({ title, ...row }) => ({
    title,
    ...row,
  }))

  const result = await reconcileSource({}, seed, [], stored)

  expect(result.active?.review).toEqual([])
  expect(result.active?.workouts).toEqual(first.active?.workouts)
})
