import { sampleSchema, type Sample } from './plan.ts'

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
      const result = sampleSchema.safeParse(
        read.result === undefined ? { draft: null } : read.result,
      )

      if (!result.success) return reject(result.error)

      resolve(result.data)
    }
  })

  function save(next: Sample) {
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('training', 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      tx.objectStore('training').put(sampleSchema.parse(next), 'sample')
    })
  }

  return { initial, save }
}
