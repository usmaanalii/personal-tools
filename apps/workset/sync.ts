import { z } from 'zod'
import { validateRecords } from './backup.ts'
import { parseGymHeroCsv } from './data.ts'
import { createState } from './storage.ts'
import type { ArchiveRecords, ArchiveState } from './model.ts'

export type SyncStatus =
  | 'pending'
  | 'syncing'
  | 'offline'
  | 'error'
  | 'conflict'
  | 'synced'
  | 'deferred'
export type SyncChoice = 'local' | 'remote'
type ConflictState = { revision: number; snapshot: ArchiveState }
type Resolution = ConflictState & { choice: SyncChoice }
export type SyncRequest = (
  payload: { revision: number; data: ArchiveRecords } | undefined,
  signal: AbortSignal,
) => Promise<Response>

const siteRequest: SyncRequest = (payload, signal) =>
  fetch(new URL('/api/workset', location.origin), {
    method: payload ? 'PUT' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    headers: {
      Accept: 'application/json',
      ...(payload && { 'Content-Type': 'application/json' }),
    },
    ...(payload && { body: JSON.stringify(payload) }),
  })

type SyncOptions = {
  request?: SyncRequest | undefined
  read: () => Promise<ArchiveState>
  commit: (
    update: (state: ArchiveState) => ArchiveState,
  ) => Promise<ArchiveState>
  status: (status: SyncStatus) => void
  canDownload?: () => boolean
}

function records(state: ArchiveState): ArchiveRecords {
  const { sync, ...data } = state
  return data
}

export function sameRecords(first: ArchiveState, second: ArchiveState) {
  return equal(records(first), records(second))
}

// Snapshot the last known cloud version only while there are unsent edits.
// The snapshot and edit are persisted together in one IndexedDB transaction.
export function markChanged(
  previous: ArchiveState,
  next: ArchiveRecords,
): ArchiveState {
  const revision = previous.sync?.revision ?? 0
  return {
    ...next,
    sync: {
      revision,
      dirty: true,
      base:
        previous.sync?.base ?? (revision ? records(previous) : createState()),
    },
  }
}

function checked(data: unknown): ArchiveRecords {
  const state = validateRecords(data)
  if (state.csv) parseGymHeroCsv(state.csv.text, state.csv.name)
  return state
}

// Postgres jsonb can reorder object keys. Array order is significant.
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a))
    return (
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((entry: unknown, index) => equal(entry, b[index]))
    )
  if (!object(a) || !object(b)) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]))
  )
}

class Conflict extends Error {}
class StaleWrite extends Conflict {}

function choose<T>(base: T, local: T, remote: T): T {
  if (equal(local, base)) return remote
  if (equal(remote, base) || equal(local, remote)) return local
  throw new Conflict()
}

// A workout, its sets and all its drops are one edit. Never splice set rows
// between two versions of the same workout.
function mergeMap<T>(
  base: Map<string, T>,
  local: Map<string, T>,
  remote: Map<string, T>,
) {
  const merged = new Map<string, T>()
  for (const key of new Set([...local.keys(), ...remote.keys()])) {
    const value = choose(base.get(key), local.get(key), remote.get(key))
    if (value !== undefined) merged.set(key, value)
  }
  return merged
}

function list<T extends { id: string }>(
  base: T[],
  local: T[],
  remote: T[],
): T[] {
  const byId = (rows: T[]) => new Map(rows.map((row) => [row.id, row]))
  return [...mergeMap(byId(base), byId(local), byId(remote)).values()]
}

function dictionary<T>(
  base: Record<string, T>,
  local: Record<string, T>,
  remote: Record<string, T>,
) {
  const entries = (values: Record<string, T>) => new Map(Object.entries(values))
  return Object.fromEntries(
    mergeMap(entries(base), entries(local), entries(remote)),
  )
}

function merge(
  base: ArchiveRecords,
  local: ArchiveRecords,
  remote: ArchiveRecords,
): ArchiveRecords {
  const result: ArchiveRecords = {
    workouts: list(base.workouts, local.workouts, remote.workouts),
    gyms: list(base.gyms, local.gyms, remote.gyms),
    machines: list(base.machines, local.machines, remote.machines),
    planState: {
      templates: list(
        base.planState.templates,
        local.planState.templates,
        remote.planState.templates,
      ),
      blocks: list(
        base.planState.blocks,
        local.planState.blocks,
        remote.planState.blocks,
      ),
    },
    importedSetups: dictionary(
      base.importedSetups,
      local.importedSetups,
      remote.importedSetups,
    ),
    familyOverrides: dictionary(
      base.familyOverrides,
      local.familyOverrides,
      remote.familyOverrides,
    ),
    variantProfiles: dictionary(
      base.variantProfiles,
      local.variantProfiles,
      remote.variantProfiles,
    ),
    lastGymId:
      local.lastGymId !== base.lastGymId ? local.lastGymId : remote.lastGymId,
  }
  const csv = choose(base.csv, local.csv, remote.csv)
  if (csv !== undefined) result.csv = csv
  try {
    return checked(result)
  } catch {
    // Each source was valid alone. Combining them broke a relationship.
    throw new Conflict()
  }
}

const reply = z.object({
  revision: z.int().nonnegative(),
  data: z.unknown().optional(),
})

export function createSync({
  request = siteRequest,
  read,
  commit,
  status,
  canDownload = () => true,
}: SyncOptions) {
  let running: Promise<void> | undefined
  let queued = false
  let conflict: ConflictState | undefined

  async function exchange(payload?: {
    revision: number
    data: ArchiveRecords
  }) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30000)
    try {
      const response = await request(payload, controller.signal)
      if (payload && response.status === 409) throw new StaleWrite()
      if (!response.ok) throw new Error('Sync unavailable.')
      return reply.parse(await response.json())
    } finally {
      clearTimeout(timer)
    }
  }

  async function reconcile(
    resolution: Resolution | undefined,
    retry = true,
  ): Promise<void> {
    status('syncing')
    const body = await exchange()
    const { revision } = body
    if (revision === 0 && body.data !== null)
      throw new Error('Invalid empty archive.')
    const remote = revision === 0 ? createState() : checked(body.data)
    let snapshot = await read()
    const local = checked(records(snapshot))
    const known = snapshot.sync?.revision ?? 0
    const dirty = snapshot.sync?.dirty ?? !equal(local, createState())
    let data = local
    try {
      if (resolution) {
        // Never apply consent for an earlier pair of versions to newer edits.
        if (
          resolution.revision !== revision ||
          !equal(resolution.snapshot, snapshot)
        )
          throw new Conflict()
        data = resolution.choice === 'local' ? local : remote
      } else if (revision < known) {
        throw new Conflict()
      } else if (!dirty) {
        data = remote
      } else if (revision !== known) {
        data = merge(
          checked(snapshot.sync?.base ?? createState()),
          local,
          remote,
        )
      }
      conflict = undefined

      const upload = !equal(data, remote)
      // Record disjoint remote changes before uploading so edits during PUT
      // can be rebased on the exact copy the server accepted.
      const incoming = !equal(data, local)
      // A plan or equipment editor saves its full list. Keep its old base
      // until it closes so its changes can merge with the incoming version.
      if (incoming && !canDownload()) {
        status('deferred')
        return
      }
      if (incoming || revision !== known || (!upload && dirty)) {
        let applied = false
        const next = await commit((current) => {
          if (!equal(snapshot, current)) return current
          applied = true
          return {
            ...data,
            sync: { revision, dirty: upload, ...(upload && { base: remote }) },
          }
        })
        if (!applied) {
          queued = true
          return
        }
        snapshot = next
      }
      if (upload) {
        const { revision: savedRevision } = await exchange({
          revision,
          data,
        })
        if (savedRevision <= revision)
          throw new Error('Invalid sync acknowledgement.')
        await commit((current) => {
          if (equal(current, snapshot))
            return { ...data, sync: { revision: savedRevision, dirty: false } }
          queued = true
          if (!current.sync?.dirty || current.sync.revision !== revision)
            return current
          return {
            ...current,
            sync: { revision: savedRevision, dirty: true, base: data },
          }
        })
      }
      if (!queued) status('synced')
    } catch (error) {
      // Fetch a racing write once. Never repeat a user's choice on a new version.
      if (retry && error instanceof StaleWrite)
        return reconcile(resolution, false)
      if (!(error instanceof Conflict)) throw error
      conflict = { revision, snapshot }
      status('conflict')
    }
  }

  async function drain(resolution?: Resolution) {
    do {
      queued = false
      try {
        await reconcile(resolution)
      } catch (error) {
        if (
          error instanceof TypeError ||
          (error instanceof Error && error.name === 'AbortError') ||
          globalThis.navigator?.onLine === false
        )
          status('offline')
        else status('error')
      }
      resolution = undefined
    } while (queued)
  }

  function start(resolution?: Resolution): Promise<void> {
    if (running) {
      queued = true
      return running
    }
    running = drain(resolution).finally(() => {
      running = undefined
    })
    return running
  }
  return {
    sync: () => start(),
    changed() {
      status('pending')
      return start()
    },
    resolve(choice: SyncChoice) {
      if (!conflict || !['local', 'remote'].includes(choice)) return start()
      return start({ ...conflict, choice })
    },
  }
}
