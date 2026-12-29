import {
  DialogRoot,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  Icon,
} from '@scratch-pages/ui'
import { useState } from 'react'
import { z } from 'zod'

const storageKey = 'hifdh-companion:hints'
const minimumDelay = 1
const maximumDelay = 60
const preferences = z.object({
  seconds: z.number().int().min(minimumDelay).max(maximumDelay),
  enabled: z.boolean(),
  autoPractice: z.boolean(),
})

function getPreferences() {
  const defaults = { seconds: 5, enabled: true, autoPractice: false }

  try {
    const saved = localStorage.getItem(storageKey)

    return saved ? preferences.parse(JSON.parse(saved)) : defaults
  } catch {
    return defaults
  }
}

export function useHintPreferences() {
  const [settings, setSettings] = useState(getPreferences)

  function changePreferences(change: Partial<z.infer<typeof preferences>>) {
    const next = { ...settings, ...change }
    setSettings(next)

    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Keep the current session usable when Safari blocks storage.
    }
  }

  return { ...settings, changePreferences }
}

function Setting({
  label,
  checked,
  toggle,
}: {
  readonly label: string
  readonly checked: boolean
  readonly toggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={toggle}
      className="group shrink-0 border-0 bg-transparent p-0"
    >
      <span className="block w-14 rounded-full bg-stone-500 p-1 group-aria-checked:bg-green-900">
        <span className="block size-6 rounded-full bg-white group-aria-checked:ml-auto" />
      </span>
    </button>
  )
}

export function Delay({
  autoPractice,
  togglePractice,
  seconds,
  change,
  open,
  setOpen,
  enabled,
  toggle,
}: {
  readonly enabled: boolean
  readonly autoPractice: boolean
  readonly togglePractice: () => void
  readonly toggle: () => void
  readonly seconds: number
  readonly change: (seconds: number) => void
  readonly open: boolean
  readonly setOpen: (open: boolean) => void
}) {
  const label = `${seconds} second${seconds === 1 ? '' : 's'}`
  const summary = enabled ? `${seconds}s` : 'Off'

  return (
    <DialogRoot open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label={`Automatic hints, ${summary}`}
        className="flex min-w-11 items-center justify-center gap-1 border border-ui-border bg-transparent px-2 text-base text-inherit"
      >
        <span className="max-[23rem]:hidden">
          <Icon name="history" />
        </span>

        {summary}
      </DialogTrigger>

      <DialogContent
        overlayClassName="!bg-black/25"
        className="grid gap-5 p-5 max-sm:!top-auto max-sm:!w-full max-sm:!rounded-b-none max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg"
      >
        <div className="flex items-center justify-between">
          <DialogTitle className="m-0 font-ui-heading text-2xl">
            Automatic hints
          </DialogTitle>

          <Setting label="Automatic hints" checked={enabled} toggle={toggle} />
        </div>

        <p className="m-0">Reveal the next word after this much silence.</p>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-ui-border p-3 [&_button:disabled]:opacity-40">
          <button
            type="button"
            disabled={!enabled || seconds <= minimumDelay}
            aria-label="Decrease delay"
            onClick={() => change(seconds - 1)}
            className="w-12 border border-ui-border bg-transparent text-2xl text-green-900"
          >
            −
          </button>

          <strong
            aria-live="polite"
            className="mx-auto font-ui-heading text-xl"
          >
            {label}
          </strong>

          <button
            type="button"
            disabled={!enabled || seconds >= maximumDelay}
            aria-label="Increase delay"
            onClick={() => change(seconds + 1)}
            className="w-12 border border-ui-border bg-transparent text-2xl text-green-900"
          >
            +
          </button>
        </div>

        <div className="border-t border-ui-border pt-3">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-lg">Practise after hints</strong>

            <Setting
              label="Practise after hints"
              checked={autoPractice}
              toggle={togglePractice}
            />
          </div>

          <p className="mt-1 mb-0">
            After a timed or manual hint, finish the aayah, repeat it three
            times, then continue automatically.
          </p>
        </div>

        <DialogClose className="border-0 bg-green-900 py-3 text-lg font-bold text-white">
          Done
        </DialogClose>
      </DialogContent>
    </DialogRoot>
  )
}
