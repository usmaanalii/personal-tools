import { useState } from 'react'
import { Icon } from '@scratch-pages/ui'
import { getTakeName, getDuration, type SavedTake } from './takes'
import { getRecordingLabel } from './takes'

function getFlagLabel(take: SavedTake) {
  if (take.checked === false) return 'Not checked'
  if (!take.matched) return 'Unmatched'

  return take.flags.length === 1 ? '1 flag' : `${take.flags.length} flags`
}

export function Compare({
  takes,
  open,
  remove,
}: {
  readonly takes: readonly SavedTake[]
  readonly open: (take: SavedTake) => void
  readonly remove: (id: number) => void
}) {
  const [selection, setFilter] = useState('')
  const labels = Array.from(new Set(takes.map(getRecordingLabel)))
  const filter = labels.includes(selection) ? selection : ''

  return (
    <section>
      <h1 className="my-6 font-serif text-4xl">Compare takes</h1>

      {takes.length === 0 ? (
        <p>Record or import audio to compare takes here.</p>
      ) : (
        <>
          <label className="flex items-center gap-4">
            Passage
            <select
              className="min-h-11 min-w-0 grow rounded-lg border border-stone-400 bg-transparent p-3 text-base"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All passages</option>

              {labels.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          </label>

          {takes.map((take, index) => {
            const label = getRecordingLabel(take)
            const name = getTakeName(takes.length - index)
            const judgements = Object.values(take.decisions)
            const falseAlarms = judgements.filter(
              (value) => value === 'False alarm',
            ).length

            if (filter && filter !== label) return null

            return (
              <article
                key={take.id}
                className="my-5 border-t border-stone-300 pt-3"
              >
                <button
                  type="button"
                  onClick={() => open(take)}
                  className="flex w-full items-center justify-between border-0 bg-[#e5efdd] px-3 text-base text-green-950 hover:bg-green-100"
                >
                  <strong>{name}</strong>{' '}
                  <span>{getDuration(take.duration)}</span>{' '}
                  <span className="flex items-center gap-1">
                    {getFlagLabel(take)}

                    <Icon name="next" />
                  </span>
                </button>

                <p className="my-2">
                  {label}

                  {take.checked !== false &&
                    ` · ${judgements.length - falseAlarms} agreed`}
                </p>

                <span>
                  {take.checked !== false &&
                    `${falseAlarms} false alarm${falseAlarms === 1 ? '' : 's'} · `}
                  {take.missed.length} missed
                </span>

                <button
                  type="button"
                  className="ml-3 border-0 bg-transparent px-3 text-red-900 underline"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete ${name} and its review from this browser?`,
                      )
                    )
                      remove(take.id)
                  }}
                >
                  Delete
                </button>
              </article>
            )
          })}

          <p className="text-sm">
            Saved in this browser, including on shared devices. Clearing site
            data removes all takes.
          </p>
        </>
      )}
    </section>
  )
}
