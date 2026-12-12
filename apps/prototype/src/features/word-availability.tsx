import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'

type Availability = NonNullable<QuranWord['availability']>

const wordAvailabilitySources = [
  { key: 'corpus', label: 'Corpus' },
  { key: 'lane', label: 'Lane' },
  { key: 'mufradat', label: 'Mufradāt' },
] as const

export const wordAvailabilitySourceOrder = wordAvailabilitySources
  .map(({ label }) => label)
  .join(', ')

const statuses = {
  lexical: { available: true, label: 'Available' },
  grammar_only: { available: true, label: 'Grammar only' },
  indexed: { available: true, label: 'Indexed' },
  multiple: { available: true, label: 'Multiple indexed matches' },
  missing: { available: false, label: 'No indexed match' },
  unknown: { available: false, label: 'Unknown' },
  temporarily_unavailable: {
    available: false,
    label: 'Temporarily unavailable',
  },
} satisfies Record<
  Availability[keyof Availability],
  { available: boolean; label: string }
>

export function describeWordAvailability(
  availability: Availability | undefined,
  wording: 'source status' | 'binary' = 'source status',
) {
  if (!availability) return 'Source availability not reported.'
  return wordAvailabilitySources
    .map(({ key, label }) => {
      const status = availability[key]
      const { available, label: statusLabel } = statuses[status]
      const description =
        wording === 'binary'
          ? available
            ? 'Available'
            : 'Unavailable'
          : key === 'corpus' && status === 'missing'
            ? 'No analysis'
            : statusLabel
      return `${label}: ${description}.`
    })
    .join(' ')
}

export function WordAvailabilityCircles({
  availability,
}: {
  readonly availability: Availability | undefined
}) {
  const circles = wordAvailabilitySources
    .map(({ key }) =>
      availability && statuses[availability[key]].available ? '●' : '○',
    )
    .join('')
  return (
    <span
      aria-hidden="true"
      dir="ltr"
      className="pointer-events-none absolute inset-x-0 bottom-0 text-center font-ui-body text-[10px] leading-none font-semibold tracking-[.12em] text-ui-muted"
    >
      {circles}
    </span>
  )
}

export function WordAvailabilityLegend() {
  return (
    <div className="mb-3 px-4 text-sm leading-relaxed text-ui-muted">
      <p className="m-0">Left to right: {wordAvailabilitySourceOrder}.</p>
      <div className="flex flex-wrap gap-x-4">
        <span>
          <span aria-hidden="true">● </span>
          <span>Available or indexed</span>
        </span>
        <span>
          <span aria-hidden="true">○ </span>
          <span>Missing, unknown, unreported or temporarily unavailable</span>
        </span>
      </div>
    </div>
  )
}
