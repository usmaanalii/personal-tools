import { z } from 'zod'
import { getTraining, journalSchema } from '../journal.ts'
import { buildRevision, getPlanned, startWorkout, type Draft } from '../plan.ts'
import { getWorkout } from '../rounds.ts'
import { createSyncForwarder } from './validation.ts'

function logSets(
  {
    targets,
    equipment,
  }: Pick<Draft['extras'][number], 'targets' | 'equipment'>,
  at: number,
) {
  return targets.map(({ id, kg }) => ({
    target: id,
    kg,
    equipment,
    reps: 7,
    at,
    drops: [],
  }))
}

function buildHistory(workouts: number) {
  const empty = journalSchema.parse({})
  const initial = getTraining(empty)
  const revisions = Array.from({ length: workouts }).reduce<
    typeof initial.revisions
  >((prior, _, index) => {
    const sample = { ...initial, revisions: prior }
    const draft = startWorkout(getWorkout(sample, getPlanned(sample)))
    const started = Date.UTC(2020, 0, index + 1)
    const at = started + 60000
    const saved = buildRevision({
      ...draft,
      started,
      zone: 'UTC',
      date: new Date(started).toISOString().slice(0, 10),
      results: logSets(draft.plan.lift, at),
      extras: draft.extras.map((entry) => ({
        ...entry,
        results: logSets(entry, at),
      })),
    })

    if (saved.status !== 'complete')
      throw new Error('Incomplete synthetic workout')

    return prior.concat({ ...saved, finished: at + 60000 })
  }, [])

  const ids = revisions.map(() => crypto.randomUUID())
  const events = revisions.flatMap((value, index) => {
    const { number, finished, status, operation, recommendation, ...draft } =
      value
    const id = crypto.randomUUID()

    return [
      {
        id,
        changes: [{ key: 'draft', base: ids[index - 1] ?? null, value: draft }],
      },
      {
        id: ids[index],
        changes: [
          { key: 'draft', base: id, value: null },
          { key: 'workout:' + value.plan.id, base: null, value },
        ],
      },
    ]
  })
  const sample = { ...initial, revisions }
  const next = startWorkout(getWorkout(sample, getPlanned(sample)))
  const request = {
    id: crypto.randomUUID(),
    changes: [{ key: 'draft', base: ids.at(-1), value: next }],
  }

  return { events, body: JSON.stringify({ since: events.length, request }) }
}

function heap() {
  if (!global.gc) throw new Error('Run with --expose-gc')

  global.gc()

  return process.memoryUsage().heapUsed
}

async function measure(
  { events, body }: ReturnType<typeof buildHistory>,
  prime: boolean,
) {
  const before = heap()
  const forward = createSyncForwarder()

  async function save(payload: string, head: number) {
    let pages = 0
    let received = 0
    let writes = 0
    const start = performance.now()
    const response = await forward(payload, async (message) => {
      if (message === payload) {
        writes++

        return new Response(null, { status: 201 })
      }

      const { since } = z
        .strictObject({ since: z.int().nonnegative() })
        .parse(JSON.parse(message))
      const page = events.slice(since, Math.min(since + 50, head))
      pages++
      received += page.length

      return Response.json({ head, receipt: null, events: page })
    })

    const elapsedMs = performance.now() - start

    if (response.status !== 201 || writes !== 1)
      throw new Error(`Save failed: ${response.status}`)

    return { elapsedMs, pages, events: received, writes }
  }

  if (prime) {
    const since = events.length - 1
    await save(JSON.stringify({ since, request: events.at(-1) }), since)
  }

  const result = await save(body, events.length)
  const retainedBytes = heap() - before

  // Keep the forwarder reachable through the heap sample and verify its cursor.
  const probe = await save(body, events.length)

  if (probe.events) throw new Error('Repeated history read')

  return { ...result, retainedBytes }
}

const workouts = z.coerce.number().int().positive().parse(process.argv[2])
const history = buildHistory(workouts)
await measure(buildHistory(4), true)
const cold = await measure(history, false)
const primed = await measure(history, true)

console.log(JSON.stringify({ workouts, cold, primed }))
