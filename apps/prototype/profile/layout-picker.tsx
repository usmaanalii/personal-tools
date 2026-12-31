import { Icon } from '@scratch-pages/ui'
import {
  layoutNames,
  layoutSchema,
  type ReadingLayout,
} from '../src/features/mushaf/reading-layout'

const lineWidths = [90, 100, 95, 82, 94, 73, 98, 88, 62, 45, 30]

export function LayoutPicker({
  layout,
  disabled,
  onChange,
}: {
  readonly layout: ReadingLayout
  readonly disabled: boolean
  readonly onChange: (layout: ReadingLayout) => void
}) {
  return (
    <fieldset disabled={disabled} className="m-0 mt-3 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 font-semibold">Reading layout</legend>

      <div className="grid grid-cols-1 gap-3 @min-[19rem]:grid-cols-2">
        {layoutSchema.options.map((option) => (
          <label key={option} className="relative grid cursor-pointer">
            <input
              type="radio"
              name="reading-layout"
              className="peer sr-only"
              aria-label={layoutNames[option]}
              aria-describedby={option}
              checked={layout === option}
              onChange={() => onChange(option)}
            />

            <span className="rounded-ui-control border border-solid border-ui-border bg-white px-2 pt-5 pb-3 text-center peer-checked:border-ui-primary peer-checked:ring-1 peer-checked:ring-ui-primary peer-focus-visible:outline-3 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ui-focus">
              {layout === option && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-ui-primary text-white"
                >
                  <Icon name="check" />
                </span>
              )}

              <span
                aria-hidden="true"
                className="mx-auto mb-2 flex h-24 w-4/5 max-w-20 flex-col items-end justify-between border-2 border-solid border-ui-primary p-2"
              >
                {lineWidths.map((width) => (
                  <span
                    key={width}
                    className="h-0.5 rounded-full bg-ui-primary"
                    style={{
                      width: option === 'strict' ? '100%' : `${width}%`,
                    }}
                  />
                ))}
              </span>

              <strong>{layoutNames[option]}</strong>

              <span className="mt-1 block text-sm text-ui-muted" id={option}>
                {option === 'strict'
                  ? 'Keep printed lines and word positions.'
                  : 'Wrap words as text size changes.'}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
