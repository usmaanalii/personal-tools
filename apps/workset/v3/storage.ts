import { sampleSchema, type Sample } from './plan.ts'

export class SampleConflict extends Error {}

function readSample(value: unknown) {
  return sampleSchema.safeParse(value === undefined ? { draft: null } : value)
}

export async function openSample() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('workset-v3-synthetic', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('training')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

  const initial = await new Promise<Sample>((resolve, reject) => {
    const read = db
      .transaction('training')
      .objectStore('training')
      .get('sample')
    read.onerror = () => reject(read.error)
    read.onsuccess = () => {
      const result = readSample(read.result)

      if (!result.success) return reject(result.error)

      resolve(result.data)
    }
  })

  function save(next: Sample) {
    const candidate = sampleSchema.parse(next)

    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('training', 'readwrite')
      const store = tx.objectStore('training')
      const read = store.get('sample')

      tx.onabort = () => reject(tx.error)
      read.onsuccess = () => {
        const result = readSample(read.result)

        if (!result.success) return tx.abort()

        const saved = result.data

        if (candidate.version === saved.version + 1) {
          store.put({ ...candidate, conflicts: saved.conflicts }, 'sample')
          tx.oncomplete = () => resolve()

          return
        }

        const { draft, revisions, choices, version, configured, rules } =
          candidate
        const conflicts = [
          ...saved.conflicts,
          {
            id: crypto.randomUUID(),
            draft,
            revisions,
            choices,
            version,
            configured,
            rules,
          },
        ]
        store.put({ ...saved, conflicts }, 'sample')
        tx.oncomplete = () => reject(new SampleConflict())
      }
    })
  }

  return { initial, save }
}
