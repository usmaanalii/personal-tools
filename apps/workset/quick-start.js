import { escapeHtml } from './dashboard.js'
import { icon } from './icons.js'

function dateLabel(date) {
  if (!date) return ''
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function actionGroup(title, records, type) {
  if (!records.length) return ''
  const buttons = records.map((record, index) => {
    const detail = record.date
      ? dateLabel(record.date)
      : `${record.exercises.length} exercise${record.exercises.length === 1 ? '' : 's'}`
    return `<button class="prefill-row" data-source="${type}" data-index="${index}">
      <span>${escapeHtml(record.title)}${record.purpose && record.purpose !== 'normal' ? ` <span class="archive-pill">${escapeHtml({ deload: 'Deload', '1rm': '1RM test', trial: 'Equipment trial', 'one-off': 'One-off' }[record.purpose])}</span>` : ''}</span><small>${escapeHtml(detail)}</small>${icon('arrow', 15)}
    </button>`
  })
  return `<section><h3>${title}</h3>${buttons.join('')}</section>`
}

export function addQuickStart(root, workouts, planState, startSession, repeat) {
  const { templates, blocks } = planState
  const recent = workouts
    .filter((workout) => workout.exercises.length)
    .slice(0, 6)
  const sessions = blocks
    .flatMap((block) => block.sessions)
    .filter((session) => session.status !== 'completed')
    .sort((a, b) => a.date.localeCompare(b.date))
  const today = new Date()
  const day = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
  const planned = sessions.find((session) => session.date === day)
  const next = planned ?? recent[0]
  const shortcut = root.closest('main').querySelector('[data-shortcut]')
  if (next) {
    const count = next.exercises?.length
    const label = planned ? "Today's plan" : 'Repeat last workout'
    const detail = planned
      ? dateLabel(next.date)
      : `${count} exercise${count === 1 ? '' : 's'} · ${dateLabel(next.date)}`
    shortcut.innerHTML = `<button class="log-shortcut" type="button">
      <span class="log-shortcut-icon">${icon(planned ? 'calendar' : 'repeat', 22)}</span>
      <span class="min-w-0 text-left"><small>${label}</small><strong>${escapeHtml(next.title)}</strong><span class="log-shortcut-details">${detail}</span></span>
      ${icon('forward', 20)}
    </button>`
    shortcut.querySelector('button').onclick = () => {
      if (planned)
        startSession(
          next,
          templates.find((item) => item.id === next.templateId),
        )
      else repeat(next)
    }
  }
  const choices =
    actionGroup('Scheduled', sessions.slice(0, 5), 'planned') +
    actionGroup('Templates', templates, 'template') +
    actionGroup('Recent workouts', recent, 'history')
  if (!choices) {
    root.innerHTML = `<a class="text-link" href="#plans">${icon('calendar', 17)} Plan a workout</a>`
    return
  }
  root.innerHTML = `<button class="button secondary" data-quick-start>${icon('repeat', 17)} Prefill</button>
    <dialog class="prefill-dialog" aria-labelledby="prefill-heading">
      <div class="prefill-heading"><h2 id="prefill-heading">Prefill workout</h2><button class="button ghost" data-close>Close</button></div>
      ${choices}
      <a href="#plans" class="text-link">All plans ${icon('forward', 16)}</a>
    </dialog>`
  const dialog = root.querySelector('dialog')
  root.querySelector('[data-quick-start]').onclick = () => dialog.showModal()
  root.querySelector('[data-close]').onclick = () => dialog.close()
  dialog.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-source]')
    if (!button) return
    const { index, source } = button.dataset
    dialog.close()
    if (source === 'history') return repeat(recent[index])
    if (source === 'template') {
      const template = templates[index]
      startSession(
        { id: '', title: template.title, purpose: template.purpose },
        template,
      )
      return
    }
    const session = sessions[index]
    startSession(
      session,
      templates.find((template) => template.id === session.templateId),
    )
  })
}
