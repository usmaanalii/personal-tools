import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@scratch-pages/ui'
import { useState } from 'react'
import { chapters } from '../src/features/recitation/reference'
import { type Rule, threshold } from './recitations'

const field =
  'box-border w-full min-h-11 rounded-lg border border-stone-400 bg-transparent px-3 text-base'
const outline = 'border border-green-900 bg-transparent px-3 text-green-950'

export function Flags({
  rules,
  save,
  surah,
}: {
  readonly rules: Rule[]
  readonly save: (rule: Rule) => void
  readonly surah?: number
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<number>()
  const [custom, setCustom] = useState(false)
  const [value, setValue] = useState('')
  const standard = threshold(rules, 0)
  const overrides = rules
    .filter((r) => r.surah && r.threshold !== null)
    .sort((a, b) => a.surah - b.surah)

  function edit(chapter: number) {
    setEditing(chapter)
    setCustom(overrides.some((r) => r.surah === chapter))
    setValue(String(threshold(rules, chapter)))
  }

  return (
    <DialogRoot
      open={open}
      onOpenChange={(next) => {
        if (next && surah) edit(surah)
        else setEditing(undefined)
        setOpen(next)
      }}
    >
      <DialogTrigger className="border-0 bg-transparent px-2 text-sm text-green-900 underline underline-offset-4">
        {surah ? `Flag above ${threshold(rules, surah)}` : 'Flag settings'}
      </DialogTrigger>

      <DialogContent className="grid gap-4 p-5 [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:font-semibold">
        <DialogTitle className="m-0 font-ui-heading text-2xl">
          {editing === undefined
            ? 'Flag settings'
            : editing
              ? 'Surah threshold'
              : 'Default threshold'}
        </DialogTitle>

        {editing === undefined ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <strong>Default for all surahs</strong>

                <p className="my-1 text-sm">
                  Flag above {standard} mistakes per page.
                </p>
              </div>

              <button type="button" className={outline} onClick={() => edit(0)}>
                Edit
              </button>
            </div>

            <strong className="border-t border-ui-border pt-4">
              Custom thresholds
            </strong>

            {overrides.map((r) => (
              <button
                type="button"
                key={r.surah}
                className="flex items-center justify-between border-0 bg-green-50 px-3 text-green-950"
                onClick={() => edit(r.surah)}
              >
                {chapters[r.surah - 1]} <span>Above {r.threshold} · Edit</span>
              </button>
            ))}

            <button type="button" className={outline} onClick={() => edit(1)}>
              Add a surah
            </button>

            <DialogClose className="border-0 bg-green-900 text-white">
              Done
            </DialogClose>
          </>
        ) : (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              save({
                surah: editing,
                threshold: editing && !custom ? null : Number(value),
              })
              if (surah) setOpen(false)
              setEditing(undefined)
            }}
          >
            {editing > 0 ? (
              <>
                <label>
                  Surah
                  <select
                    className={field}
                    value={editing}
                    onChange={(e) => edit(Number(e.target.value))}
                  >
                    {chapters.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {i + 1}. {name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="rule"
                    checked={!custom}
                    onChange={() => setCustom(false)}
                  />
                  Use default (above {standard})
                </label>

                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="rule"
                    checked={custom}
                    onChange={() => setCustom(true)}
                  />
                  Set a custom threshold
                </label>
              </>
            ) : (
              <p className="m-0 text-sm">
                Surahs with custom thresholds keep their own rules.
              </p>
            )}

            {(!editing || custom) && (
              <label>
                Flag a page above
                <input
                  required
                  type="number"
                  min="0"
                  max="999"
                  inputMode="numeric"
                  className={field}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </label>
            )}

            <p className="m-0 text-sm">
              Each retained mark counts once. On a shared page, each surah is
              counted separately.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className={outline}
                onClick={() => (surah ? setOpen(false) : setEditing(undefined))}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="border-0 bg-green-900 text-white"
              >
                {editing ? 'Save rule' : 'Save default'}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </DialogRoot>
  )
}
