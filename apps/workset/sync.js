import { validateBackup } from './backup.js'
import { parseGymHeroCsv } from './data.js'
import { createState } from './storage.js'

function records(state) {
  const { sync, ...data } = state
  return data
}

export function sameRecords(first, second) {
  return equal(records(first), records(second))
}

// Snapshot the last known cloud version only while there are unsent edits.
// The snapshot and edit are persisted together in one IndexedDB transaction.
export function markChanged(previous, next) {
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

function checked(data) {
  const state = validateBackup({ csv: null, ...data, version: 2 })
  if (!Object.hasOwn(data, 'csv')) delete state.csv
  if (state.csv) parseGymHeroCsv(state.csv.text, state.csv.name)
  return state
}

// Postgres jsonb can reorder object keys. Array order is significant.
function equal(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]))
  )
}

class Conflict extends Error {}
class StaleWrite extends Conflict {}

function choose(base, local, remote) {
  if (equal(local, base)) return remote
  if (equal(remote, base) || equal(local, remote)) return local
  throw new Conflict()
}

// A workout, its sets and all its drops are one edit. Never splice set rows
// between two versions of the same workout.
function mergeMap(base, local, remote) {
  const merged = new Map()
  for (const key of new Set([...local.keys(), ...remote.keys()])) {
    const value = choose(base.get(key), local.get(key), remote.get(key))
    if (value !== undefined) merged.set(key, value)
  }
  return merged
}

function merge(base, local, remote) {
  const byId = (rows) => new Map(rows.map((row) => [row.id, row]))
  const list = (a, b, c) => [...mergeMap(byId(a), byId(b), byId(c)).values()]
  const result = createState()
  for (const key of ['workouts', 'gyms', 'machines']) {
    result[key] = list(base[key], local[key], remote[key])
  }
  for (const key of ['templates', 'blocks']) {
    result.planState[key] = list(
      base.planState[key],
      local.planState[key],
      remote.planState[key],
    )
  }
  for (const key of ['importedSetups', 'familyOverrides', 'variantProfiles']) {
    const entries = (state) => new Map(Object.entries(state[key]))
    result[key] = Object.fromEntries(
      mergeMap(entries(base), entries(local), entries(remote)),
    )
  }
  result.lastGymId =
    local.lastGymId !== base.lastGymId ? local.lastGymId : remote.lastGymId
  const csv = choose(base.csv, local.csv, remote.csv)
  if (csv !== undefined) result.csv = csv
  try {
    return checked(result)
  } catch {
    // Each source was valid alone. Combining them broke a relationship.
    throw new Conflict()
  }
}

function revisionOf(body) {
  if (!Number.isSafeInteger(body?.revision) || body.revision < 0) {
    throw new Error('Invalid sync revision.')
  }
  return body.revision
}

export function createSync({
  read,
  commit,
  status,
  request = fetch,
  canDownload = () => true,
}) {
  let running
  let queued = false
  let conflict

  async function exchange(method, payload) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30000)
    try {
      const response = await request('/api/workset', {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(payload && { 'Content-Type': 'application/json' }),
        },
        body: payload && JSON.stringify(payload),
      })
      if (method === 'PUT' && response.status === 409) throw new StaleWrite()
      if (!response.ok) throw new Error('Sync unavailable.')
      return await response.json()
    } finally {
      clearTimeout(timer)
    }
  }

  async function reconcile(resolution, retry = true) {
    status('syncing')
    const body = await exchange('GET')
    const revision = revisionOf(body)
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
        const savedRevision = revisionOf(
          await exchange('PUT', { revision, data }),
        )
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

  async function drain(resolution) {
    do {
      queued = false
      try {
        await reconcile(resolution)
      } catch (error) {
        if (
          error instanceof TypeError ||
          error.name === 'AbortError' ||
          globalThis.navigator?.onLine === false
        )
          status('offline')
        else status('error')
      }
      resolution = undefined
    } while (queued)
  }

  function start(resolution) {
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
    resolve(choice) {
      if (!conflict || !['local', 'remote'].includes(choice)) return start()
      return start({ ...conflict, choice })
    },
  }
}
