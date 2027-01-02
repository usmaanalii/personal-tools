import './styles.css'
import './log.css'
import nunitoLicense from '@fontsource-variable/nunito/LICENSE?raw'
import { Button, Icon } from '@scratch-pages/ui'
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import type { OwnerAccess } from './owner.ts'
import { validateBackup } from './backup.ts'
import {
  createSync,
  markChanged,
  sameRecords,
  type SyncChoice,
  type SyncStatus,
} from './sync.ts'
import { createPrefill, recordWorkout } from './training.ts'
import { buildModel, parseGymHeroCsv, updateSetup } from './data.ts'
import { discardDraft, setDraftOwner } from './draft.ts'
import {
  createState,
  openArchive,
  readArchive,
  updateArchive,
} from './storage.ts'
import type {
  ArchiveState,
  ArchiveRecords,
  Prefill,
  Template,
  VariantProfile,
  Workout,
} from './model.ts'
import { QuickStart } from './quick-start.tsx'
import { WorkoutLog } from './log.tsx'
import { Plans } from './plans.tsx'
import { Equipment } from './equipment.tsx'
import { editVariation } from './variations.ts'
import { renderDashboard } from './dashboard.ts'
import {
  renderArchiveView,
  type ArchiveViewState,
  type ArchiveHandlers,
} from './views.ts'

const pages = {
  log: { label: 'Log workout', icon: 'add' },
  plans: { label: 'Plans', icon: 'calendar' },
  history: { label: 'History', icon: 'history' },
  library: { label: 'Exercises', icon: 'library' },
  notes: { label: 'Notes', icon: 'edit' },
  equipment: { label: 'Equipment', icon: 'workout' },
  overview: { label: 'Overview', icon: 'chart' },
  data: { label: 'Import & backup', icon: 'data' },
} as const
type Page = keyof typeof pages
type Launch = { prefill: Prefill } | { initialExercise: string }
type Csv = ArchiveRecords['csv']
type Change = (state: ArchiveState) => ArchiveRecords

function activePage(): Page {
  const hash = location.hash.slice(1)
  return Object.keys(pages).find((key): key is Page => key === hash) ?? 'log'
}

function notify(message: string) {
  const toast = document.getElementById('toast')
  if (!toast) return
  window.clearTimeout(toastTimer)
  toast.textContent = message
  toast.classList.add('show-toast')
  toastTimer = window.setTimeout(
    () => toast.classList.remove('show-toast'),
    5400,
  )
}
let toastTimer: number | undefined

function seedArchive(): Csv {
  const seed = document.getElementById('workset-seed')?.textContent
  if (!seed) return null
  const text: unknown = JSON.parse(seed)
  if (typeof text !== 'string') throw new Error('Invalid embedded export.')
  return { name: 'gym-hero-export.csv', text }
}

function loadCsv(csv: Csv) {
  return csv ? parseGymHeroCsv(csv.text, csv.name) : null
}

// One archive per tab. IndexedDB updates, network reconciliation and hash
// navigation publish immutable snapshots to the same React subscription.
async function openWorkset(owner?: OwnerAccess) {
  setDraftOwner(owner?.id)
  let database: IDBDatabase | undefined
  let saved = createState()
  try {
    const opened = await openArchive(owner?.id)
    saved = await readArchive(opened)
    database = opened
  } catch {
    notify('Storage unavailable. Export a backup before closing this tab.')
  }
  let embeddedCsv: Csv = null
  const csvFor = (archive: ArchiveState) =>
    Object.hasOwn(archive, 'csv') ? archive.csv : embeddedCsv
  let parsed: ReturnType<typeof loadCsv> = null
  try {
    embeddedCsv = owner?.seed
      ? { name: 'gym-hero-export.csv', text: owner.seed }
      : seedArchive()
    parsed = loadCsv(csvFor(saved))
  } catch {
    notify(
      'The saved archive could not be read. Choose your CSV in Import & backup.',
    )
  }
  const listeners = new Set<() => void>()
  const archiveView: ArchiveViewState = {}
  let snapshot: Snapshot = {
    saved,
    model: buildModel(parsed, saved),
    page: activePage(),
    navigation: 0,
    launch: undefined,
    status: 'syncing',
  }
  function publish(patch: Partial<typeof snapshot>) {
    snapshot = { ...snapshot, ...patch }
    for (const listener of listeners) listener()
  }

  function adopt(next: ArchiveState) {
    const previous = csvFor(snapshot.saved)
    const csv = csvFor(next)
    if (sameRecords(snapshot.saved, next)) {
      publish({ saved: next })
      return
    }
    if (previous?.name !== csv?.name || previous?.text !== csv?.text)
      parsed = loadCsv(csv)
    publish({ saved: next, model: buildModel(parsed, next) })
  }

  let pending: Launch | undefined
  function enter() {
    publish({
      page: activePage(),
      launch: pending,
      navigation: snapshot.navigation + 1,
    })
    pending = undefined
  }
  window.addEventListener('hashchange', (event) => {
    if (new URL(event.newURL).hash !== '#main') enter()
  })
  function navigate(page: Page, launch?: Launch) {
    pending = launch
    if (location.hash === `#${page}`) enter()
    else location.hash = page
  }
  function openSession(id: string) {
    archiveView.historySession = id
    navigate('history')
  }
  function openVariant(id: string) {
    archiveView.libraryQuery = ''
    archiveView.libraryGroup = ''
    archiveView.libraryFamily = null
    archiveView.libraryVariant = id
    navigate('library')
  }
  function start(prefill: Prefill) {
    navigate('log', { prefill })
  }

  const sync =
    database && (owner || document.querySelector('meta[name="workset-sync"]'))
      ? connect(
          database,
          adopt,
          (status) => publish({ status }),
          () => snapshot.status,
          owner,
        )
      : undefined
  async function persist(update: Change) {
    const write = (state: ArchiveState) => {
      const next = update(state)
      // Omit a duplicate of the bundled CSV. An explicit null clears it.
      if (embeddedCsv && next.csv?.text === embeddedCsv.text) delete next.csv
      return sync ? markChanged(state, next) : next
    }
    adopt(
      database ? await updateArchive(database, write) : write(snapshot.saved),
    )
    void sync?.changed()
  }
  const archiveActions: ArchiveHandlers = {
    navigate,
    logVariation(variant) {
      navigate('log', { initialExercise: variant.id })
    },
    repeatWorkout(workout) {
      start(
        createPrefill(
          {
            id: '',
            title: workout.title,
            purpose: workout.purpose || 'normal',
          },
          { ...workout, note: '' },
          snapshot.model.variants,
          snapshot.saved.machines,
        ),
      )
    },
    editVariation(variant, movement = '') {
      editVariation({
        variant,
        movement,
        families: snapshot.model.families,
        profiles: snapshot.saved.variantProfiles,
        notify,
        async onSave(profile: VariantProfile) {
          await persist((state) => {
            const familyOverrides = { ...state.familyOverrides }
            delete familyOverrides[profile.name]
            return {
              ...state,
              familyOverrides,
              variantProfiles: {
                ...state.variantProfiles,
                [profile.name]: profile,
              },
            }
          })
          openVariant(profile.name)
        },
      })
    },
    async saveSetup(workout, setup) {
      await persist((state) => updateSetup(state, workout, setup))
      openSession(workout.id)
      notify('Workout setup saved.')
    },
    async saveFamily(id, name) {
      try {
        await persist((state) => {
          const overrides = new Map(Object.entries(state.familyOverrides))
          if (name === null) overrides.delete(id)
          else overrides.set(id, name)
          return { ...state, familyOverrides: Object.fromEntries(overrides) }
        })
        notify(
          name === null ? 'Original movement restored.' : 'Movement updated.',
        )
      } catch {
        notify('The movement could not be saved. Try again.')
      }
    },
  }
  return {
    database,
    sync,
    owner,
    archiveActions,
    archiveView,
    persist,
    navigate,
    openSession,
    openVariant,
    start,
    snapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async saveTemplate(template: Template) {
      await persist((state) => ({
        ...state,
        planState: {
          ...state.planState,
          templates: [template, ...state.planState.templates],
        },
      }))
      notify('Template saved in Plans.')
    },
    async saveWorkout(workout: Workout) {
      await persist((state) => recordWorkout(state, workout))
      openSession(workout.id)
      notify('Workout saved.')
    },
    exportBackup() {
      const { sync, ...records } = snapshot.saved
      const data = { version: 2, ...records, csv: csvFor(snapshot.saved) }
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data)], { type: 'application/json' }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = `workset-backup-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
  }
}

function connect(
  database: IDBDatabase,
  adopt: (archive: ArchiveState) => void,
  status: (state: SyncStatus) => void,
  current: () => SyncStatus,
  owner?: OwnerAccess,
) {
  const canDownload = () =>
    !document.querySelector(
      'dialog[open], [data-plan-form], details[open] [data-archive-family-form]',
    )
  const afterEdit = new MutationObserver(() => {
    if (canDownload()) void client.sync()
  })
  let retry: number | undefined
  const client = createSync({
    request: owner?.request,
    read: () => readArchive(database),
    async commit(update) {
      const next = await updateArchive(database, update)
      adopt(next)
      return next
    },
    canDownload,
    status(value) {
      afterEdit.disconnect()
      window.clearTimeout(retry)
      if (value === 'deferred') {
        afterEdit.observe(document.body, {
          subtree: true,
          childList: true,
          attributeFilter: ['open'],
        })
      } else if (value === 'offline' || value === 'error') {
        retry = window.setTimeout(() => {
          if (!document.hidden && navigator.onLine) void client.sync()
        }, 60000)
      }
      status(value)
    },
  })
  window.addEventListener('online', client.sync)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && current() !== 'conflict') void client.sync()
  })
  return client
}

type Workset = Awaited<ReturnType<typeof openWorkset>>
type Snapshot = {
  saved: ArchiveState
  model: ReturnType<typeof buildModel>
  page: Page
  navigation: number
  launch: Launch | undefined
  status: SyncStatus
}
type GlyphName = (typeof pages)[Page]['icon'] | 'mark' | 'upload' | 'download'

function Glyph({ name }: { name: GlyphName }) {
  switch (name) {
    case 'workout':
    case 'mark':
      return (
        <svg
          aria-hidden="true"
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <g transform={name === 'mark' ? 'rotate(-32 12 12)' : undefined}>
            <path d="M1 12h22M3 9v6m3-9v12M18 6v12m3-9v6" />
          </g>
        </svg>
      )
    case 'calendar':
    case 'data':
    case 'chart':
    case 'upload':
    case 'download': {
      const paths = {
        calendar: (
          <>
            <rect x="3" y="5" width="18" height="16" rx="2" />

            <path d="M16 3v4M8 3v4M3 10h18" />
          </>
        ),
        data: (
          <>
            <ellipse cx="12" cy="5" rx="8" ry="3" />

            <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
          </>
        ),
        chart: <path d="M4 3v17h17M9 15v-5m5 5V5m5 10V8" />,
        upload: <path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4" />,
        download: <path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4" />,
      }
      return (
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
        >
          {paths[name]}
        </svg>
      )
    }
    default:
      return <Icon name={name} />
  }
}

function Links({ items, current }: { items: readonly Page[]; current: Page }) {
  return items.map((page) => (
    <a
      key={page}
      data-page={page}
      href={`#${page}`}
      aria-current={current === page ? 'page' : undefined}
    >
      <Glyph name={pages[page].icon} />

      <span>
        {page === 'log' ? (
          <>
            Log<span className="max-md:hidden"> workout</span>
          </>
        ) : (
          pages[page].label
        )}
      </span>
    </a>
  ))
}

const mobilePages = ['log', 'plans', 'history', 'library', 'notes'] as const

function Rail({ page }: { page: Page }) {
  return (
    <aside className="rail">
      <a className="brand" href="#overview" aria-label="Workset overview">
        <span className="brand-mark">
          <Glyph name="mark" />
        </span>

        <span>Workset</span>
      </a>

      <nav className="desktop-nav" aria-label="Main navigation">
        <Links
          current={page}
          items={[
            'log',
            'plans',
            'history',
            'library',
            'equipment',
            'notes',
            'overview',
          ]}
        />
      </nav>

      <div className="rail-bottom">
        <nav className="desktop-nav" aria-label="Data tools">
          <Links current={page} items={['data']} />
        </nav>

        <p>
          <span className="rail-light" /> Personal training log
        </p>
      </div>

      <div className="mobile-tools">
        <a
          className="mobile-data"
          href="#overview"
          aria-label="Training overview"
        >
          <Glyph name="chart" />
        </a>

        <a className="mobile-data" href="#equipment" aria-label="Gym equipment">
          <Glyph name="workout" />
        </a>

        <a className="mobile-data" href="#data" aria-label="Import and backup">
          <Glyph name="data" />
        </a>
      </div>
    </aside>
  )
}
const syncMessages: Record<SyncStatus, string> = {
  pending: 'Changes saved on this device. Waiting to sync.',
  syncing: 'Syncing…',
  synced: 'Up to date. Drafts stay on this device.',
  offline:
    'Offline. Changes are saved on this device and will sync when you reconnect.',
  error:
    'Sync failed. Your data is still on this device. Check your connection and sign-in, then retry.',
  conflict:
    'Both copies changed. Choose which complete archive to keep. Export a backup first to keep a copy of this device’s data.',
  deferred: 'Sync will continue when you finish editing.',
}
const warnings: Partial<Record<SyncStatus, string>> = {
  offline: 'Offline',
  error: 'Sync failed',
  conflict: 'Sync conflict',
}

function SyncPanel({
  client,
  status,
}: {
  client: ReturnType<typeof createSync>
  status: SyncStatus
}) {
  const [choice, setChoice] = useState<SyncChoice>('local')
  const dialog = useRef<HTMLDialogElement>(null)
  const choices: Record<SyncChoice, string> = {
    local: 'Keep this device',
    remote: 'Keep cloud copy',
  }
  function select(next: SyncChoice) {
    setChoice(next)
    dialog.current?.showModal()
  }
  return (
    <section className="panel data-panel mb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="mt-0">Supabase sync</h2>

          <p id="sync-status" role="status">
            {syncMessages[status]}
          </p>
        </div>

        <button
          className="button secondary"
          id="sync-now"
          type="button"
          disabled={status === 'syncing' || status === 'pending'}
          onClick={client.sync}
        >
          Sync now
        </button>
      </div>

      {status === 'conflict' && (
        <div id="sync-conflict">
          <div className="data-actions">
            <button
              className="button secondary"
              data-choice="local"
              type="button"
              onClick={() => select('local')}
            >
              {choices.local}
            </button>

            <button
              className="button secondary"
              data-choice="remote"
              type="button"
              onClick={() => select('remote')}
            >
              {choices.remote}
            </button>
          </div>
        </div>
      )}

      <dialog ref={dialog} id="sync-dialog" aria-labelledby="sync-heading">
        <h2 id="sync-heading">{choices[choice]}?</h2>

        <p>
          This replaces the other copy, including its workouts, plans and
          equipment. You cannot undo it.
        </p>

        <div className="data-actions">
          <button
            className="button secondary"
            type="button"
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>

          <button
            className="button primary"
            type="button"
            onClick={() => {
              dialog.current?.close()
              void client.resolve(choice)
            }}
          >
            Replace other copy
          </button>
        </div>
      </dialog>
    </section>
  )
}

function DataPage({
  app,
  model,
  status,
}: {
  app: Workset
  model: Snapshot['model']
  status: SyncStatus
}) {
  const [message, report] = useState('')
  const [backup, prepare] = useState<ArchiveRecords>()
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  async function importFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    input.value = ''
    report('')
    setBusy(true)
    try {
      const text = await file.text()
      if (input.id === 'csv-file') {
        const next = parseGymHeroCsv(text, file.name)
        await app.persist((state) => ({
          ...state,
          csv: { name: file.name, text },
        }))
        notify(
          `${next.workouts.length.toLocaleString('en')} workouts imported.`,
        )
      } else {
        const parsed: unknown = JSON.parse(text)
        const next = validateBackup(parsed)
        buildModel(loadCsv(next.csv), next)
        prepare(next)
        dialog.current?.showModal()
      }
    } catch (error) {
      report(
        (input.id === 'csv-file' ? 'Import failed. ' : 'Restore failed. ') +
          (error instanceof Error ? error.message : 'Check your file.'),
      )
    } finally {
      setBusy(false)
    }
  }
  async function restore() {
    if (!backup || busy) return
    setBusy(true)
    try {
      await app.persist(() => backup)
      discardDraft()
      notify('Workset backup restored.')
    } catch (error) {
      report(
        error instanceof Error
          ? error.message
          : 'Could not restore the backup.',
      )
    } finally {
      dialog.current?.close()
      setBusy(false)
    }
  }
  const { source } = model
  return (
    <>
      <header className="view-head">
        <div>
          <h1>Import &amp; backup</h1>

          <p>
            {app.sync
              ? 'Manage your saved workouts across devices.'
              : 'Manage the training data stored in this browser.'}
          </p>
        </div>
      </header>

      {app.owner && (
        <Button
          className="button secondary mb-4"
          variant="outline"
          onClick={() =>
            void app.owner
              ?.signOut()
              .catch(() => notify('Could not sign out. Try again.'))
          }
        >
          Sign out on this device
        </Button>
      )}

      {app.sync && <SyncPanel client={app.sync} status={status} />}

      <div className="data-grid">
        <section className="panel data-panel">
          <span className="metric-icon">
            <Glyph name="upload" />
          </span>

          <h2>Gym Hero export</h2>

          <p>
            {source
              ? source.name +
                ' · ' +
                source.rows.toLocaleString('en') +
                ' source rows'
              : 'Choose your Gym Hero CSV to bring in past workouts, sets, and notes.'}
          </p>

          <label className="button secondary file-picker">
            <Glyph name="upload" /> {source ? 'Replace CSV' : 'Choose CSV'}
            <input
              disabled={busy}
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void importFile(e.currentTarget)}
            />
          </label>

          {source && (
            <p className="data-hint">
              Replacing the CSV keeps your workouts logged in Workset and your
              movement assignments.
            </p>
          )}
        </section>

        <section className="panel data-panel">
          <span className="metric-icon">
            <Glyph name="download" />
          </span>

          <h2>Workset backup</h2>

          <p>
            Save your CSV, logged workouts, exercise library, gyms, photos and
            plans in one JSON file. Finish your current workout first. Drafts
            are excluded.
          </p>

          <div className="data-actions">
            <button
              className="button secondary"
              type="button"
              id="export-backup"
              onClick={app.exportBackup}
            >
              <Glyph name="download" /> Export backup
            </button>

            <label className="button secondary file-picker">
              <Glyph name="upload" /> Restore backup
              <input
                disabled={busy}
                id="backup-file"
                type="file"
                accept=".json,application/json"
                onChange={(e) => void importFile(e.currentTarget)}
              />
            </label>
          </div>
        </section>
      </div>

      <p id="data-message" role="status" className="data-message">
        {message}
      </p>

      <details className="mt-6 text-xs text-muted">
        <summary className="min-h-11 py-3">Nunito font licence</summary>

        <p className="whitespace-pre-wrap">{nunitoLicense}</p>
      </details>

      <dialog
        ref={dialog}
        id="restore-dialog"
        aria-labelledby="restore-title"
        onClose={() => prepare(undefined)}
      >
        <h2 id="restore-title">Restore this backup?</h2>

        <p>
          This replaces your saved archive, photos, gym records and plans{' '}
          {app.sync ? 'on all synced devices' : 'in this browser'}. It also
          clears your open draft on this device. Export your current data first
          if you want to keep a copy.
        </p>

        <div className="data-actions">
          <button
            className="button secondary"
            type="button"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>

          <button
            className="button primary"
            type="button"
            disabled={busy || !backup}
            onClick={restore}
          >
            Restore
          </button>
        </div>
      </dialog>
    </>
  )
}

// Existing renderers own their subtree, including any delegated listeners.
// A fresh container on each mount prevents old handlers from being retained.
function ArchivePage({
  app,
  page,
  model,
}: {
  app: Workset
  page: Exclude<Page, 'plans' | 'log' | 'data' | 'equipment'>
  model: Snapshot['model']
}) {
  const host = useRef<HTMLDivElement>(null)
  const [months, changeMonths] = useState(0)
  useLayoutEffect(() => {
    const root = document.createElement('div')
    host.current?.replaceChildren(root)
    if (page === 'overview')
      renderDashboard(root, model, {
        months,
        changeMonths,
        navigate: app.navigate,
        openSession: app.openSession,
        openVariant: app.openVariant,
      })
    else
      renderArchiveView(root, page, model, app.archiveView, app.archiveActions)
    return () => root.remove()
  }, [app, months, page, model])
  return <div ref={host} />
}

function PageContent({ app, snapshot }: { app: Workset; snapshot: Snapshot }) {
  const { page, model, saved, status, launch } = snapshot
  if (page === 'data')
    return <DataPage app={app} model={model} status={status} />
  if (page === 'plans')
    return (
      <Plans
        model={model}
        planState={saved.planState}
        gyms={saved.gyms}
        machines={saved.machines}
        notify={notify}
        openWorkout={app.openSession}
        launchPlannedSession={(session, template) =>
          app.start(
            createPrefill(session, template, model.variants, saved.machines),
          )
        }
        savePlans={(planState) =>
          app.persist((state) => ({ ...state, planState }))
        }
      />
    )
  if (page === 'equipment')
    return (
      <Equipment
        gyms={saved.gyms}
        machines={saved.machines}
        variants={model.variants}
        notify={notify}
        navigate={app.navigate}
        saveEquipment={({ gyms, machines }) =>
          app.persist((state) => ({ ...state, gyms, machines }))
        }
      />
    )
  if (page !== 'log') return <ArchivePage app={app} page={page} model={model} />
  return (
    <>
      <header className="view-head log-heading">
        <h1>Log workout</h1>

        <QuickStart
          workouts={model.workouts}
          planState={saved.planState}
          start={app.start}
          variants={model.variants}
          machines={saved.machines}
        />
      </header>

      <div id="logger">
        <WorkoutLog
          variants={model.variants}
          variantProfiles={model.variantProfiles}
          families={model.families}
          machines={saved.machines}
          gyms={saved.gyms}
          lastGymId={saved.lastGymId}
          {...launch}
          navigate={app.navigate}
          saveTemplate={app.saveTemplate}
          saveWorkout={app.saveWorkout}
        />
      </div>
    </>
  )
}

function App({ app }: { app: Workset }) {
  const snapshot = useSyncExternalStore(app.subscribe, app.snapshot)
  const { page, navigation, status, saved } = snapshot
  const warning = warnings[status]
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    document.title = `${pages[page].label} · Workset`
    if (!navigation) return
    const heading = main.current?.querySelector('h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
    window.scrollTo(0, 0)
  }, [navigation, page])
  return (
    <div className="shell">
      <button
        className="skip"
        type="button"
        onClick={() => main.current?.focus()}
      >
        Skip to content
      </button>

      <Rail page={page} />

      <main id="main" tabIndex={-1} className="main" ref={main}>
        {!app.database && (
          <p className="data-warning" role="alert">
            Storage unavailable.{' '}
            {page !== 'data' ? (
              <a href="#data" className="underline">
                Export a backup
              </a>
            ) : (
              'Export a backup'
            )}{' '}
            before closing this tab.
          </p>
        )}

        {app.sync && warning && page !== 'data' && (
          <p
            id="sync-warning"
            role="status"
            className="mb-3 text-sm text-muted"
          >
            {warning} · {saved.sync?.dirty && 'Saved on this device · '}
            <a className="text-action underline" href="#data">
              Review sync
            </a>
          </p>
        )}

        <PageContent key={navigation} app={app} snapshot={snapshot} />
      </main>

      <nav className="mobile-nav" aria-label="Main navigation">
        <Links current={page} items={mobilePages} />
      </nav>
    </div>
  )
}

const container = document.getElementById('app')
if (!container) throw new Error('Missing Workset app container.')
const root = createRoot(container)
root.render(
  <main className="starting" role="status">
    Opening Workset…
  </main>,
)
async function startApp() {
  const owner =
    import.meta.env.MODE === 'workset-preview'
      ? await (await import('./sign-in.tsx')).authorize(
          root,
          <Glyph name="mark" />,
        )
      : undefined
  if (owner === null) return
  const app = await openWorkset(owner)
  root.render(<App app={app} />)
  void app.sync?.sync()
}
startApp().catch(() => {
  root.render(
    <main className="starting" role="alert">
      Workset could not open.
      <Button
        variant="outline"
        className="button secondary"
        onClick={() => location.reload()}
      >
        Retry
      </Button>
    </main>,
  )
})
