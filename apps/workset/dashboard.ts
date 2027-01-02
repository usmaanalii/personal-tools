import { icon } from './icons.ts'
import type { TrainingModel } from './data.ts'
import type { Workout } from './model.ts'

export type DashboardHandlers = {
  months: number
  navigate(page: 'data'): void
  openSession(id: string): void
  openVariant(id: string): void
  changeMonths(months: number): void
}

const dateFormatter = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const monthFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  timeZone: 'UTC',
})

export function escapeHtml(value: unknown) {
  const characters: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }
  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) => characters[character] ?? character,
  )
}

function dateLabel(date: string) {
  const parsed = new Date(`${date?.slice(0, 10)}T00:00:00Z`)
  return Number.isFinite(parsed.getTime())
    ? dateFormatter.format(parsed)
    : 'Date missing'
}

function metric(
  glyph: Parameters<typeof icon>[0],
  title: string,
  value: number,
  detail: string,
) {
  return `<div class="metric"><span class="metric-icon">${icon(glyph, 18)}</span><div><dt>${title}</dt><dd>${Number(value).toLocaleString('en')}</dd><span>${detail}</span></div></div>`
}

function activityChart(workouts: Workout[], anchor: string, months: number) {
  const year = Number(anchor.slice(0, 4))
  const month = Number(anchor.slice(5, 7))
  const annual = months === 0
  const counts = new Map<string, number>()
  for (const workout of workouts) {
    if (!workout.date) continue
    const key = workout.date.slice(0, annual ? 4 : 7)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const firstYear = annual
    ? Math.min(...Array.from(counts.keys(), Number))
    : year
  const data = Array.from(
    { length: annual ? year - firstYear + 1 : months },
    (_, index) => {
      if (annual) {
        const label = String(firstYear + index)
        return { label, fullLabel: label, value: counts.get(label) ?? 0 }
      }
      const date = new Date(Date.UTC(year, month - months + index, 1))
      const label = monthFormatter.format(date)
      return {
        label,
        fullLabel: `${label} ${date.getUTCFullYear()}`,
        value: counts.get(date.toISOString().slice(0, 7)) ?? 0,
      }
    },
  )
  const max = Math.max(
    4,
    Math.ceil(Math.max(...data.map((item) => item.value)) / 4) * 4,
  )
  const grid = [max, max * 0.75, max * 0.5, max * 0.25, 0]
  const label = data
    .map((item) => `${item.fullLabel}: ${item.value}`)
    .join(', ')
  return `<div role="img" aria-label="Workouts by ${annual ? 'year' : 'month'}. ${label}" class="chart">
    <div class="chart-scale" aria-hidden="true">${grid.map((tick) => `<span>${tick}</span>`).join('')}</div>
    <div class="chart-area" aria-hidden="true"><div class="chart-grid">${grid.map(() => '<span></span>').join('')}</div>
    <div class="chart-bars${data.length > 8 ? ' chart-many' : ''}" style="--columns:${data.length}">${data.map((item, index) => `<div class="chart-column" title="${item.fullLabel} · ${item.value} workouts"><div class="chart-track"><div class="chart-bar ${index === data.length - 1 ? 'chart-latest' : ''}" style="--bar-height:${(item.value / max) * 100}%"></div></div><span class="chart-month">${item.label}</span></div>`).join('')}</div></div>
  </div>`
}

export function renderDashboard(
  root: HTMLElement,
  model: TrainingModel,
  {
    months,
    navigate,
    openSession,
    openVariant,
    changeMonths,
  }: DashboardHandlers,
) {
  const { stats, workouts, families, notes } = model
  const recent = workouts.slice(0, 5)
  const frequent = [...families]
    .filter((family) => family.workoutCount)
    .sort((left, right) => right.workoutCount - left.workoutCount)
    .slice(0, 3)
  const recentNote = notes[0]
  root.innerHTML = `<div class="overview">
    <header class="view-head overview-head">
      <div><h1>Training overview</h1><p>${stats.firstDate ? `<span class="date-range">${icon('calendar', 16)} ${dateLabel(stats.firstDate)} – ${dateLabel(stats.lastDate)}</span>` : 'Import your training history or log a new workout.'}</p></div>
      <a class="button primary" href="#log">${icon('plus', 18)} Log workout</a>
    </header>
    ${
      stats.workoutCount
        ? `
    <dl class="metrics">
      ${metric('workout', 'Workouts', stats.workoutCount, 'Training sessions')}
      ${metric('layers', 'Sets', stats.setCount, 'Recorded sets')}
      ${metric('library', 'Movements', stats.familyCount, 'Distinct exercises')}
      ${metric('notes', 'Notes', stats.noteCount, 'Dated entries')}
    </dl>
    <div class="dashboard-layout">
      <div class="dashboard-main">
        <section class="panel chart-panel" aria-labelledby="activity-heading">
          <div class="panel-head"><div><h2 id="activity-heading">Training activity</h2><p>Workouts per ${months === 0 ? 'year' : 'month'}</p></div>
          <label class="chart-period"><span class="sr-only">Activity window</span><select id="months"><option value="12">Last 12 months</option><option value="6">Last 6 months</option><option value="0">All years</option></select></label></div>
          ${stats.lastDate ? activityChart(workouts, stats.lastDate, months) : '<p class="panel-empty">Dated workouts will appear here.</p>'}
          <div class="chart-caption"><span></span> Window ends with your latest recorded workout</div>
        </section>
        <section class="panel recent-panel" aria-labelledby="recent-heading">
          <div class="panel-head"><div><h2 id="recent-heading">Recent workouts</h2></div><a class="text-link" href="#history">View history ${icon('forward', 15)}</a></div>
          <div class="recent-table"><div class="recent-table-head" aria-hidden="true"><span>Workout</span><span>Date</span><span>Sets</span><span></span></div>
          ${recent.map((workout, index) => `<button class="recent-row" data-session="${index}"><span class="recent-title"><span class="row-icon">${icon('workout', 17)}</span><span>${escapeHtml(workout.title)}<small>${workout.exercises.length} ${workout.exercises.length === 1 ? 'exercise' : 'exercises'}${workout.source === 'local' ? ' · Logged here' : ''}</small></span></span><span class="recent-date">${dateLabel(workout.date)}</span><span class="recent-count" aria-label="${workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)} sets">${workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)}</span><span class="recent-arrow">${icon('arrow', 17)}</span></button>`).join('')}</div>
        </section>
      </div>
      <aside class="dashboard-side" aria-label="Archive shortcuts">
        <section class="panel family-panel"><div class="panel-head"><div><h2>Top movements</h2><p>Most frequently logged</p></div><span class="panel-icon">${icon('layers', 20)}</span></div>
        ${frequent.length ? frequent.map((family, index) => `<button class="family-link" data-family="${index}"><span><strong>${escapeHtml(family.name)}</strong><small>${family.workoutCount} workout${family.workoutCount === 1 ? '' : 's'} · ${family.setCount} set${family.setCount === 1 ? '' : 's'}</small></span>${icon('arrow', 17)}</button>`).join('') : '<p class="panel-empty">Your most logged movements will appear here.</p>'}
        <a class="side-link" href="#library">Browse exercise library ${icon('forward', 16)}</a></section>
        <section class="panel note-panel"><div class="panel-head"><div><h2>Latest note</h2></div><span class="panel-icon">${icon('notes', 20)}</span></div>
        ${recentNote ? `<div class="note-preview"><p>${escapeHtml(recentNote.text)}</p><div>${dateLabel(recentNote.date)} · ${escapeHtml(recentNote.title)}</div></div>` : '<p class="panel-empty">Workout and exercise notes will appear here.</p>'}
        <a class="side-link" href="#notes">Open notes ${icon('forward', 16)}</a></section>
      </aside>
    </div>`
        : `<section class="panel welcome-panel"><span class="metric-icon">${icon('upload', 23)}</span><h2>Bring in your Gym Hero export</h2><p>See your old sets, exercise names, and notes in one place.</p><button class="button primary" id="import-shortcut">${icon('upload', 17)} Open import</button></section>`
    }
  </div>`
  const picker = root.querySelector<HTMLSelectElement>('#months')
  if (picker) {
    picker.value = String(months)
    picker.addEventListener('change', () => changeMonths(Number(picker.value)))
  }
  root
    .querySelector('#import-shortcut')
    ?.addEventListener('click', () => navigate('data'))
  root
    .querySelectorAll<HTMLButtonElement>('[data-session]')
    .forEach((button) => {
      const workout = recent[Number(button.dataset['session'])]
      if (workout)
        button.addEventListener('click', () => openSession(workout.id))
    })
  root
    .querySelectorAll<HTMLButtonElement>('[data-family]')
    .forEach((button) => {
      button.addEventListener('click', () => {
        const family = frequent[Number(button.dataset['family'])]
        if (!family) return
        const variant = [...family.variants].sort(
          (left, right) => right.workoutCount - left.workoutCount,
        )[0]
        if (variant) openVariant(variant.id)
      })
    })
}
