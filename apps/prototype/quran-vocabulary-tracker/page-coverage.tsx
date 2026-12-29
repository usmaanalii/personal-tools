import { Button } from '@scratch-pages/ui'
import type { getPageCoverage } from './coverage'
import { ReaderAlert } from './reader-alert'

export function PageCoverage({
  coverage,
  unverified,
  onRetry,
}: {
  readonly coverage: ReturnType<typeof getPageCoverage>
  readonly unverified: number
  readonly onRetry?: (() => void) | undefined
}) {
  const suffix = unverified ? `, ${unverified} unverified` : ''

  if (!coverage && onRetry) {
    return (
      <section className="grid gap-2">
        <ReaderAlert>
          <strong className="block">Page coverage unavailable</strong>
          You can still read and look up words.
        </ReaderAlert>

        <Button
          icon="retry"
          size="compact"
          variant="ghost"
          onClick={onRetry}
          className="justify-self-start"
        >
          Try again
        </Button>
      </section>
    )
  }

  if (!coverage) return <p role="status">Page coverage unavailable{suffix}</p>

  return (
    <section
      aria-label="Known words on this page"
      className="rounded-ui-card border border-ui-border bg-ui-surface p-3 text-sm text-ui-foreground"
    >
      <h3 className="m-0 text-sm font-semibold">Known words on this page</h3>

      <p className="mb-1 mt-2">
        {coverage.known} of {coverage.verified} verified word occurrences
      </p>

      <p className="m-0">
        Page coverage: {coverage.percent}% confirmed{suffix}
      </p>
    </section>
  )
}
