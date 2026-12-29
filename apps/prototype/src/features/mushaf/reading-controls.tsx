import {
  Button,
  DialogRoot,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogTitle,
  IconButton,
} from '@scratch-pages/ui'
import { useContext, useState } from 'react'
import { ReadingDefaults } from '../../app/reading-settings'
import { layoutSchema, layoutNames, type ReadingLayout } from './reading-layout'
import { getZoom, minimumZoom, maximumZoom } from './zoom'

function getOverride(key: string) {
  try {
    return layoutSchema.safeParse(localStorage.getItem(key)).data
  } catch {
    return undefined
  }
}

function getSavedZoom(key: string | undefined) {
  if (!key) return 100

  try {
    const value = Number(localStorage.getItem(key))

    return value >= minimumZoom && value <= maximumZoom ? getZoom(value) : 100
  } catch {
    return 100
  }
}

export function useReadingControls(
  reader:
    | 'Mushaf Reader'
    | 'Vocabulary Tracker'
    | 'Quran.com Content Explorer'
    | 'QUL Resource Browser'
    | 'Quran Questions & Recall'
    | 'Hifz Revision Planner',
) {
  const defaults = useContext(ReadingDefaults)
  const key = `reading-layout:${defaults.accountId ?? 'guest'}:${reader}`
  const [override, setOverride] = useState(() => getOverride(key))
  const [temporary, setTemporary] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const layout = unavailable ? 'strict' : (override ?? defaults.layout)
  const zoomKey =
    reader === 'Quran Questions & Recall' ? `${key}:zoom` : undefined
  const [zoom, setTextSize] = useState(() => getSavedZoom(zoomKey))

  function changeLayout(value: ReadingLayout | undefined) {
    setUnavailable(false)
    setOverride(value)

    try {
      if (value) localStorage.setItem(key, value)
      else localStorage.removeItem(key)
      setTemporary(false)
    } catch {
      setTemporary(true)
    }
  }

  function setZoom(value: number) {
    const size = getZoom(value)
    setTextSize(size)

    if (!zoomKey) return

    try {
      localStorage.setItem(zoomKey, String(size))
    } catch {
      setTemporary(true)
    }
  }

  return {
    reader,
    layout,
    changeLayout,
    temporary,
    defaults,
    override,
    zoom,
    setZoom,
    unavailable,
    setUnavailable,
  }
}

export type ReadingControls = ReturnType<typeof useReadingControls>

type SettingsProps = {
  readonly controls: ReadingControls
  readonly page?: number
}

export function LayoutSettings({ controls, page }: SettingsProps) {
  const { layout, reader, defaults, override, changeLayout, zoom, setZoom } =
    controls

  return (
    <div className="grid gap-3">
      <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0">
        <legend className="mb-2 p-0 font-bold">Reading layout</legend>

        <div className="grid grid-cols-2 rounded-ui-control border border-ui-primary">
          {layoutSchema.options.map((option) => (
            <Button
              key={option}
              variant={layout === option ? 'primary' : 'ghost'}
              aria-pressed={layout === option}
              className="px-1! transition-none!"
              onClick={() => changeLayout(option)}
            >
              {layoutNames[option]}
            </Button>
          ))}
        </div>

        {!controls.unavailable && (
          <span className="text-sm text-ui-muted">
            {override
              ? `Only in ${reader} on this device`
              : `Using profile setting (${layoutNames[defaults.layout]})`}
          </span>
        )}

        {controls.unavailable && (
          <span role="alert">
            Adaptive text is unavailable. Showing Strict Mushaf.
          </span>
        )}

        {override && (
          <Button
            variant="ghost"
            className="justify-self-start px-0! underline"
            onClick={() => changeLayout(undefined)}
          >
            Use profile setting ({layoutNames[defaults.layout]})
          </Button>
        )}

        {controls.temporary && (
          <span role="status">Layout changed for this visit only.</span>
        )}
      </fieldset>

      {layout === 'adaptive' && (
        <div className="grid gap-2 border-t border-ui-border pt-3">
          <strong>Text size</strong>

          <div className="flex items-center justify-between">
            <ZoomButtons {...controls} />

            <Button
              variant="ghost"
              className="underline"
              onClick={() => setZoom(100)}
            >
              Reset
            </Button>
          </div>

          <input
            aria-label="Text size"
            className="m-0 h-11 w-full accent-ui-primary"
            type="range"
            min={minimumZoom}
            max={maximumZoom}
            value={zoom}
            aria-valuetext={`${zoom}%`}
            onChange={(event) => setZoom(event.currentTarget.valueAsNumber)}
          />

          <span className="text-sm text-ui-muted">
            Pinch to resize.{page && ` Page ${page} stays open.`}
          </span>
        </div>
      )}
    </div>
  )
}

export function ReadingSheet(props: SettingsProps) {
  return (
    <DialogRoot>
      <DialogTrigger asChild>
        <IconButton icon="settings" label="Reading settings" />
      </DialogTrigger>

      <DialogContent
        data-reading-settings={props.controls.reader}
        overlayClassName="reading-sheet-overlay"
        className="grid gap-4 p-5 max-sm:top-auto! max-sm:w-full! max-sm:rounded-b-none! max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between">
          <DialogTitle className="m-0! text-xl! font-bold!">
            Reading settings
          </DialogTitle>

          <DialogClose asChild>
            <IconButton icon="close" label="Close reading settings" />
          </DialogClose>
        </div>

        <LayoutSettings {...props} />

        <DialogClose asChild>
          <Button>Done</Button>
        </DialogClose>
      </DialogContent>
    </DialogRoot>
  )
}

function ZoomButtons({ zoom, setZoom }: ReadingControls) {
  return (
    <div className="flex items-center justify-between gap-1 text-ui-primary">
      <Button
        size="icon"
        variant="outline"
        aria-label="Decrease text size"
        disabled={zoom === minimumZoom}
        onClick={() => setZoom(zoom - 10)}
      >
        −
      </Button>

      <span
        aria-live="polite"
        className="min-w-11 text-center font-bold tabular-nums"
      >
        {zoom}%
      </span>

      <Button
        size="icon"
        variant="outline"
        icon="add"
        aria-label="Increase text size"
        disabled={zoom === maximumZoom}
        onClick={() => setZoom(zoom + 10)}
      />
    </div>
  )
}

export function ReadingToolbar({
  controls,
}: {
  readonly controls: ReadingControls
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(9rem,1fr)] items-end gap-2 px-2 pb-2 text-sm font-semibold sm:gap-6 sm:px-4">
      <label
        className={`grid min-w-0 gap-1 ${controls.layout === 'strict' ? 'col-span-2' : ''}`}
      >
        Reading layout
        <select
          className="ui-field min-h-11 min-w-0 w-full px-1! text-base font-bold"
          value={controls.layout}
          onChange={(event) =>
            controls.changeLayout(layoutSchema.parse(event.currentTarget.value))
          }
        >
          {layoutSchema.options.map((option) => (
            <option key={option} value={option}>
              {layoutNames[option]}
            </option>
          ))}
        </select>
      </label>

      {controls.layout === 'adaptive' && (
        <div className="grid gap-1">
          Text size
          <ZoomButtons {...controls} />
        </div>
      )}

      {controls.temporary && (
        <span className="col-span-2" role="status">
          Layout changed for this visit only.
        </span>
      )}
    </div>
  )
}
