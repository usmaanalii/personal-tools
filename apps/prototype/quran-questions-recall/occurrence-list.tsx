import { Button, IconButton } from '@scratch-pages/ui'
import { type ReactNode, useState } from 'react'
import type { SavedOccurrences } from '../src/features/study/qaf-comparison'
import { getAayahReference } from '../src/features/study/study-mushaf-location'

export function OccurrenceList({
  saved,
  initialReference,
  renderLocation,
}: {
  readonly saved: SavedOccurrences
  readonly initialReference?: string | undefined
  readonly renderLocation?:
    | ((start: SavedOccurrences['hits'][number]['start']) => ReactNode)
    | undefined
}) {
  const [index, select] = useState(() =>
    Math.max(
      0,
      saved.hits.findIndex(
        (hit) => getAayahReference(hit.start) === initialReference,
      ),
    ),
  )
  const [expanded, expand] = useState(false)
  const {
    hits,
    entry: { data },
  } = saved
  const visible = expanded ? hits : hits.slice(index, index + 1)
  const total = hits.length === 1 ? '1 match' : `${hits.length} matches`
  const label = data.coverage === 'examples' ? 'Examples' : total

  return (
    <div className="space-y-2">
      <p className="font-semibold">
        {label} · {data.from}–{data.to}
      </p>

      <div aria-live="polite" aria-atomic="true">
        {visible.map((hit) => (
          <div key={hit.start}>
            {renderLocation?.(hit.start) ?? (
              <bdi dir="ltr">
                {getAayahReference(hit.start)} · Word {hit.start.split(':')[2]}
              </bdi>
            )}

            <p lang="ar" dir="rtl" className="my-1 text-xl leading-loose">
              {hit.before}{' '}
              <mark className="bg-ui-primary text-ui-on-primary">
                {hit.text}
              </mark>{' '}
              {hit.after}
            </p>
          </div>
        ))}
      </div>

      {hits.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {!expanded && (
            <>
              <IconButton
                icon="previous"
                label="Previous match"
                disabled={!index}
                onClick={() => select(index - 1)}
              />

              <span>
                {index + 1} / {hits.length}
              </span>

              <IconButton
                icon="next"
                label="Next match"
                disabled={index === hits.length - 1}
                onClick={() => select(index + 1)}
              />
            </>
          )}

          <Button
            variant="ghost"
            size="compact"
            onClick={() => expand(!expanded)}
          >
            {expanded ? `Return to match ${index + 1}` : 'Show all matches'}
          </Button>
        </div>
      )}
    </div>
  )
}
