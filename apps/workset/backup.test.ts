import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { validateBackup, validateRecords } from './backup.ts'
import { createDraft } from './draft.ts'
import { enqueue, getTraining, journalSchema } from './v3/journal.ts'
import { buildRevision, startWorkout, upper } from './v3/plan.ts'
import { isValidSync } from './v3/rehearsal/validation.ts'
import {
  buildRecovery,
  restoreRecovery,
  restoreRollback,
} from './v3/recovery.ts'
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

async function recoveryFixture() {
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

  return { copy, archive, synced, draft }
}

const databaseTest = test.runIf(process.env['WORKSET_POPULATED'] === '1')

function runCutover(checks: string, variables: string[] = [], before = '') {
  const input = [
    readFileSync('v3/rehearsal/roles.sql', 'utf8'),
    readFileSync(
      '../../supabase/migrations/20261229075206_workset_training_sync.sql',
      'utf8',
    ),
    readFileSync(
      '../../supabase/migrations/20261229184831_workset_owner_sync.sql',
      'utf8',
    ),
    before,
    readFileSync('v3/rehearsal/journal.sql', 'utf8'),
    checks,
  ].join('\n')

  return execFileSync(
    'docker',
    [
      'run',
      '--rm',
      '-i',
      '--network',
      'none',
      '--user',
      'postgres',
      '--entrypoint',
      'sh',
      'public.ecr.aws/supabase/postgres:17.12.0.006',
      '-ec',
      `initdb -D /tmp/workset -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D /tmp/workset -l /tmp/start.log -o "-k /tmp -h ''" -w start >/dev/null || { cat /tmp/start.log; exit 1; }
exec psql -h /tmp -XqAt -v ON_ERROR_STOP=1 "$@"`,
      'sh',
      ...variables.flatMap((item) => ['-v', item]),
    ],
    { input, encoding: 'utf8', stdio: 'pipe' },
  )
}

databaseTest(
  'the populated archive rehearsal refuses orphaned workouts before the switch',
  { timeout: 60_000 },
  () => {
    const before = `insert into public.prototype_workset__workouts(id, source, record)
    values ('old', 'local', '{"id":"old","source":"local","date":"2025-04-05","title":"Pull","exercises":[]}');`

    expect(() => runCutover('', [], before)).toThrow(
      'Requires an empty Workset database',
    )
  },
)

function exportPopulatedArchive() {
  const { version, ...backup } = modernBackup()
  const previous = first(legacyBackup().workouts)
  const records = {
    ...backup,
    workouts: [
      ...backup.workouts,
      { ...previous, id: 'local:0', title: 'Earlier workout' },
    ],
  }

  const empty = journalSchema.parse({})
  const draft = startWorkout(upper)
  const results = draft.plan.lift.targets.map(({ id, kg }) => ({
    target: id,
    kg,
    reps: 8,
    at: draft.started,
    equipment: draft.plan.lift.equipment,
    drops: [],
  }))

  const finish = buildRevision({ ...draft, results })
  const request = first(
    enqueue(empty, {
      ...getTraining(empty),
      revisions: [finish],
    }).pending,
  )

  const output = runCutover(
    readFileSync('v3/rehearsal/populated.sql', 'utf8'),
    [
      `workset_fixture=${JSON.stringify(records)}`,
      `finish=${JSON.stringify(request)}`,
    ],
  )

  const { snapshot, feed, saved, retried } = z
    .strictObject({
      snapshot: z.record(z.string(), z.json()),
      feed: z.json(),
      saved: z.json(),
      retried: z.json(),
    })
    .parse(JSON.parse(output))

  return { snapshot, feed, saved, retried, version, records, request, finish }
}

databaseTest(
  'a populated archive restores its plan, workouts, import, device draft and one later finish after retry',
  { timeout: 60_000 },
  async () => {
    const {
      snapshot,
      feed,
      saved,
      retried,
      version,
      records,
      request,
      finish,
    } = exportPopulatedArchive()
    const { workouts, ...settings } = records
    const device = { draft: createDraft('gym:1') }

    const restored = await restoreRollback(
      JSON.parse(JSON.stringify({ ...snapshot, device })),
      feed,
    )
    const again = await restoreRollback(restored, feed)

    expect(isValidSync(JSON.stringify({ since: 0, request }))).toBe(true)
    expect(saved).toEqual({ receipt: 1, head: 1, events: [request] })
    expect(retried).toEqual(saved)
    expect(again).toEqual(restored)
    expect(restored.records).toEqual(validateBackup({ version, ...records }))
    expect(restored.records.workouts.map(({ id }) => id)).toEqual(
      workouts.map(({ id }) => id),
    )
    expect(restored.device).toEqual(device)
    expect(restored.archive.singleton).toEqual({
      revision: 1,
      settings,
      seed: 'synthetic-gzip',
    })
    expect(restored.archive.imported).toEqual([
      {
        id: 'gym-hero:7',
        position: 2,
        record: {
          id: 'gym-hero:7',
          source: 'imported',
          date: '2025-01-01',
          title: 'Pull',
          exercises: [],
        },
      },
    ])
    expect(getTraining(restored.archive.journal).revisions).toEqual([finish])
  },
)

async function buildRestoreFixture() {
  const { snapshot, feed, records, request, saved } = exportPopulatedArchive()
  const { archive } = await restoreRollback(
    { ...snapshot, device: { draft: null } },
    feed,
  )
  // The app fills legacy defaults. Restore the source rows with missing fields intact.
  const { workouts } = z
    .object({ workouts: z.array(z.json()) })
    .parse(snapshot['records'])
  const restore = {
    singleton: archive.singleton,
    workouts,
    imported: archive.imported,
    events: archive.journal.accepted,
  }

  return { restore, records, request, saved }
}

databaseTest(
  'owner and Site read the same populated archive and committed finish in a second database before retry',
  { timeout: 60_000 },
  async () => {
    const { restore, records, request, saved } = await buildRestoreFixture()

    const output = runCutover(
      readFileSync('v3/rehearsal/populated.sql', 'utf8'),
      [
        `restore=${JSON.stringify(restore)}`,
        `finish=${JSON.stringify(request)}`,
      ],
    )

    const expected = {
      archive: {
        revision: 1,
        data: records,
      },
      imported: restore.imported,
      journal: { head: 1, receipt: null, events: [request] },
    }

    expect(JSON.parse(output)).toEqual({
      owner: { ...expected, seed: restore.singleton.seed },
      site: expected,
      retried: saved,
    })

    const destination = process.env['WORKSET_SYNTHETIC_EXPORT']

    if (destination)
      writeFileSync(destination, JSON.stringify(restore), {
        flag: 'wx',
        mode: 0o600,
      })
  },
)

databaseTest(
  'database rollback refuses a later feed that drops the saved finish',
  { timeout: 60_000 },
  async () => {
    const { restore, request } = await buildRestoreFixture()

    expect(() =>
      runCutover(readFileSync('v3/rehearsal/populated.sql', 'utf8'), [
        `restore=${JSON.stringify(restore)}`,
        `finish=${JSON.stringify(request)}`,
        'later_feed={"events":[],"cursor":0}',
      ]),
    ).toThrow('Journal history differs from snapshot')
  },
)

test.runIf(process.env['WORKSET_SYNTHETIC_ROLLBACK'])(
  'rollback replays the browser feed after the original snapshot and returns the original receipt',
  { timeout: 60_000 },
  async () => {
    const directory = process.env['WORKSET_SYNTHETIC_ROLLBACK']
    const restore = z
      .strictObject({
        singleton: z.looseObject({ settings: z.record(z.string(), z.json()) }),
        workouts: z.array(z.json()),
        imported: z.array(z.json()),
        events: z.tuple([z.json()]),
      })
      .parse(JSON.parse(readFileSync(`${directory}/restore.json`, 'utf8')))
    const feed: unknown = JSON.parse(
      readFileSync(`${directory}/feed.json`, 'utf8'),
    )
    const records = {
      ...restore.singleton.settings,
      workouts: restore.workouts,
    }
    const { archive } = await restoreRollback(
      {
        version: 3,
        records,
        device: { draft: null },
        archive: {
          singleton: restore.singleton,
          imported: restore.imported,
          journal: { accepted: restore.events },
        },
      },
      feed,
    )

    const output = runCutover(
      readFileSync('v3/rehearsal/populated.sql', 'utf8'),
      [
        `restore=${JSON.stringify(restore)}`,
        `finish=${JSON.stringify(restore.events[0])}`,
        `later_feed=${JSON.stringify(feed)}`,
      ],
    )

    const events = archive.journal.accepted
    const expected = {
      archive: { revision: 1, data: records },
      imported: archive.imported,
      journal: { head: 3, receipt: null, events },
    }

    expect(JSON.parse(output)).toEqual({
      owner: { ...expected, seed: archive.singleton.seed },
      site: expected,
      retried: { head: 3, receipt: 1, events },
    })
  },
)

test('recovery retains the protected source, accepted receipt and pending draft edit together', async () => {
  const { copy, archive } = await recoveryFixture()

  const restored = restoreRecovery(JSON.parse(JSON.stringify(copy)))

  expect(restored.archive).toEqual(archive)
})

test('rollback restores a later finish once and keeps the competing draft for review', async () => {
  const { enqueue, getTraining } = await import('./v3/journal.ts')
  const { buildRevision } = await import('./v3/plan.ts')
  const { copy, synced, draft } = await recoveryFixture()
  const finish = buildRevision(draft)
  const later = enqueue(synced, {
    ...getTraining(synced),
    draft: null,
    revisions: [finish],
  })
  const feed = { cursor: 2, events: [...synced.accepted, ...later.pending] }

  const restored = await restoreRollback(JSON.parse(JSON.stringify(copy)), feed)
  const again = await restoreRollback(restored, feed)
  const training = getTraining(again.archive.journal)

  expect(again).toEqual(restored)
  expect(training.revisions).toEqual([finish])
  expect(training.draft).toBeNull()
  expect(training.conflicts.map((item) => item.draft)).toEqual([
    { ...draft, restSeconds: 90 },
  ])
})

test('rollback keeps the whole snapshot when the device edit is still pending', async () => {
  const { copy, synced } = await recoveryFixture()
  const feed = { cursor: 1, events: synced.accepted }

  const restored = await restoreRollback(JSON.parse(JSON.stringify(copy)), feed)

  expect(restored).toEqual(copy)
})

test('rollback rejects two changes to the same draft in a single receipt', async () => {
  const { copy, archive, synced } = await recoveryFixture()
  const id = crypto.randomUUID()
  const repeated = archive.journal.pending.map(({ changes }) => ({
    id,
    changes: [...changes, ...changes.map((item) => ({ ...item, base: id }))],
  }))
  const feed = { cursor: 2, events: [...synced.accepted, ...repeated] }

  await expect(restoreRollback(copy, feed)).rejects.toThrow(/base/i)
})

test('rollback refuses a broken local draft chain before treating it as a sync conflict', async () => {
  const { copy, archive, synced } = await recoveryFixture()
  const pending = archive.journal.pending.map(({ id, changes }) => ({
    id,
    changes: changes.map((change) => ({ ...change, base: null })),
  }))
  const journal = { ...archive.journal, pending }
  const broken = { ...copy, archive: { ...archive, journal } }
  const feed = { cursor: 1, events: synced.accepted }

  await expect(restoreRollback(broken, feed)).rejects.toThrow(/base/i)
})

test('rollback clears an acknowledged draft from the queue without losing the edit', async () => {
  const { getTraining } = await import('./v3/journal.ts')
  const { copy, archive } = await recoveryFixture()
  const { accepted, pending } = archive.journal
  const events = [...accepted, ...pending]

  const restored = await restoreRollback(copy, { cursor: 2, events })

  expect(restored.archive.journal.accepted).toEqual(events)
  expect(restored.archive.journal.pending).toEqual([])
  expect(getTraining(restored.archive.journal).draft?.restSeconds).toBe(90)
})

test('rollback rejects a draft change based on a missing revision', async () => {
  const { copy, synced, archive } = await recoveryFixture()
  const stale = archive.journal.pending.map(({ changes }) => ({
    id: crypto.randomUUID(),
    changes: changes.map((change) => ({ ...change, base: null })),
  }))
  const feed = { cursor: 2, events: [...synced.accepted, ...stale] }

  await expect(restoreRollback(copy, feed)).rejects.toThrow(/base/i)
})

test('rollback refuses a repeated receipt in place of a later change', async () => {
  const { copy, synced } = await recoveryFixture()
  const events = [...synced.accepted, ...synced.accepted]

  await expect(restoreRollback(copy, { cursor: 2, events })).rejects.toThrow(
    /duplicate operation/i,
  )
})

test('rollback refuses a different history with the same receipt count', async () => {
  const { copy, synced } = await recoveryFixture()
  const events = synced.accepted.map((event) => ({
    ...event,
    id: crypto.randomUUID(),
  }))

  await expect(restoreRollback(copy, { cursor: 1, events })).rejects.toThrow(
    /history/i,
  )
})

test('rollback rejects a feed missing the last acknowledged operation', async () => {
  const { copy, synced } = await recoveryFixture()
  const feed = { cursor: 2, events: synced.accepted }

  await expect(restoreRollback(copy, feed)).rejects.toThrow(/incomplete/i)
})
