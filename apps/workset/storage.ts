import { validateRecords } from './backup.ts'
import type { ArchiveState } from './model.ts'

const DB_NAME = 'workset'
const STORE = 'training'
const KEY = 'archive-v1'

export function createState(): ArchiveState {
  return {
    workouts: [],
    importedSetups: {},
    familyOverrides: {},
    variantProfiles: {},
    gyms: [],
    machines: [],
    lastGymId: '',
    planState: { templates: [], blocks: [] },
  }
}

// IndexedDB outlives this build. Validate stored archives before making them
// the basis for another write, including any pending offline merge base.
function withDefaults(value: unknown): ArchiveState {
  if (value === undefined) return createState()
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid saved workout archive.')
  }
  const archive = validateRecords({ ...createState(), ...value })
  if (!('sync' in value)) return archive
  const sync = value.sync
  if (
    !sync ||
    typeof sync !== 'object' ||
    !('revision' in sync) ||
    !('dirty' in sync) ||
    typeof sync.revision !== 'number' ||
    !Number.isSafeInteger(sync.revision) ||
    sync.revision < 0 ||
    typeof sync.dirty !== 'boolean'
  ) {
    throw new Error('Invalid saved workout revision.')
  }
  const { revision, dirty } = sync
  return {
    ...archive,
    sync: {
      revision,
      dirty,
      ...('base' in sync ? { base: validateRecords(sync.base) } : {}),
    },
  }
}

export function openArchive(ownerId?: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(
      ownerId ? DB_NAME + ':' + ownerId : DB_NAME,
      1,
    )
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () =>
      reject(new Error('Close other Workset tabs and try again.'))
  })
}

export function readArchive(db: IDBDatabase) {
  return new Promise<ArchiveState>((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(KEY)
    request.onsuccess = () => {
      try {
        resolve(withDefaults(request.result))
      } catch (error) {
        reject(error)
      }
    }
    request.onerror = () => reject(request.error)
  })
}

export function updateArchive(
  db: IDBDatabase,
  update: (state: ArchiveState) => ArchiveState,
) {
  return new Promise<ArchiveState>((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite')
    const store = transaction.objectStore(STORE)
    const request = store.get(KEY)
    let next: ArchiveState
    let error: unknown
    request.onsuccess = () => {
      try {
        next = update(withDefaults(request.result))
        store.put(next, KEY)
      } catch (caught) {
        error = caught
        transaction.abort()
      }
    }
    transaction.oncomplete = () => resolve(next)
    transaction.onabort = () =>
      reject(
        error ??
          transaction.error ??
          new Error('Could not save training data.'),
      )
  })
}
