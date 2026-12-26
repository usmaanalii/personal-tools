import type { Ref } from 'react'
import { defaultQulEdition, editionLabels } from './mushaf-source'

export const choiceEditions = {
  tarteel: 'qul-1421h',
  'qul-1405h': 'qul-1405h',
  'quran-com': 'foundation-1441h',
} as const

export function getSourceChoice(value: string | null) {
  if (value === 'tarteel' || value === 'quran-com') return value

  return defaultQulEdition
}

export type MushafSourceChoice = ReturnType<typeof getSourceChoice>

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
          onChange(getSourceChoice(event.currentTarget.value))
        }
      >
        <option value="tarteel">
          {studyEditions ? editionLabels['qul-1421h'] : 'Tarteel / QUL'}
        </option>

        <option value="qul-1405h">{editionLabels['qul-1405h']}</option>

        <option value="quran-com">
          {studyEditions ? editionLabels['foundation-1441h'] : 'Quran.com'}
        </option>
      </select>
    </label>
  )
}
