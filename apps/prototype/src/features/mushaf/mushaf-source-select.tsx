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
    <label className="mb-3 grid min-w-0 gap-1 text-sm">
      Mushaf source
      <select
        ref={selectRef}
        className="ui-field"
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
