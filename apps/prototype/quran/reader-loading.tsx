import { Skeleton } from '@scratch-pages/ui'
import type { ReactNode } from 'react'
import { ReaderLayout } from './reader-layout'
import { ReadingPanel } from './reading-panel'
import { ChapterRequestStatus } from '@prototype/src/components/chapter-browser'
import type { ChapterFailure } from '@prototype/src/features/quran/chapter-failure'

export function VerseSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6 p-4">
      {[1, 2, 3].map((row) => (
        <div
          key={row}
          className="space-y-3 border-0 border-b border-solid border-ui-border pb-6"
        >
          <Skeleton className="ml-auto h-8 w-5/6" />

          <Skeleton className="ml-auto h-8 w-2/3" />

          <Skeleton className="h-4 w-full" />

          <Skeleton className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  )
}

export function ReaderLoading({
  message = 'Loading chapters…',
  failure,
  toolbar,
}: {
  readonly message?: string
  readonly failure?: {
    readonly message: string
    readonly diagnostic?: ChapterFailure['diagnostic']
    readonly onRetry: () => void
  }
  readonly toolbar?: ReactNode
}) {
  return (
    <ReaderLayout>
      <div className="float-end ms-2">{toolbar}</div>

      {!failure && (
        <p role="status" className="sr-only">
          {message}
        </p>
      )}

      <ReadingPanel
        busy={!failure}
        header={
          <h1 className="m-0 font-ui-heading text-xl font-semibold">
            Quran Translation &amp; Grammar
          </h1>
        }
      >
        {failure ? (
          <ChapterRequestStatus
            failed
            message={failure.message}
            diagnostic={failure.diagnostic}
            onRetry={failure.onRetry}
          />
        ) : (
          <VerseSkeleton />
        )}
      </ReadingPanel>
    </ReaderLayout>
  )
}
