import { Button } from '@scratch-pages/ui'
import { lazy, Suspense, useLayoutEffect, useRef } from 'react'
import { ReaderAlert } from '../reader-alert'
import type { ConnectedReaderFind } from './reader-find'

function FindUnavailable({
  view,
  onClose,
}: Parameters<typeof ConnectedReaderFind>[0]) {
  const back = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (view !== 'closed') back.current?.focus()
  }, [view])

  if (view === 'closed') return null

  return (
    <div className="grid gap-2 p-2">
      <ReaderAlert>
        Find could not load. Refresh the page to try again.
      </ReaderAlert>

      <Button ref={back} onClick={onClose}>
        Back to reading
      </Button>
    </div>
  )
}

const ReaderFind = lazy(() =>
  import('./reader-find')
    .then(({ ConnectedReaderFind }) => ({ default: ConnectedReaderFind }))
    .catch(() => ({ default: FindUnavailable })),
)

export function DeferredReaderFind(
  props: Parameters<typeof ConnectedReaderFind>[0],
) {
  return (
    <Suspense fallback={<p role="status">Loading Find…</p>}>
      <ReaderFind {...props} />
    </Suspense>
  )
}
