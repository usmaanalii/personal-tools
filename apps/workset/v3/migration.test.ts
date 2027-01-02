import { expect, test } from 'vitest'
import { reconcileSource, reviewImport } from './migration.ts'
import { buildRecovery, restoreImports, restoreRollback } from './recovery.ts'

test('rollback refuses a changed import file before returning an archive', async () => {
  const { backup, sources } = await reviewFixture()
  const archive = {
    singleton: { revision: 1, seed: null, settings: {} },
    imported: [],
    journal: {},
  }
  const saved = buildRecovery(backup, { draft: null }, archive, sources)
  const imports = sources.map((source) => ({ ...source, file: exportFile(5) }))
  const feed = { cursor: 0, events: [] }

  await expect(restoreRollback({ ...saved, imports }, feed)).rejects.toThrow(
    /digest/i,
  )
})

test('duplicate stored IDs cannot hide a conflicting workout behind a matching copy', async () => {
  const { seed, sources } = await reviewFixture()
  const original = sources[0]?.workouts[0]

  if (!original) throw new Error('Expected a saved workout')

  const stored = [{ ...original, title: 'Different' }, original]

  await expect(reconcileSource({}, seed, sources, stored)).rejects.toThrow(
    /duplicate stored/i,
  )
})

test('stored history missing from a replacement file stays separate and visible for review', async () => {
  const { seed, sources } = await reviewFixture()
  const stored = sources[0]?.workouts
  const csv = {
    ...seed,
    text: seed.text.split('\r\n').slice(0, -1).join('\r\n'),
  }

  const result = await reconcileSource({ csv }, seed, sources, stored)

  expect(result.unmatched).toEqual([stored?.[1]])
  expect(result.active?.workouts).toEqual([stored?.[0]])
})

test('a duplicated receipt in a backup cannot silently hide later corrections', async () => {
  const { backup, sources, decision } = await reviewFixture()
  const repeated = [...sources, ...reviewImport(sources, decision)]

  expect(() =>
    buildRecovery(backup, { draft: null }, undefined, repeated),
  ).toThrow(/duplicate import/i)
})

test('restore quarantines a stored mismatch even after a previous file review', async () => {
  const { seed, sources, decision, backup } = await reviewFixture()
  const archive = {
    singleton: { revision: 1, seed: null, settings: {} },
    imported: [
      { id: decision.workoutId, position: 1, record: { title: 'Different' } },
    ],
    journal: {},
  }

  const saved = buildRecovery(
    backup,
    { draft: null },
    archive,
    reviewImport(sources, decision),
  )

  const result = await restoreImports(saved, seed)

  expect(result.active?.review).toEqual([sources[0]?.workouts[0]])
  expect(result.active?.workouts.map(({ id }) => id)).toEqual(['gym-hero:07'])
})

test('a modified source file cannot replace a saved receipt during restore', async () => {
  const { seed, sources, backup } = await reviewFixture()
  const saved = buildRecovery(backup, { draft: null }, undefined, sources)
  const imports = saved.imports?.map((item) => ({
    ...item,
    file: exportFile(5),
  }))

  await expect(restoreImports({ ...saved, imports }, seed)).rejects.toThrow(
    /digest/i,
  )
})

test('restoring a backup replays the original files and reviewed mapping in order', async () => {
  const { seed, sources, decision, backup } = await reviewFixture()
  const mapped = reviewImport(sources, {
    ...decision,
    mappings: { 'gym-hero:01:exercise:1': 'row:wide' },
  })

  const next = await reconcileSource({ csv: exportFile(6) }, seed, mapped)
  const saved = buildRecovery(backup, { draft: null }, undefined, next.sources)

  const result = await restoreImports(JSON.parse(JSON.stringify(saved)), seed)

  expect(result.sources).toEqual(next.sources)
  expect(result.active?.workouts[0]?.exercises[0]?.variantId).toBe('row:wide')
})

test('a review cannot exclude a workout absent from its source file', async () => {
  const { sources, decision } = await reviewFixture()
  const missing = { ...decision, workoutId: 'gym-hero:99', include: false }

  expect(() => reviewImport(sources, missing)).toThrow(/workout/i)
})

test('a mapping to an exercise outside the reviewed workout is rejected', async () => {
  const { sources, decision } = await reviewFixture()
  const mappings = { 'gym-hero:01:exercise:1': 'row:wide' }

  expect(() =>
    reviewImport(sources, {
      ...decision,
      workoutId: 'gym-hero:07',
      mappings,
    }),
  ).toThrow(/exercise/i)
})

test('a stale review cannot overwrite a newer decision about the same workout', async () => {
  const { sources, decision } = await reviewFixture()
  const accepted = reviewImport(sources, decision)

  expect(() => reviewImport(accepted, { ...decision, include: false })).toThrow(
    /stale/i,
  )
})

async function reviewFixture() {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)

  if (!first.active) throw new Error('Expected seed history')

  const decision = {
    digest: first.active.digest,
    workoutId: 'gym-hero:01',
    base: 0,
    include: true,
    mappings: {},
  }

  const backup = { version: 1, csv: seed, workouts: [], familyOverrides: {} }

  return { seed, sources: first.sources, decision, backup }
}

test('excluding an earlier decision preserves both revisions and accounts for the omitted rows', async () => {
  const { seed, sources, decision } = await reviewFixture()
  const accepted = reviewImport(sources, decision)
  const exclude = { ...decision, base: 1, include: false }

  const result = await reconcileSource(
    {},
    seed,
    reviewImport(accepted, exclude),
  )

  expect(result.active?.decisions).toEqual([decision, exclude])
  expect(result.active?.excluded).toEqual([sources[0]?.workouts[0]])
  expect(result.active?.workouts.map(({ id }) => id)).toEqual(['gym-hero:07'])
  expect(result.active?.review).toEqual([])
})

test('review accepts a changed workout with a corrected mapping and preserves both versions', async () => {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)
  const csv = exportFile(6)
  const changed = await reconcileSource({ csv }, seed, first.sources)
  const workout = changed.active?.review[0]
  const exercise = workout?.exercises[0]

  if (!changed.active || !workout || !exercise)
    throw new Error('Expected a changed row')

  const decision = {
    digest: changed.active.digest,
    workoutId: workout.id,
    base: 0,
    include: true,
    mappings: { [exercise.id]: 'row:wide' },
  }

  const reviewed = reviewImport(changed.sources, decision)
  const result = await reconcileSource({ csv }, seed, reviewed)

  expect(result.active?.review).toEqual([])
  expect(result.active?.workouts[0]?.exercises[0]).toEqual({
    ...exercise,
    variantId: 'row:wide',
  })
  expect(result.active?.decisions).toEqual([decision])
  expect(result.sources[1]?.workouts[0]).toEqual(workout)
  expect(changed.active.review[0]?.exercises[0]?.variantId).toBe('Row, wide')
})

test('two indistinguishable IDs in the first file both require review', async () => {
  const seed = exportFile()
  const csv = { ...seed, text: seed.text + '\r\n08,2025-01-02,Rest,,,,,' }

  const result = await reconcileSource({ csv }, seed)

  expect(result.active?.review.map(({ id }) => id)).toEqual([
    'gym-hero:07',
    'gym-hero:08',
  ])
  expect(result.active?.workouts.map(({ id }) => id)).toEqual(['gym-hero:01'])
})

test('restoring a setup chosen before duplicate review keeps the possible match out of active workouts', async () => {
  const { seed, sources, backup } = await reviewFixture()
  const csv = { ...seed, text: seed.text.replaceAll('\r\n01,', '\r\n12,') }
  const next = await reconcileSource({ csv }, seed, sources)
  const row = next.active?.review[0]
  const exercise = row?.exercises[0]

  if (!next.active || !row || !exercise) throw new Error('Expected a duplicate')

  const reviewed = reviewImport(next.sources, {
    digest: next.active.digest,
    workoutId: row.id,
    base: 0,
    include: true,
    pendingDuplicate: true,
    mappings: { [exercise.id]: 'row:wide' },
  })
  const saved = buildRecovery(
    { ...backup, csv },
    { draft: null },
    undefined,
    reviewed,
  )

  const result = await restoreImports(saved, seed)

  expect(result.active?.review).toEqual([row])
  expect(result.active?.workouts.map((item) => item.id)).toEqual([
    'gym-hero:07',
  ])
})

test('a later export links the renumbered copy under review to its original workout number', async () => {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)
  const text = seed.text.replaceAll('\r\n01,', '\r\n12,')
  const csv = { ...seed, text }
  const second = await reconcileSource({ csv }, seed, first.sources)
  const next = { ...seed, text: text + '\r\n' }

  const result = await reconcileSource({ csv: next }, seed, second.sources)

  expect(result.active?.review.map(({ id }) => id)).toEqual(['gym-hero:12'])
  expect(result.active?.possibleDuplicates).toEqual(new Map([['12', '01']]))
})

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

test('a renumbered copy goes to review while a distinct new workout stays active', async () => {
  const seed = exportFile()
  const first = await reconcileSource({}, seed)
  const csv = {
    ...seed,
    text:
      seed.text.replaceAll('\r\n01,', '\r\n12,') +
      '\r\n13,2025-01-03,Pull,"Row, wide",1,8,,lb',
  }

  const result = await reconcileSource({ csv }, seed, first.sources)

  expect(result.active?.review.map(({ id }) => id)).toEqual(['gym-hero:12'])
  expect(result.active?.workouts.map(({ id }) => id)).toEqual([
    'gym-hero:07',
    'gym-hero:13',
  ])
})
