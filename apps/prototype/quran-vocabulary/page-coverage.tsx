import type { getPageCoverage } from './coverage'

export function PageCoverage({
  coverage,
  unverified,
}: {
  readonly coverage: ReturnType<typeof getPageCoverage>
  readonly unverified: number
}) {
  const suffix = unverified ? `, ${unverified} unverified` : ''

  return (
    <p className="text-sm">
      {coverage
        ? `Page coverage: ${coverage.percent}% confirmed${suffix}`
        : `Page coverage unavailable${suffix}`}
    </p>
  )
}
