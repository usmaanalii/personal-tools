const DB_NAME = 'workset'
const STORE = 'training'
const KEY = 'archive-v1'

export function createState() {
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

function withDefaults(value) {
  return { ...createState(), ...value }
}

export function openArchive() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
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

export function readArchive(db) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(KEY)
    request.onsuccess = () => resolve(withDefaults(request.result))
    request.onerror = () => reject(request.error)
  })
}

export function updateArchive(db, update) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite')
    const store = transaction.objectStore(STORE)
    const request = store.get(KEY)
    let next
    let error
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
