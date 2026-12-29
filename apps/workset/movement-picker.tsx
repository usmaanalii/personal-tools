import { Icon } from '@scratch-pages/ui'
import type { DraftExercise } from './draft.ts'
import type { Variant, Family } from './model.ts'
import { rangeChoices, rangePattern } from './ranges.ts'

type PickerProps = {
  exercise: DraftExercise
  families: Family[]
  select: (name: string) => void
  change: (exercise: DraftExercise) => void
}
function choices(families: Family[], search: string) {
  const query = search.trim().toLowerCase()
  const terms = query.split(/\s+/)
  const result = []
  for (const family of families) {
    const name = family.name.toLowerCase()
    const matches = family.variants.filter((v) =>
      terms.every(
        (term) => name.includes(term) || v.name.toLowerCase().includes(term),
      ),
    )
    if (!matches.length) continue
    const recent = matches.reduce((a, b) =>
      a.mostRecentDate >= b.mostRecentDate ? a : b,
    )
    const priority =
      name === query
        ? 3
        : name.startsWith(query)
          ? 2
          : name.includes(query)
            ? 1
            : 0
    result.push({ recent, priority })
  }
  return result
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        b.recent.mostRecentDate.localeCompare(a.recent.mostRecentDate) ||
        b.recent.setCount - a.recent.setCount,
    )
    .slice(0, query ? 10 : 5)
}

export function MovementPicker({
  exercise,
  families,
  select,
  change,
}: PickerProps) {
  const search = exercise.search ?? ''
  const results = choices(families, search)
  const typed = search.trim()
  return (
    <div className="grid min-w-0 gap-3">
      <label className="log-field relative">
        <span className="sr-only">Movement</span>

        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
          <Icon name="search" />
        </span>

        <input
          type="search"
          autoComplete="off"
          placeholder="Find or add an exercise"
          spellCheck={false}
          value={search}
          maxLength={180}
          className="pl-10!"
          enterKeyHint="go"
          onChange={(event) =>
            change({ ...exercise, search: event.currentTarget.value })
          }
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            const first = results[0]?.recent
            if (first || typed) select(first?.id ?? typed)
          }}
        />
      </label>

      {results.length > 0 && (
        <div>
          <h3 className="px-1 pb-1 text-sm font-bold text-muted">
            {typed ? 'Movements' : 'Recent exercises'}
          </h3>

          <ul className="divide-y divide-line">
            {results.map(({ recent }) => (
              <li key={recent.familyId}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center gap-2 rounded-md px-1 py-2 text-left font-bold hover:bg-tint"
                  onClick={() => select(recent.id)}
                >
                  <span className="min-w-0 flex-1">{recent.familyName}</span>

                  {recent.repTarget && (
                    <span className="shrink-0 text-sm font-semibold text-muted">
                      {recent.repTarget.replace('-', '–')} reps
                    </span>
                  )}

                  <span className="text-action">
                    <Icon name="add" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {typed && results[0]?.priority !== 3 && (
        <button
          type="button"
          className="button secondary"
          onClick={() => select(typed)}
        >
          Add “{typed}”
        </button>
      )}

      {exercise.name && (
        <button
          className="button ghost"
          type="button"
          onClick={() => change({ ...exercise, search: undefined })}
        >
          Keep current movement
        </button>
      )}
    </div>
  )
}

export function RepRange({
  variants,
  movement,
  repTarget,
  custom,
  choose,
}: {
  variants: Variant[]
  movement: string
  repTarget: string
  custom: string | undefined
  choose: (target: string, custom?: string) => void
}) {
  const ranges = rangeChoices(variants, movement, repTarget)
  const options = (values: string[]) =>
    values.map((r) => (
      <option key={r} value={r}>
        {r.replace('-', '–')}
      </option>
    ))
  return (
    <>
      <label className="log-field">
        <span className="log-label">Rep range</span>

        <select
          value={custom === undefined ? repTarget : 'custom'}
          onChange={(event) => {
            const value = event.currentTarget.value
            if (value === 'custom') choose('', '')
            else choose(value)
          }}
        >
          <option value="">No target</option>

          {ranges.saved.length > 0 && (
            <optgroup label="Saved ranges">{options(ranges.saved)}</optgroup>
          )}

          <optgroup label="Other ranges">{options(ranges.common)}</optgroup>

          <option value="custom">Custom…</option>
        </select>
      </label>

      {custom !== undefined && (
        <label className="log-field">
          <span className="log-label">Custom rep range</span>

          <input
            required
            pattern={rangePattern}
            title="Enter a range such as 6-8"
            placeholder="6-8"
            value={custom}
            onChange={(event) =>
              choose(event.currentTarget.value, event.currentTarget.value)
            }
          />
        </label>
      )}
    </>
  )
}
