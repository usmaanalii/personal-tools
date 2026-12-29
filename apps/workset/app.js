import './styles.css'
import nunitoLicense from '@fontsource-variable/nunito/LICENSE?raw'
import './log.css'
import { addQuickStart } from './quick-start.js'
import { validateBackup } from './backup.js'
import { createSync, markChanged, sameRecords } from './sync.js'
import { renderEquipment } from './equipment.js'
import { renderPlans } from './plans.js'
import { editVariation } from './variations.js'
import { createPrefill, recordWorkout } from './training.js'
import { buildModel, parseGymHeroCsv, updateSetup } from './data.js'
import { escapeHtml, renderDashboard } from './dashboard.js'
import { icon } from './icons.js'
import { renderLog, discardDraft } from './log.js'
import {
  createState,
  openArchive,
  readArchive,
  updateArchive,
} from './storage.js'
import { renderArchiveView } from './views.js'

const app = document.querySelector('#app')
const toast = document.querySelector('#toast')
const pages = [
  { id: 'overview', label: 'Overview', icon: 'overview' },
  { id: 'log', label: 'Log workout', icon: 'plus' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'library', label: 'Exercises', icon: 'library' },
  { id: 'notes', label: 'Notes', icon: 'notes' },
  { id: 'plans', label: 'Plans', icon: 'calendar' },
  { id: 'equipment', label: 'Equipment', icon: 'workout' },
  { id: 'data', label: 'Import & backup', icon: 'data' },
]
const archiveState = {}
let saved = createState()
let parsed = null
let model = buildModel(null)
let database
let embeddedCsv = null
let initialExercise
let prefill
let currentPage
let dashboardMonths = 0
let toastTimer
let syncClient
let syncState = 'syncing'

function activePage() {
  const id = location.hash.slice(1)
  if (pages.some((page) => page.id === id)) return id
  return 'log'
}

function notify(message) {
  clearTimeout(toastTimer)
  toast.textContent = message
  toast.classList.add('show-toast')
  toastTimer = setTimeout(() => toast.classList.remove('show-toast'), 5400)
}

function setModel() {
  model = buildModel(parsed, saved)
}

function adoptArchive(next) {
  const previous = currentCsv()
  const changed = !sameRecords(saved, next)
  saved = next
  if (!changed) return false
  const csv = currentCsv()
  if (csv?.text !== previous?.text || csv?.name !== previous?.name)
    parsed = csv ? parseGymHeroCsv(csv.text, csv.name) : null
  setModel()
  return true
}

async function persist(update) {
  const write = (state) => {
    const next = update(state)
    // The hosted version already carries this export. An explicit null
    // still means the user restored a backup without an imported archive.
    if (embeddedCsv && next.csv?.text === embeddedCsv.text) delete next.csv
    return syncClient ? markChanged(state, next) : next
  }
  adoptArchive(database ? await updateArchive(database, write) : write(saved))
  syncClient?.changed()
}

const syncMessages = {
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

function showSyncStatus() {
  if (!syncClient) return
  const status = document.querySelector('#sync-status')
  if (status) {
    status.textContent = syncMessages[syncState]
    document.querySelector('#sync-now').disabled = [
      'syncing',
      'pending',
    ].includes(syncState)
    document.querySelector('#sync-conflict').hidden = syncState !== 'conflict'
    return
  }
  let notice = document.querySelector('#sync-warning')
  const warnings = {
    conflict: 'Sync conflict',
    error: 'Sync failed',
    offline: 'Offline',
  }
  if (!Object.hasOwn(warnings, syncState)) {
    notice?.remove()
    return
  }
  if (!notice) {
    notice = document.createElement('p')
    notice.id = 'sync-warning'
    notice.className = 'mb-3 text-sm text-muted'
    notice.setAttribute('role', 'status')
    document.querySelector('#main')?.prepend(notice)
  }
  notice.innerHTML = `${warnings[syncState]} · ${saved.sync?.dirty ? 'Saved on this device · ' : ''}<a class="text-action underline" href="#data">Review sync</a>`
}

function enableSync() {
  const canDownload = () =>
    !document.querySelector(
      'dialog[open], [data-plan-form], details[open] [data-archive-family-form]',
    )
  const afterEdit = new MutationObserver(() => {
    if (canDownload()) syncClient.sync()
  })
  let retry
  syncClient = createSync({
    read: () => readArchive(database),
    async commit(update) {
      const next = await updateArchive(database, update)
      // Acknowledging a local write shouldn't rebuild the screen. Drafts
      // are device-local and a network reply should never close a keyboard.
      if (
        adoptArchive(next) &&
        canDownload() &&
        !document.activeElement?.matches(
          'input, textarea, select, [contenteditable]',
        )
      ) {
        render()
      }
      return next
    },
    canDownload,
    status(value) {
      syncState = value
      afterEdit.disconnect()
      clearTimeout(retry)
      if (value === 'deferred') {
        afterEdit.observe(document.body, {
          subtree: true,
          childList: true,
          attributeFilter: ['open'],
        })
      } else if (value === 'offline' || value === 'error') {
        retry = setTimeout(() => {
          if (!document.hidden && navigator.onLine) syncClient.sync()
        }, 60000)
      }
      showSyncStatus()
    },
  })
  window.addEventListener('online', syncClient.sync)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && syncState !== 'conflict') syncClient.sync()
  })
}

function navigate(page) {
  if (location.hash === `#${page}`) render()
  else location.hash = page
}

function navigationLinks(items, compact = false) {
  return items
    .map(
      ({ id, label, icon: glyph }) =>
        `<a href="#${id}" data-page="${id}"${id === currentPage ? ' aria-current="page"' : ''}>${icon(glyph, 19)}<span>${compact && id === 'log' ? 'Log' : label}</span></a>`,
    )
    .join('')
}

function startSession(session, template) {
  prefill = createPrefill(session, template, model.variants, saved.machines)
  navigate('log')
}

function render({ focus = false } = {}) {
  currentPage = activePage()
  app.innerHTML = `<div class="shell">
    <aside class="rail">
      <a class="brand" href="#overview" aria-label="Workset overview"><span class="brand-mark">${icon('mark', 21)}</span><span>Workset</span></a>
      <nav class="desktop-nav" aria-label="Main navigation">${navigationLinks([pages[1], pages[5], pages[2], pages[3], pages[6], pages[4], pages[0]])}</nav>
      <div class="rail-bottom"><nav class="desktop-nav" aria-label="Data tools">${navigationLinks(pages.slice(7))}</nav><p><span class="rail-light"></span> Personal training log</p></div>
      <div class="mobile-tools">
        <a class="mobile-data" href="#overview" aria-label="Training overview">${icon('chart', 21)}</a>
        <a class="mobile-data" href="#equipment" aria-label="Gym equipment">${icon('workout', 22)}</a>
        <a class="mobile-data" href="#data" aria-label="Import and backup">${icon('data', 20)}</a>
      </div>
    </aside>
    <main id="main" tabindex="-1" class="main"></main>
    <nav class="mobile-nav" aria-label="Main navigation">${navigationLinks([pages[1], pages[5], pages[2], pages[3], pages[4]], true)}</nav>
  </div>`
  const main = document.querySelector('#main')
  const handlers = {
    navigate,
    openSession(id) {
      archiveState.historySession = id
      navigate('history')
    },
    openVariant(id) {
      archiveState.libraryQuery = ''
      archiveState.libraryGroup = ''
      archiveState.libraryFamily = null
      archiveState.libraryVariant = id
      navigate('library')
    },
    changeMonths(months) {
      dashboardMonths = months
      renderDashboard(main, model, handlersWithMonths())
      main.querySelector('#months')?.focus()
    },
    logVariation(variant) {
      initialExercise = variant?.id
      navigate('log')
    },
    repeatWorkout(workout) {
      startSession(
        { id: '', title: workout.title, purpose: workout.purpose },
        { ...workout, note: '' },
      )
    },
    editVariation(variant, movement = '') {
      editVariation({
        variant,
        movement,
        families: model.families,
        profiles: saved.variantProfiles,
        notify,
        async onSave(profile) {
          await persist((state) => {
            const { name } = profile
            const familyOverrides = { ...state.familyOverrides }
            delete familyOverrides[name]
            return {
              ...state,
              familyOverrides,
              variantProfiles: { ...state.variantProfiles, [name]: profile },
            }
          })
          handlers.openVariant(profile.name)
        },
      })
    },
    async saveSetup(workout, setup) {
      await persist((state) => updateSetup(state, workout, setup))
      handlers.openSession(workout.id)
      notify('Workout setup saved.')
    },
    async saveFamily(variantId, name) {
      try {
        await persist((state) => {
          const overrides = new Map(Object.entries(state.familyOverrides))
          if (name === null) overrides.delete(variantId)
          else overrides.set(variantId, name)
          return { ...state, familyOverrides: Object.fromEntries(overrides) }
        })
        if (currentPage === 'library') {
          renderArchiveView(main, 'library', model, archiveState, handlers)
          main.querySelector('#archive-variant-select')?.focus()
        }
        notify(
          name === null ? 'Original movement restored.' : 'Movement updated.',
        )
      } catch {
        notify('The movement could not be saved. Try again.')
      }
    },
  }
  const handlersWithMonths = () => ({ ...handlers, months: dashboardMonths })
  if (currentPage === 'overview')
    renderDashboard(main, model, handlersWithMonths())
  else if (currentPage === 'log') {
    main.innerHTML = `<header class="view-head log-heading"><h1>Log workout</h1><div data-start></div></header><div id="logger"></div>`
    addQuickStart(
      main.querySelector('[data-start]'),
      model.workouts,
      saved.planState,
      startSession,
      handlers.repeatWorkout,
    )
    renderLog(main.querySelector('#logger'), {
      variants: model.variants,
      variantProfiles: model.variantProfiles,
      families: model.families,
      machines: saved.machines,
      gyms: saved.gyms,
      lastGymId: saved.lastGymId,
      initialExercise,
      prefill,
      navigate,
      async saveTemplate(template) {
        await persist((state) => ({
          ...state,
          planState: {
            ...state.planState,
            templates: [template, ...state.planState.templates],
          },
        }))
        notify('Template saved in Plans.')
      },
      async saveWorkout(workout) {
        await persist((state) => recordWorkout(state, workout))
        handlers.openSession(workout.id)
        notify('Workout saved.')
      },
    })
    initialExercise = undefined
    prefill = undefined
  } else if (currentPage === 'equipment') {
    renderEquipment(main, {
      gyms: saved.gyms,
      machines: saved.machines,
      variants: model.variants,
      notify,
      navigate,
      saveEquipment({ gyms, machines }) {
        return persist((state) => ({ ...state, gyms, machines }))
      },
    })
  } else if (currentPage === 'plans') {
    renderPlans(main, {
      model,
      planState: saved.planState,
      gyms: saved.gyms,
      machines: saved.machines,
      notify,
      openWorkout: handlers.openSession,
      launchPlannedSession: startSession,
      savePlans(planState) {
        return persist((state) => ({ ...state, planState }))
      },
    })
  } else if (currentPage === 'data') renderData(main)
  else renderArchiveView(main, currentPage, model, archiveState, handlers)
  if (!database && currentPage !== 'data') {
    main.insertAdjacentHTML(
      'afterbegin',
      '<div class="data-warning" role="alert">Storage unavailable. <a href="#data" class="underline">Export a backup</a> before closing this tab.</div>',
    )
  }
  showSyncStatus()
  document.title = `${pages.find((page) => page.id === currentPage).label} · Workset`
  if (focus) {
    const heading = main.querySelector('h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }
}

function currentCsv() {
  return Object.hasOwn(saved, 'csv') ? saved.csv : embeddedCsv
}

function downloadBackup() {
  const { sync, ...records } = saved
  const data = { version: 2, ...records, csv: currentCsv() }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = `workset-backup-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function renderData(main) {
  main.innerHTML = `<header class="view-head"><div><h1>Import &amp; backup</h1><p>${syncClient ? 'Manage your saved workouts across devices.' : 'Manage the training data stored in this browser.'}</p></div></header>
    ${database ? '' : '<p class="data-warning" role="status">Browser storage is unavailable. Export a backup before closing this tab.</p>'}
    ${
      syncClient
        ? `<section class="panel data-panel mb-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0 flex-1"><h2 class="mt-0">Supabase sync</h2><p id="sync-status" role="status"></p></div>
        <button class="button secondary" id="sync-now">Sync now</button>
      </div>
      <div id="sync-conflict" hidden><div class="data-actions">
        <button class="button secondary" data-choice="local">Keep this device</button>
        <button class="button secondary" data-choice="remote">Keep cloud copy</button>
      </div></div>
      <dialog id="sync-dialog" aria-labelledby="sync-heading"><form method="dialog">
        <h2 id="sync-heading"></h2><p>This replaces the other copy, including its workouts, plans and equipment. You cannot undo it.</p>
        <div class="data-actions"><button class="button secondary" value="cancel" autofocus>Cancel</button><button class="button primary" value="confirm">Replace other copy</button></div>
      </form></dialog>
    </section>`
        : ''
    }
    <div class="data-grid">
      <section class="panel data-panel"><span class="metric-icon">${icon('upload', 20)}</span><h2>Gym Hero export</h2>
        <p>${model.source ? `${escapeHtml(model.source.name)} · ${model.source.rows.toLocaleString('en')} source rows` : 'Choose your Gym Hero CSV to bring in past workouts, sets, and notes.'}</p>
        <label class="button secondary file-picker">${icon('upload', 17)} ${model.source ? 'Replace CSV' : 'Choose CSV'}<input id="csv-file" type="file" accept=".csv,text/csv"></label>
        ${model.source ? '<p class="data-hint">Replacing the CSV keeps your workouts logged in Workset and your movement assignments.</p>' : ''}
      </section>
      <section class="panel data-panel"><span class="metric-icon">${icon('download', 20)}</span><h2>Workset backup</h2>
        <p>Save your CSV, logged workouts, exercise library, gyms, photos and plans in one JSON file. Finish your current workout first. Drafts are excluded.</p>
        <div class="data-actions"><button class="button secondary" id="export-backup">${icon('download', 17)} Export backup</button>
          <label class="button secondary file-picker">${icon('upload', 17)} Restore backup<input id="backup-file" type="file" accept=".json,application/json"></label></div>
      </section>
    </div><p id="data-message" role="status" class="data-message"></p>
    <details class="mt-6 text-xs text-muted"><summary class="min-h-11 py-3">Nunito font licence</summary><p class="whitespace-pre-wrap">${escapeHtml(nunitoLicense)}</p></details>
    <dialog id="restore-dialog"><form method="dialog"><h2>Restore this backup?</h2><p>This replaces your saved archive, photos, gym records and plans ${syncClient ? 'on all synced devices' : 'in this browser'}. It also clears your open draft on this device. Export your current data first if you want to keep a copy.</p><div class="data-actions"><button class="button secondary" value="cancel" autofocus>Cancel</button><button class="button primary" value="restore">Restore</button></div></form></dialog>`
  if (syncClient) {
    main.querySelector('#sync-now').onclick = syncClient.sync
    const confirm = main.querySelector('#sync-dialog')
    for (const button of main.querySelectorAll('[data-choice]')) {
      button.onclick = () => {
        confirm.returnValue = 'cancel'
        confirm.querySelector('#sync-heading').textContent =
          `${button.textContent}?`
        confirm.onclose = () => {
          if (confirm.returnValue === 'confirm')
            syncClient.resolve(button.dataset.choice)
        }
        confirm.showModal()
      }
    }
  }
  const message = main.querySelector('#data-message')
  const dialog = main.querySelector('#restore-dialog')
  let candidate = null
  main.querySelector('#export-backup').addEventListener('click', downloadBackup)
  main.querySelector('#csv-file').addEventListener('change', async (event) => {
    const file = event.target.files[0]
    if (!file) return
    try {
      const csv = { name: file.name, text: await file.text() }
      const next = parseGymHeroCsv(csv.text, csv.name)
      await persist((state) => ({ ...state, csv }))
      render()
      notify(`${next.workouts.length.toLocaleString('en')} workouts imported.`)
    } catch (error) {
      message.textContent = error.message
      event.target.value = ''
    }
  })
  main
    .querySelector('#backup-file')
    .addEventListener('change', async (event) => {
      const file = event.target.files[0]
      if (!file) return
      try {
        const next = validateBackup(JSON.parse(await file.text()))
        const csv = next.csv
        const archive = csv ? parseGymHeroCsv(csv.text, csv.name) : null
        buildModel(archive, next)
        candidate = next
        dialog.returnValue = 'cancel'
        dialog.showModal()
      } catch (error) {
        message.textContent = `Restore failed. ${error.message}`
      } finally {
        event.target.value = ''
      }
    })
  dialog.addEventListener('close', async () => {
    if (dialog.returnValue !== 'restore' || !candidate) return
    try {
      await persist(() => candidate)
      discardDraft()
      render()
      notify('Workset backup restored.')
    } catch (error) {
      message.textContent = `Restore failed. ${error.message}`
    }
  })
}

async function start() {
  const seed = document.querySelector('#workset-seed')?.textContent
  if (seed)
    embeddedCsv = { name: 'gym-hero-export.csv', text: JSON.parse(seed) }
  try {
    database = await openArchive()
    saved = await readArchive(database)
  } catch {
    database = undefined
  }
  const csv = currentCsv()
  try {
    if (csv) parsed = parseGymHeroCsv(csv.text, csv.name)
    setModel()
  } catch {
    notify(
      'The saved archive could not be read. Choose your CSV in Import & backup.',
    )
  }
  if (database && document.querySelector('meta[name="workset-sync"]'))
    enableSync()
  render()
  syncClient?.sync()
}

window.addEventListener('hashchange', (event) => {
  if (new URL(event.newURL).hash === '#main') return
  render({ focus: true })
  window.scrollTo(0, 0)
})
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault()
  document.querySelector('#main')?.focus()
})
app.innerHTML = '<main class="starting" role="status">Opening Workset…</main>'
start()
