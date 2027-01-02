import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { Training } from '../training.tsx'
import { buildImports, Imports } from '../imports.tsx'
import { Archive, buildHistoryFile } from '../archive.tsx'
import {
  journalSchema,
  enqueue,
  receive,
  getTraining,
  resolveFinish,
  undoFinish,
  type FinishAction,
} from '../journal.ts'
import type { Sample } from '../plan.ts'
import '../style.css'

const responseSchema = z.strictObject({
  head: z.int().nonnegative(),
  receipt: z.int().positive().nullable(),
  events: journalSchema.shape.accepted.removeDefault(),
})
type Journal = z.output<typeof journalSchema>
class AccessDenied extends Error {}
const deniedKey = 'workset-rehearsal-denied'

async function start(app: HTMLElement) {
  const root = createRoot(app)
  const scenario = new URLSearchParams(location.search).get('imports')
  const pair = scenario === 'pair'
  const multi = scenario === 'multi'
  const imports = await buildImports(pair ? undefined : buildHistoryFile(multi))
  const Review = pair ? Imports : Archive
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('workset-rehearsal-v3', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('training')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => resolve(open.result)
  })
  const status = document.getElementById('toast')

  function report(message: string) {
    if (status) status.textContent = message
  }

  let denied = false

  function showDenied() {
    denied = true
    root.render(<p role="alert">Access denied</p>)
    report('')
  }

  const denials = new BroadcastChannel(deniedKey)
  denials.onmessage = showDenied

  function syncAccessLock(value?: boolean) {
    return new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction('training', 'readwrite')
      const store = tx.objectStore('training')

      if (value !== undefined) store.put(value, deniedKey)

      const read = store.get(deniedKey)
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve(read.result !== false)
    })
  }

  function update(change?: (journal: Journal) => Journal) {
    return new Promise<Journal>((resolve, reject) => {
      const tx = db.transaction('training', 'readwrite')
      const store = tx.objectStore('training')
      const read = store.get('journal')
      tx.onabort = () => reject(tx.error)

      read.onsuccess = () => {
        const current = journalSchema.parse(read.result ?? {})
        const next = change ? change(current) : current

        if (change) store.put(next, 'journal')

        tx.oncomplete = () => resolve(next)
      }
    })
  }

  async function fetchPage(
    since: number,
    request?: Journal['pending'][number],
  ) {
    const response = await fetch('/api/rehearsal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ since, request }),
      redirect: 'error',
    })

    if (response.status === 409 && request) return null

    if (response.status === 401 || response.status === 403)
      throw new AccessDenied()

    if (!response.ok) throw new Error('Sync failed')

    const page = responseSchema.parse(await response.json())

    if (page.head < since + page.events.length)
      throw new Error('Invalid journal position')

    return page
  }

  async function send(
    current: Journal,
    mode: 'sync' | 'conflict' | 'verify' = 'sync',
  ): Promise<Journal> {
    const request = mode === 'sync' ? current.pending[0] : undefined
    const since = current.accepted.length
    const first = await fetchPage(since, request)

    if (!first) return send(current, 'conflict')

    const { head, receipt } = first
    const events = [...first.events]

    while (since + events.length < head) {
      const page = await fetchPage(since + events.length)

      if (!page?.events.length) throw new Error('Incomplete journal')

      events.push(...page.events)
    }

    const ids = new Set([...current.accepted, ...events].map(({ id }) => id))

    if (ids.size !== since + events.length) throw new Error('Repeated receipt')

    if (mode === 'conflict' && !events.length)
      throw new Error('Unresolved conflict')

    if (request && (!receipt || events[receipt - since - 1]?.id !== request.id))
      throw new Error('Missing receipt')

    return update((latest) => {
      const next = receive(latest, events)
      getTraining(next)

      return next
    })
  }

  let reconnect: number | undefined

  function checkConnection() {
    window.clearTimeout(reconnect)

    if (navigator.onLine) return void sync()

    reconnect = window.setTimeout(checkConnection, 2000)
  }

  async function sync() {
    return navigator.locks.request('workset-rehearsal', async () => {
      const current = await update()
      const locked = denied || (await syncAccessLock())

      try {
        if (!navigator.onLine) {
          checkConnection()

          if (locked) throw new AccessDenied()

          report('Pending sync')

          return current
        }

        let next = await send(current, locked ? 'verify' : 'sync')

        while (next.pending.length) next = await send(next)

        if (locked) {
          await syncAccessLock(false)
          denied = false
        }

        if (locked || next.conflicts.length > current.conflicts.length)
          render(next)

        report(next.conflicts.length ? 'Conflict · Check History' : 'Synced')

        return next
      } catch (error) {
        if (error instanceof AccessDenied || locked) {
          showDenied()
          denials.postMessage(true)
          await syncAccessLock(true)

          return null
        }

        report('Pending sync')

        return update()
      }
    })
  }

  async function save(candidate: Sample) {
    await update((journal) => {
      if (getTraining(journal).version + 1 !== candidate.version)
        throw new Error('Stale workout')

      return enqueue(journal, candidate)
    })
    report('Pending sync')
    void sync()
  }

  async function resolve(id: string, expected: string, choice: FinishAction) {
    const next = await update((journal) =>
      choice === 'undo'
        ? undoFinish(journal, id)
        : resolveFinish(journal, id, expected, choice),
    )
    report('Pending sync')
    void sync()

    return getTraining(next)
  }

  function render(journal: Journal) {
    root.render(
      <Training
        key={journal.conflicts.length}
        rehearsal={(reviewing, navigate) => (
          <Review
            data={imports}
            multi={multi}
            reviewing={reviewing}
            navigate={navigate}
          />
        )}
        resolve={resolve}
        initial={getTraining(journal)}
        save={save}
      />,
    )
  }

  const initial = await sync()

  if (initial) render(initial)

  window.addEventListener('online', checkConnection)
  await navigator.serviceWorker.register('./offline.js')
}

const app = document.getElementById('app')

if (
  app &&
  (location.hostname === '127.0.0.1' ||
    import.meta.env['WORKSET_HOSTED_QA'] === true)
) {
  start(app).catch(() => {
    app.textContent = 'Could not open the rehearsal.'
  })
}
