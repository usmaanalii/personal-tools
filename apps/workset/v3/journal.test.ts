import { expect, test } from 'vitest'
import { z } from 'zod'
import { createSyncForwarder, isValidSync } from './rehearsal/validation.ts'
import { type Adjustment, buildRevision, startWorkout, upper } from './plan.ts'
import { getPosition, getWorkout } from './rounds.ts'
import {
  enqueue,
  getTraining,
  journalSchema,
  receive,
  resolveFinish,
  undoFinish,
} from './journal.ts'

function finishRequest(value: unknown, since = 0) {
  return recordRequest(`workout:${upper.id}`, value, since)
}

test('a self-consistent finish cannot prescribe its own starting load', () => {
  const targets = upper.lift.targets.map((row) => ({ ...row, kg: 100 }))
  const plan = { ...upper, lift: { ...upper.lift, targets } }
  const changed = buildRevision(startWorkout(plan))

  expect(isValidSync(finishRequest(changed))).toBe(false)
})

function configuredHistory() {
  const empty = journalSchema.parse({})
  const configured = [
    {
      equipment: upper.lift.equipment,
      prescription: 'saved-pull',
      kg: 60,
    },
  ]
  const change = enqueue(empty, { ...getTraining(empty), configured })
  const updated = {
    ...upper,
    lift: {
      ...upper.lift,
      prescription: 'saved-pull',
      targets: upper.lift.targets.map((row) => ({ ...row, kg: 60 })),
    },
  }

  return { accepted: change.pending, updated }
}

test('only the accepted setup supplies the next starting weight', () => {
  const { accepted, updated } = configuredHistory()
  const original = finishRequest(buildRevision(startWorkout(upper)))
  const current = finishRequest(buildRevision(startWorkout(updated)))

  expect(isValidSync(current, accepted)).toBe(true)
  expect(isValidSync(original, accepted)).toBe(false)
})

test('a draft cannot introduce an unapproved setup before finishing', () => {
  const { updated } = configuredHistory()
  const empty = journalSchema.parse({})
  const draft = startWorkout(updated)
  const [request] = enqueue(empty, { ...getTraining(empty), draft }).pending

  expect(isValidSync(JSON.stringify({ since: 0, request }))).toBe(false)
})

test('a resumed workout keeps the original prescription after a later setup change', () => {
  const { accepted, updated } = configuredHistory()
  const empty = journalSchema.parse({})
  const draft = startWorkout(upper)
  const started = enqueue(empty, { ...getTraining(empty), draft })
  const history = [...started.pending, ...accepted]

  expect(isValidSync(finishRequest(buildRevision(draft)), history)).toBe(true)
  expect(
    isValidSync(finishRequest(buildRevision(startWorkout(updated))), history),
  ).toBe(false)
})

test('a correction keeps its own prescription after the next workout opens', () => {
  const empty = journalSchema.parse({})
  const saved = buildRevision(startWorkout(upper))
  const { pending } = enqueue(empty, {
    ...getTraining(empty),
    revisions: [saved],
  })

  const correction = buildRevision(saved, saved)

  expect(isValidSync(finishRequest(correction), pending)).toBe(true)
})

test('a one-off load requires the matching accepted adjustment', () => {
  const empty = journalSchema.parse({})
  const choice = {
    slot: upper.lift.slot,
    kg: 45,
    original: 50,
    revision: 1,
    source: 'pull-v1:1',
    policy: 'resume_unadjusted',
  } satisfies Adjustment

  const selected = enqueue(empty, { ...getTraining(empty), choices: [choice] })
  const adjusted = finishRequest(buildRevision(startWorkout(upper, choice)))

  expect(isValidSync(adjusted, selected.pending)).toBe(true)
  expect(isValidSync(adjusted)).toBe(false)
})

test('a remote skip prevents replaying intermediate drafts of an offline finish', () => {
  const { empty, remote, finish } = competingSkip()
  const initial = getTraining(empty)
  const started = enqueue(empty, { ...initial, draft: startWorkout(upper) })
  const local = enqueue(started, { ...initial, revisions: [finish] })

  const merged = receive(local, remote.pending)

  expect(merged.pending).toEqual([])
  expect(merged.conflicts.map((copy) => copy.revisions)).toEqual([[finish]])
})

test('warm-ups are accepted with Ask each time and rejected with Off', () => {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const preferences = {
    ...initial.preferences,
    warmups: 'Ask each time',
  } satisfies typeof initial.preferences

  const enabled = enqueue(empty, { ...initial, preferences })
  const session = startWorkout({ ...upper, warmups: true })
  const request = finishRequest(buildRevision(session))

  expect(isValidSync(request)).toBe(false)
  expect(isValidSync(request, enabled.pending)).toBe(true)
})

test('a recalculated finish cannot replace the planned secondary exercise targets', () => {
  const draft = startWorkout(upper)
  const extras = draft.extras.map((entry) => ({
    ...entry,
    targets: entry.targets.map((row) => ({ ...row, kg: 100 })),
  }))

  const changed = buildRevision({ ...draft, extras })

  expect(isValidSync(finishRequest(changed))).toBe(false)
})

test('a skip is accepted for the scheduled round and rejected for a different round', () => {
  const { skip } = competingSkip()

  expect(isValidSync(finishRequest(skip))).toBe(true)
  expect(isValidSync(finishRequest({ ...skip, round: 10 }))).toBe(false)
})

test('unreadable history returns 502 without forwarding the finish', async () => {
  const forwardSync = createSyncForwarder()
  const body = finishRequest(buildRevision(startWorkout(upper)))
  const calls: string[] = []

  const response = await forwardSync(body, async (payload) => {
    calls.push(payload)

    return new Response('invalid')
  })

  expect(response.status).toBe(502)
  expect(calls).toEqual([JSON.stringify({ since: 0 })])
})

function historyOfDefaults(count: number) {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)

  return Array.from({ length: count }, (_, i) => i).reduce(
    (journal, i) =>
      enqueue(journal, {
        ...initial,
        preferences: { ...initial.preferences, seconds: 100 + i },
      }),
    empty,
  ).pending
}

function journalServer(events: ReturnType<typeof historyOfDefaults>) {
  const reads: number[] = []
  const writes: string[] = []

  async function send(body: string) {
    const input: unknown = JSON.parse(body)

    if (input && typeof input === 'object' && 'request' in input) {
      writes.push(body)

      return new Response(null, { status: 201 })
    }

    const { since } = z
      .strictObject({ since: z.int().nonnegative() })
      .parse(input)
    reads.push(since)

    return Response.json({
      head: events.length,
      receipt: null,
      events: events.slice(since, since + 50),
    })
  }

  return { send, reads, writes }
}

test('after 51 records a second save reads only the new event', async () => {
  const forwardSync = createSyncForwarder()
  const events = historyOfDefaults(52)
  const server = journalServer(events.slice(0, 51))
  const next = journalServer(events)
  const body = JSON.stringify({ since: 51, request: events.at(-1) })
  const finish = finishRequest(buildRevision(startWorkout(upper)), 52)

  await forwardSync(body, server.send)
  await forwardSync(finish, next.send)

  expect(server.reads).toEqual([0, 50])
  expect(server.writes).toEqual([body])
  expect(next.reads).toEqual([51])
  expect(next.writes).toEqual([finish])
})

function recordRequest(key: string, value: unknown, since = 0) {
  return JSON.stringify({
    since,
    request: {
      id: crypto.randomUUID(),
      changes: [{ key, value, base: null }],
    },
  })
}

test('only recognised training fields with valid values can enter the journal', () => {
  const { preferences } = getTraining(journalSchema.parse({}))

  expect(isValidSync(recordRequest('preferences', preferences))).toBe(true)
  expect(isValidSync(recordRequest('preferences', { seconds: -1 }))).toBe(false)
  expect(isValidSync(recordRequest('revisions', []))).toBe(false)
  expect(isValidSync(recordRequest('unrecognised', null))).toBe(false)
})

test('saving a setup preserves earlier prescriptions and requires a weight on that machine', () => {
  const { accepted } = configuredHistory()
  const { configured } = getTraining(journalSchema.parse({ accepted }))
  const next = {
    prescription: crypto.randomUUID(),
    equipment: upper.lift.equipment,
    kg: 55,
  }

  expect(
    isValidSync(recordRequest('configured', [...configured, next]), accepted),
  ).toBe(true)
  expect(isValidSync(recordRequest('configured', [next]), accepted)).toBe(false)
  expect(isValidSync(recordRequest('configured', null), accepted)).toBe(false)
  expect(isValidSync(recordRequest('configured', [{ ...next, kg: 53 }]))).toBe(
    false,
  )
  expect(
    isValidSync(recordRequest('configured', [{ ...next, after: 'stale' }])),
  ).toBe(false)
})

test('pulldown setup rejects a rack, changed exercise and incompatible handle grip', () => {
  const save = (equipment: unknown) =>
    isValidSync(
      recordRequest('configured', [
        { prescription: crypto.randomUUID(), equipment, kg: 50 },
      ]),
    )

  const { equipment } = upper.lift

  expect(save({ ...equipment, station: 'rack' })).toBe(false)
  expect(save({ ...equipment, exercise: 'squat' })).toBe(false)
  expect(save({ ...equipment, attachment: 'parallel' })).toBe(false)
  expect(save({ ...equipment, attachment: 'parallel', width: 'Close' })).toBe(
    true,
  )
})

function adjustment() {
  return {
    slot: upper.lift.slot,
    kg: 45,
    original: 50,
    revision: 1,
    unit: 'kg',
    affected: upper.lift.targets.map(({ id }) => id),
    source: 'pull-v1:1',
    policy: 'resume_unadjusted',
  } satisfies Adjustment
}

test('a new adjustment must match the current target, source, revision and affected sets', () => {
  const choice = adjustment()
  const save = (value: unknown) =>
    isValidSync(recordRequest('choices', [value]))

  expect(save(choice)).toBe(true)
  expect(save({ ...choice, source: 'old' })).toBe(false)
  expect(save({ ...choice, original: 90 })).toBe(false)
  expect(save({ ...choice, affected: [] })).toBe(false)
  expect(save({ ...choice, revision: 2 })).toBe(false)
  expect(save({ ...choice, kg: 46 })).toBe(false)
})

test('discarding an adjustment can only cancel the existing choice unchanged', () => {
  const choice = adjustment()
  const empty = journalSchema.parse({})
  const { pending } = enqueue(empty, {
    ...getTraining(empty),
    choices: [choice],
  })

  const cancelled = { ...choice, revision: 2, cancelled: true }

  expect(
    isValidSync(recordRequest('choices', [choice, cancelled]), pending),
  ).toBe(true)
  expect(
    isValidSync(
      recordRequest('choices', [choice, { ...cancelled, kg: 55 }]),
      pending,
    ),
  ).toBe(false)
  expect(
    isValidSync(recordRequest('choices', [{ ...choice, cancelled: true }])),
  ).toBe(false)
})

test('an adjustment using available weights must match the selected stack and inventory', () => {
  const choice = adjustment()
  const selection = {
    ids: choice.affected,
    calculated: 46,
    stack: 45,
    addition: 0,
    version: 1,
  }

  const save = (item: typeof selection) =>
    isValidSync(recordRequest('choices', [{ ...choice, selection: item }]))

  expect(save(selection)).toBe(true)
  expect(save({ ...selection, stack: 47.5 })).toBe(false)
  expect(save({ ...selection, version: 2 })).toBe(false)
  expect(save({ ...selection, ids: [] })).toBe(false)
})

test('only optional fields can be cleared without a replacement value', () => {
  expect(isValidSync(recordRequest('preferences', null))).toBe(false)
  expect(isValidSync(recordRequest('blocks', null))).toBe(false)
  expect(isValidSync(recordRequest('freestyle', null))).toBe(true)
  expect(isValidSync(recordRequest('next', null))).toBe(true)
})

test('a new progression rule appends one version without rewriting the existing rule', () => {
  const empty = journalSchema.parse({})
  const { slot, group, rule } = upper.lift
  const first = { slot, group, round: 5, rule: { ...rule, version: 2 } }
  const { pending } = enqueue(empty, { ...getTraining(empty), rules: [first] })
  const second = { ...first, rule: { ...rule, version: 3 } }

  expect(isValidSync(recordRequest('rules', [first, second]), pending)).toBe(
    true,
  )
  expect(isValidSync(recordRequest('rules', [second]), pending)).toBe(false)
  expect(isValidSync(recordRequest('rules', [first, first]), pending)).toBe(
    false,
  )
})

test('saved blocks, closures and freestyle sessions cannot be cleared with empty lists', () => {
  const empty = journalSchema.parse({})
  const blocks = [
    {
      id: 'one',
      name: 'Base',
      target: 5,
      effective: 1,
      days: [{ id: 'day', name: 'Day', lifts: [upper.lift] }],
    },
  ]

  const closed = [{ id: 'one', name: 'Base', round: 5, at: 10 }]
  const sessions = [
    {
      id: 'trial',
      after: 'one',
      started: 11,
      finished: 12,
      date: '2026-12-01',
      zone: 'UTC',
      trials: [],
    },
  ]

  const { pending } = enqueue(empty, {
    ...getTraining(empty),
    blocks,
    closed,
    sessions,
  })

  expect(isValidSync(recordRequest('blocks', []), pending)).toBe(false)
  expect(isValidSync(recordRequest('closed', []), pending)).toBe(false)
  expect(isValidSync(recordRequest('sessions', []), pending)).toBe(false)
})

test('only a recorded workout can receive an explicit deletion', () => {
  const { remote, skip } = competingSkip()
  const synced = receive(journalSchema.parse({}), remote.pending)
  const [request] = enqueue(synced, getTraining(synced), skip.id).pending

  expect(isValidSync(finishRequest(null))).toBe(false)
  expect(
    isValidSync(JSON.stringify({ since: 1, request }), synced.accepted),
  ).toBe(true)
})

test('a repeated event is rejected and the next read resumes at the last confirmed cursor', async () => {
  const forward = createSyncForwarder()
  const events = historyOfDefaults(2)
  const first = journalServer(events.slice(0, 1))
  const repeated = journalServer([...events, ...events])
  const restored = journalServer(events)
  const body = finishRequest(buildRevision(startWorkout(upper)))
  await forward(body, first.send)

  const invalid = await forward(body, repeated.send)
  await forward(body, restored.send)

  expect(invalid.status).toBe(502)
  expect(repeated.writes).toEqual([])
  expect(restored.reads).toEqual([1])
})

test('a missing parent in a later page prevents a write and keeps the earlier history usable', async () => {
  const forward = createSyncForwarder()
  const events = historyOfDefaults(3)
  const first = journalServer(events.slice(0, 1))
  const gap = journalServer(events.filter((_, index) => index !== 1))
  const recovered = journalServer(events)
  const body = finishRequest(buildRevision(startWorkout(upper)))
  await forward(body, first.send)

  const invalid = await forward(body, gap.send)
  await forward(body, recovered.send)

  expect(invalid.status).toBe(502)
  expect(gap.writes).toEqual([])
  expect(recovered.reads).toEqual([1])
})

test('a correction uses the original prescription when only later events are fetched', async () => {
  const forward = createSyncForwarder()
  const empty = journalSchema.parse({})
  const saved = buildRevision(startWorkout(upper))
  const first = enqueue(empty, { ...getTraining(empty), revisions: [saved] })
  const recent = historyOfDefaults(1)
  const initial = journalServer(first.pending)
  const later = journalServer([...first.pending, ...recent])
  const current = receive(empty, [...first.pending, ...recent])
  const correction = buildRevision(saved, saved)
  const [request] = enqueue(current, {
    ...getTraining(current),
    revisions: [correction],
  }).pending

  const body = JSON.stringify({ since: 2, request })
  await forward(finishRequest(saved), initial.send)

  const response = await forward(body, later.send)

  expect(response.status).toBe(201)
  expect(later.reads).toEqual([1])
  expect(later.writes).toEqual([body])
})

test('a shrinking head mid-read cannot publish an incomplete history', async () => {
  const forward = createSyncForwarder()
  const events = historyOfDefaults(51)
  const first = journalServer(events)
  const shortened = journalServer(events.slice(0, 50))
  const body = JSON.stringify({ since: 50, request: events.at(-1) })

  const response = await forward(body, (payload) =>
    first.reads.length ? shortened.send(payload) : first.send(payload),
  )

  expect(response.status).toBe(502)
  expect(shortened.writes).toEqual([])
})

test('a cached retry still checks access and forwards the same request after access returns', async () => {
  const forward = createSyncForwarder()
  const events = historyOfDefaults(1)
  const server = journalServer(events)
  const retry = JSON.stringify({ since: 0, request: events[0] })
  await forward(retry, server.send)

  const denied = await forward(
    retry,
    async () => new Response(null, { status: 403 }),
  )

  const accepted = await forward(retry, server.send)

  expect(denied.status).toBe(403)
  expect(accepted.status).toBe(201)
  expect(server.reads).toEqual([0, 1])
  expect(server.writes).toEqual([retry, retry])
})

test('an overlapping older read cannot roll back the cursor or send a stale write', async () => {
  const forward = createSyncForwarder()
  const events = historyOfDefaults(2)
  const old = journalServer(events.slice(0, 1))
  const current = journalServer(events)
  const body = JSON.stringify({ since: 1, request: events.at(-1) })

  const stale = await forward(body, async (payload) => {
    const response = await old.send(payload)

    if (!old.writes.length) await forward(body, current.send)

    return response
  })

  await forward(body, current.send)

  expect(stale.status).toBe(409)
  expect(old.writes).toEqual([])
  expect(current.reads).toEqual([0, 2])
})

function heavierFinish() {
  const draft = startWorkout(upper)
  const { lift } = draft.plan
  const results = lift.targets.map(({ id }, index) => ({
    target: id,
    kg: index ? 50 : 55,
    reps: 8,
    at: draft.started,
    equipment: lift.equipment,
    drops: [],
  }))

  return buildRevision({ ...draft, results })
}

test('keeping a heavier set accepts only the actual load for that set', () => {
  const finish = heavierFinish()
  const { recommendation } = finish
  const keep = (kg: number) => ({
    ...finish,
    recommendation: {
      ...recommendation,
      decisions: [{ id: 'pull-a', kg, reason: 'Keep the weight I used' }],
      targets: recommendation.targets.map((row) =>
        row.id === 'pull-a' ? { ...row, kg } : row,
      ),
    },
  })

  expect(isValidSync(finishRequest(keep(55)))).toBe(true)
  expect(isValidSync(finishRequest(keep(60)))).toBe(false)
})

test('a manual load between stack positions accepts only an available selection', () => {
  const finish = heavierFinish()
  const { recommendation } = finish
  const choose = (stack: number) => ({
    ...finish,
    recommendation: {
      ...recommendation,
      decisions: [{ id: 'pull-a', kg: 51, reason: 'Choose another weight' }],
      selections: [
        { ids: ['pull-a'], calculated: 51, stack, addition: 0, version: 1 },
      ],
      targets: recommendation.targets.map((row) =>
        row.id === 'pull-a' ? { ...row, kg: stack } : row,
      ),
    },
  })

  expect(isValidSync(finishRequest(choose(50)))).toBe(true)
  expect(isValidSync(finishRequest(choose(51)))).toBe(false)
})

test('a repeated set cannot stand in for another prescribed set', () => {
  const finish = heavierFinish()
  const results = finish.results.map((row) => ({ ...row, target: 'pull-a' }))
  const duplicate = buildRevision({ ...finish, results })

  expect(isValidSync(finishRequest(duplicate))).toBe(false)
})

test('a prescribed set cannot be claimed as an additional set', () => {
  const finish = heavierFinish()
  const results = finish.results.map((row) => ({ ...row, additional: true }))
  const mislabeled = buildRevision({ ...finish, results })

  expect(isValidSync(finishRequest(mislabeled))).toBe(false)
})

test('a changed next load on a second exercise invalidates the finish', () => {
  const finish = buildRevision(startWorkout(upper))
  const extras = finish.extras.map((entry) => ({ ...entry, next: 999 }))

  expect(isValidSync(finishRequest({ ...finish, extras }))).toBe(false)
})

test('a settings save leaves an unchanged finish out of the queue after a round trip', () => {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const saved = buildRevision(startWorkout(upper))
  const queued = enqueue(empty, { ...initial, revisions: [saved] })
  const synced = receive(empty, queued.pending)
  const { number, ...rest } = saved

  const changed = enqueue(synced, {
    ...initial,
    revisions: [{ number, ...rest }],
    preferences: { ...initial.preferences, seconds: 60 },
  })

  expect(
    changed.pending.flatMap((item) => item.changes.map((row) => row.key)),
  ).toEqual(['preferences'])
})

test('a second decision cannot override the same heavier set', () => {
  const finish = heavierFinish()
  const { recommendation } = finish
  const decision = {
    id: 'pull-a',
    kg: 55,
    reason: 'Keep the weight I used',
  }
  const targets = recommendation.targets.map((row) =>
    row.id === decision.id ? { ...row, kg: decision.kg } : row,
  )
  const changed = {
    ...finish,
    recommendation: {
      ...recommendation,
      targets,
      decisions: [decision, decision],
    },
  }

  expect(isValidSync(finishRequest(changed))).toBe(false)
})

test('an unavailable custom weight cannot bypass stack selection', () => {
  const finish = heavierFinish()
  const { recommendation } = finish
  const targets = recommendation.targets.map((row) =>
    row.id === 'pull-a' ? { ...row, kg: 51 } : row,
  )
  const decisions = [{ id: 'pull-a', kg: 51, reason: 'Choose another weight' }]
  const changed = {
    ...finish,
    recommendation: { ...recommendation, targets, decisions },
  }

  expect(isValidSync(finishRequest(changed))).toBe(false)
})

test('the rehearsal rejects a different next load for the same logged sets', () => {
  const finish = buildRevision(startWorkout(upper))
  const { recommendation } = finish
  const targets = recommendation.targets.map((row) => ({ ...row, kg: 100 }))
  const changed = { ...finish, recommendation: { ...recommendation, targets } }

  expect(isValidSync(finishRequest(finish))).toBe(true)
  expect(isValidSync(finishRequest(changed))).toBe(false)
})

test('choosing the offline copy cannot replace a different frozen prescription', () => {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const saved = buildRevision(startWorkout(upper))
  const lift = { ...upper.lift, prescription: 'alternate' }
  const other = buildRevision(startWorkout({ ...upper, lift }))
  const a = enqueue(empty, { ...initial, revisions: [saved] })
  const b = enqueue(empty, { ...initial, revisions: [other] })
  const journal = receive(b, a.pending)
  const conflict = journal.conflicts[0]

  if (!conflict) throw new Error('Expected competing prescriptions')

  expect(() =>
    resolveFinish(journal, conflict.id, saved.operation.id, 'offline'),
  ).toThrow(/prescription/i)
})

test('a settings conflict cannot turn a previously synced workout into a correction', () => {
  const empty = journalSchema.parse({})
  const saved = buildRevision(startWorkout(upper))
  const first = enqueue(empty, { ...getTraining(empty), revisions: [saved] })
  const shared = receive(empty, first.pending)
  const initial = getTraining(shared)
  const a = enqueue(shared, {
    ...initial,
    preferences: { ...initial.preferences, seconds: 120 },
  })
  const b = enqueue(shared, {
    ...initial,
    preferences: { ...initial.preferences, seconds: 60 },
  })

  const journal = receive(a, b.pending)
  const conflict = journal.conflicts[0]

  if (!conflict) throw new Error('Expected competing settings')

  expect(() =>
    resolveFinish(journal, conflict.id, saved.operation.id, 'offline'),
  ).toThrow(/finish/i)
})

test('keeping the synced finish archives the offline snapshot without sending a second finish', () => {
  const { saved, journal, conflict } = competingFinishes()

  const resolved = resolveFinish(
    journal,
    conflict.id,
    saved.operation.id,
    'synced',
  )
  const restored = journalSchema.parse(JSON.parse(JSON.stringify(resolved)))

  expect(restored.reviewed).toEqual([
    { copy: conflict, choice: 'synced', expected: saved.operation.id },
  ])
  expect(restored.pending).toEqual([])
  expect(getTraining(restored).revisions).toEqual([saved])
  expect(getTraining(restored).conflicts).toEqual([])
})

test('a synced draft rejects a replacement that omits its previous revision', () => {
  const empty = journalSchema.parse({})
  const draft = startWorkout(upper)
  const first = enqueue(empty, { ...getTraining(empty), draft })
  const synced = receive(empty, first.pending)
  const unrelated = enqueue(empty, {
    ...getTraining(empty),
    draft: { ...draft, restSeconds: 60 },
  })

  expect(() => receive(synced, unrelated.pending)).toThrow(/base/i)
})

test('a changed acknowledgement cannot discard a pending finish with the same receipt ID', () => {
  const empty = journalSchema.parse({})
  const revision = buildRevision(startWorkout(upper))
  const queued = enqueue(empty, {
    ...getTraining(empty),
    revisions: [revision],
  })
  const changed = queued.pending.map(({ id, changes }) => ({
    id,
    changes: changes.map((item) => ({ ...item, value: null })),
  }))

  expect(() => receive(queued, changed)).toThrow(/receipt/i)
  expect(getTraining(queued).revisions).toEqual([revision])
})

test('a delayed repeat of the same acknowledgement leaves the workout and cursor unchanged', () => {
  const empty = journalSchema.parse({})
  const revision = buildRevision(startWorkout(upper))
  const queued = enqueue(empty, {
    ...getTraining(empty),
    revisions: [revision],
  })
  const saved = receive(queued, queued.pending)

  const again = receive(saved, queued.pending)

  expect(again).toEqual(saved)
  expect(getTraining(again).revisions).toEqual([revision])
})

function competingFinishes() {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const draft = startWorkout(upper)
  const saved = buildRevision(draft)
  const other = buildRevision({ ...draft, restSeconds: 60 })
  const a = enqueue(empty, { ...initial, revisions: [saved] })
  const b = enqueue(empty, { ...initial, revisions: [other] })
  const journal = receive(b, a.pending)
  const conflict = journal.conflicts[0]

  if (!conflict) throw new Error('Expected competing finishes')

  return { saved, other, journal, conflict }
}

test('choosing the offline finish sends one correction and keeps the original without advancing twice', () => {
  const { saved, other, journal, conflict } = competingFinishes()

  const chosen = resolveFinish(
    journal,
    conflict.id,
    saved.operation.id,
    'offline',
  )
  const synced = receive(chosen, chosen.pending)
  const remote = getTraining(receive(journalSchema.parse({}), synced.accepted))

  expect(chosen.pending).toHaveLength(1)
  expect(getTraining(synced).conflicts).toEqual([])
  expect(remote.revisions).toEqual([saved, buildRevision(other, saved)])
  expect(getPosition(remote).name).toBe('Lower A')
})

test('a second device resumes the frozen draft and the first sees new defaults after one finish', () => {
  const empty = journalSchema.parse({})
  const draft = { ...startWorkout(upper), restSeconds: 120 }
  const start = enqueue(empty, { ...getTraining(empty), draft })
  const second = receive(empty, start.pending)
  const preferences = { warmups: 'Off', rest: 'Custom', seconds: 90 } as const
  const changed = enqueue(second, { ...getTraining(second), preferences })

  const resumed = getTraining(changed)

  expect(resumed.draft).toEqual(draft)

  const revision = buildRevision(draft)
  const finished = enqueue(changed, {
    ...resumed,
    draft: null,
    revisions: [revision],
  })
  const synced = receive(start, [...start.pending, ...finished.pending])
  const next = getTraining(synced)

  expect(next.preferences).toEqual(preferences)
  expect(next.draft).toBeNull()
  expect(next.revisions).toEqual([revision])
  expect(getPosition(next).name).toBe('Lower A')
  expect(synced.pending).toEqual([])
})

function competingSkip() {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const draft = startWorkout(upper)
  const finish = buildRevision(draft)
  const local = enqueue(empty, { ...initial, revisions: [finish] })
  const { id, name, round } = upper
  const skip = {
    id,
    name,
    round,
    at: draft.started,
    date: '2026-01-01',
    zone: 'UTC',
  }
  const remote = enqueue(empty, { ...initial, skips: [skip] })

  return { local, remote, finish, skip, empty }
}

test('a remote skip keeps the competing offline finish for review and advances only once', () => {
  const { local, remote, skip, finish } = competingSkip()

  const reconciled = receive(local, remote.pending)
  const current = getTraining(reconciled)

  expect(current.skips).toEqual([skip])
  expect(current.revisions).toEqual([])
  expect(current.conflicts.map((copy) => copy.revisions)).toEqual([[finish]])
  expect(getPosition(current).name).toBe('Lower A')
  expect(reconciled.pending).toEqual([])
})

test('restoring an offline finish over a synced skip replays one finish and keeps the skip receipt', () => {
  const { local, remote, finish, skip, empty } = competingSkip()
  const journal = receive(local, remote.pending)
  const conflict = journal.conflicts[0]

  if (!conflict) throw new Error('Expected a competing skip')

  const chosen = resolveFinish(
    journal,
    conflict.id,
    `${skip.id}:skip:${skip.at}`,
    'offline',
  )
  const synced = receive(empty, [...journal.accepted, ...chosen.pending])
  const next = getTraining(synced)

  expect(chosen.pending).toHaveLength(1)
  expect(chosen.accepted).toEqual(remote.pending)
  expect(chosen.conflicts).toEqual([])
  expect(next.skips).toEqual([])
  expect(next.revisions).toEqual([finish])
  expect(getPosition(next).name).toBe('Lower A')
})

test('choosing an offline skip removes the finish from training while preserving the accepted event', () => {
  const { local, remote, finish, skip, empty } = competingSkip()
  const journal = receive(remote, local.pending)
  const conflict = journal.conflicts[0]

  if (!conflict) throw new Error('Expected a competing finish')

  const chosen = resolveFinish(
    journal,
    conflict.id,
    finish.operation.id,
    'offline',
  )
  const next = getTraining(
    receive(empty, [...chosen.accepted, ...chosen.pending]),
  )

  expect(chosen.accepted).toEqual(local.pending)
  expect(chosen.reviewed[0]?.copy.skips).toEqual([skip])
  expect(next.skips).toEqual([skip])
  expect(next.revisions).toEqual([])
  expect(getPosition(next).name).toBe('Lower A')
})

test('a finish and a skip rejected together can be reviewed independently after reload', () => {
  const { empty, finish, skip } = competingSkip()
  const initial = getTraining(empty)
  const plan = getWorkout({ ...initial, skips: [skip] }, upper)
  const lower = { ...skip, id: plan.id, name: plan.name }
  const squat = buildRevision(startWorkout(plan))
  const device = enqueue(empty, {
    ...initial,
    revisions: [finish],
    skips: [lower],
  })
  const synced = enqueue(empty, {
    ...initial,
    revisions: [squat],
    skips: [skip],
  })

  const journal = journalSchema.parse(
    JSON.parse(JSON.stringify(receive(device, synced.pending))),
  )

  expect(journal.conflicts.map((item) => item.finishId)).toEqual([
    upper.id,
    lower.id,
  ])
  const [first, second] = journal.conflicts

  if (!first || !second) throw new Error('Expected two conflicts')

  const kept = resolveFinish(journal, second.id, squat.operation.id, 'synced')
  expect(kept.conflicts).toEqual([first])
  expect(kept.pending).toEqual([])

  const chosen = resolveFinish(
    kept,
    first.id,
    `${skip.id}:skip:${skip.at}`,
    'offline',
  )
  const next = getTraining(
    receive(empty, [...chosen.accepted, ...chosen.pending]),
  )

  expect(chosen.conflicts).toEqual([])
  expect(chosen.reviewed.map((item) => item.choice)).toEqual([
    'synced',
    'offline',
  ])
  expect(next.revisions).toEqual([squat, finish])
  expect(next.skips).toEqual([])
  expect(getPosition(next).name).toBe('Upper B')
})

test('identical skips from two devices resolve without sending a second skip', () => {
  const { remote, empty, skip } = competingSkip()
  const local = enqueue(empty, { ...getTraining(empty), skips: [skip] })
  const journal = receive(local, remote.pending)
  const conflict = journal.conflicts[0]

  if (!conflict) throw new Error('Expected a competing skip')

  const chosen = resolveFinish(
    journal,
    conflict.id,
    `${skip.id}:skip:${skip.at}`,
    'offline',
  )

  expect(chosen.pending).toEqual([])
  expect(chosen.conflicts).toEqual([])
  expect(getTraining(chosen).skips).toEqual([skip])
})

test('undo after sync restores the skip on both devices and reopens the exact finish for review', () => {
  const { empty, local, remote, skip } = competingSkip()
  const journal = receive(local, remote.pending)
  const conflict = journal.conflicts[0]

  if (!conflict) throw new Error('Expected a competing skip')

  const chosen = resolveFinish(
    journal,
    conflict.id,
    `${skip.id}:skip:${skip.at}`,
    'offline',
  )
  const synced = journalSchema.parse(
    JSON.parse(JSON.stringify(receive(chosen, chosen.pending))),
  )

  const undone = undoFinish(synced, conflict.id)
  const other = getTraining(
    receive(empty, [...undone.accepted, ...undone.pending]),
  )

  expect(undone.conflicts).toEqual([conflict])
  expect(getTraining(undone).skips).toEqual([skip])
  expect(other.skips).toEqual([skip])
  expect(other.revisions).toEqual([])
  expect(getPosition(other).name).toBe('Lower A')
})

test('undo refuses to overwrite a later correction to the same workout', () => {
  const { journal, conflict, saved } = competingFinishes()
  const chosen = resolveFinish(
    journal,
    conflict.id,
    saved.operation.id,
    'offline',
  )
  const current = getTraining(chosen)
  const edit = buildRevision(saved, current.revisions.at(-1))
  const edited = enqueue(chosen, {
    ...current,
    revisions: [...current.revisions, edit],
  })

  expect(() => undoFinish(edited, conflict.id)).toThrow(/stale/i)
})

test('two offline finishes retain both versions and still replay independent settings', () => {
  const empty = journalSchema.parse({})
  const draft = startWorkout(upper)
  const initial = getTraining(empty)
  const first = buildRevision(draft)
  const other = buildRevision({ ...draft, restSeconds: 60 })
  const a = enqueue(empty, { ...initial, revisions: [first] })
  const b = enqueue(empty, { ...initial, revisions: [other] })
  const preferences = { ...initial.preferences, warmups: 'Use plan' } as const
  const edited = enqueue(b, { ...getTraining(b), preferences })

  const result = getTraining(receive(edited, a.pending))

  expect(result.revisions).toEqual([first])
  expect(result.conflicts.map((copy) => copy.revisions)).toEqual([[other]])
  expect(result.preferences).toEqual(preferences)
})

test('starting a block clears its draft and restores the saved days after replay', () => {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const draft = {
    id: 'strength',
    name: 'Strength',
    effective: 1,
    target: 8,
    days: [{ id: 'a', name: 'Upper', lifts: [upper.lift] }],
  }
  const planned = enqueue(empty, { ...initial, next: draft })

  const started = enqueue(planned, { ...initial, blocks: [draft] })
  const restored = getTraining(receive(empty, started.pending))

  expect(restored.next).toBeUndefined()
  expect(restored.blocks).toEqual([draft])
})

test('editing only B preserves A until an explicit deletion, with the prior revision still recoverable', () => {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const a = buildRevision(startWorkout(upper))
  const b = buildRevision(startWorkout({ ...upper, id: 'B' }))
  const saved = enqueue(empty, { ...initial, revisions: [a, b] })
  const correction = buildRevision({ ...b, restSeconds: 75 }, b)

  const changed = enqueue(saved, { ...initial, revisions: [correction] })

  expect(getTraining(changed).revisions).toEqual([a, b, correction])

  const deleted = enqueue(changed, getTraining(changed), a.plan.id)

  expect(getTraining(deleted).revisions).toEqual([b, correction])
  expect(getTraining(changed).revisions[0]).toEqual(a)
})

test('a corrupt backup cannot use a repeated receipt to apply the same workout twice', () => {
  const empty = journalSchema.parse({})
  const revision = buildRevision(startWorkout(upper))
  const first = enqueue(empty, { ...getTraining(empty), revisions: [revision] })

  const restored = journalSchema.safeParse({
    accepted: [...first.pending, ...first.pending],
  })

  expect(restored.success).toBe(false)
})
