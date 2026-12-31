import { studyWorks } from './study-works'

export function StudyOptions({
  kind,
  exclude = [],
}: {
  readonly kind: keyof typeof studyWorks
  readonly exclude?: readonly string[]
}) {
  const available = studyWorks[kind].filter(([id]) => !exclude.includes(id))

  return ['English', 'Arabic'].map((language) => {
    const arabic = language === 'Arabic'
    const works = available.filter(
      ([, name]) => /\p{Script=Arabic}/u.test(name) === arabic,
    )

    if (!works.length) return null

    return (
      <optgroup key={language} label={language}>
        {works.map(([id, name]) => (
          <option key={id} value={id} dir="auto" lang={arabic ? 'ar' : 'en'}>
            {name}
          </option>
        ))}
      </optgroup>
    )
  })
}

export function StudySelect({
  kind,
  label,
  value,
  onChange,
  exclude = [],
}: {
  readonly kind: keyof typeof studyWorks
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly exclude?: readonly string[]
}) {
  return (
    <label className="grid min-w-0 gap-1">
      {label}

      <select
        className="ui-field w-full min-w-0 min-h-11 font-normal"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        <option value="">None</option>

        <StudyOptions kind={kind} exclude={exclude} />
      </select>
    </label>
  )
}
