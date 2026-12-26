import type { Ref } from 'react'

export type MushafSourceChoice = 'tarteel' | 'quran-com'

export function MushafSourceSelect({
  value,
  onChange,
  studyEditions = false,
  selectRef,
}: {
  readonly value: MushafSourceChoice
  readonly onChange: (source: MushafSourceChoice) => void
  readonly studyEditions?: boolean
  readonly selectRef?: Ref<HTMLSelectElement>
}) {
  return (
    <label className="mb-3 grid w-fit gap-1 text-sm">
      Mushaf source
      <select
        ref={selectRef}
        className="min-h-11 rounded-ui-control border border-ui-border bg-ui-surface px-2 focus-visible:outline-3 focus-visible:outline-ui-focus"
        value={value}
        onChange={(event) =>
          onChange(
            event.currentTarget.value === 'quran-com' ? 'quran-com' : 'tarteel',
          )
        }
      >
        <option value="tarteel">
          {studyEditions ? 'QUL 1421H' : 'Tarteel / QUL'}
        </option>

        <option value="quran-com">
          {studyEditions ? 'Quran Foundation 1441H' : 'Quran.com'}
        </option>
      </select>
    </label>
  )
}
