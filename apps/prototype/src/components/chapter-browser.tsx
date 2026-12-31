import { useId, type ReactNode, type Ref } from 'react'
import { Button, IconButton, Input } from '@scratch-pages/ui'
import { DiagnosticReport } from '../app/diagnostic-report'
import { getRecoveryStyles } from '../app/recovery-styles'
import type { ChapterFailure } from '../features/quran/chapter-failure'

export function ChapterBrowser({
  total,
  search,
  children,
  headingRef,
}: {
  total: number
  search: ReactNode
  children: ReactNode
  readonly headingRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <section aria-label="Chapter browsing" className="min-w-0">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-0 mb-2 font-ui-heading text-xl font-semibold"
      >
        Chapters{' '}
        <span className="ml-2 text-sm font-normal text-ui-muted">{total}</span>
      </h1>

      {search && <div className="mb-3">{search}</div>}

      <div className="p-1">{children}</div>
    </section>
  )
}

export function ChapterSearch({
  query,
  onQueryChange,
  onClose,
}: {
  query: string
  onQueryChange: (query: string) => void
  onClose: () => void
}) {
  const inputId = useId()
  return (
    <div id="chapter-search">
      <label htmlFor={inputId} className="mb-2 block text-sm font-semibold">
        Search chapters
      </label>

      <div className="flex items-center gap-2">
        <Input
          id={inputId}
          autoFocus
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search by chapter or meaning…"
        />

        <IconButton icon="close" label="Close search" onClick={onClose} />
      </div>
    </div>
  )
}

export function ChapterDiagnostics({
  diagnostic,
}: {
  readonly diagnostic: ChapterFailure['diagnostic']
}) {
  if (!diagnostic) return null

  return (
    <DiagnosticReport
      diagnostic={diagnostic}
      styles={getRecoveryStyles(undefined)}
      notice="This report stays in the app until you copy it."
    />
  )
}

export function ChapterRequestStatus({
  message,
  failed = false,
  onRetry,
  diagnostic,
}: {
  message: string
  failed?: boolean
  onRetry?: () => void
  readonly diagnostic?: ChapterFailure['diagnostic']
}) {
  return (
    <div className="mx-auto max-w-xl p-6 leading-relaxed" aria-busy={!failed}>
      <p
        role={failed ? 'alert' : 'status'}
        className={failed ? 'text-ui-error' : 'text-ui-muted'}
      >
        {message}
      </p>

      {failed && (
        <Button icon="retry" size="compact" variant="ghost" onClick={onRetry}>
          Retry chapters
        </Button>
      )}

      {failed && <ChapterDiagnostics diagnostic={diagnostic} />}
    </div>
  )
}
