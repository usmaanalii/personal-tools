import { Button, Skeleton } from '@scratch-pages/ui'
import type { Ref } from 'react'
import { ReaderAlert } from '../reader-alert'
import { vocabularyReaderPath } from '../paths'

export function LibraryGuest({ signInHref }: { readonly signInHref: string }) {
  return (
    <section className="grid gap-2 pt-5">
      <h2 className="m-0 text-2xl font-semibold">Keep the words you know</h2>

      <p className="m-0">
        Sign in to track words you recognise and find them again in the Quran.
      </p>

      <div className="flex flex-wrap gap-3 pt-2 text-sm font-semibold">
        <a
          className="inline-flex min-h-11 items-center rounded-full bg-ui-primary px-4 text-ui-on-primary no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"
          href={signInHref}
        >
          Sign in
        </a>

        <a
          className="inline-flex min-h-11 items-center px-2 text-ui-primary no-underline hover:underline focus-visible:outline-3 focus-visible:outline-ui-focus"
          href={vocabularyReaderPath}
        >
          Keep reading
        </a>
      </div>
    </section>
  )
}

export function LibraryFeedback({
  status,
  error,
  pending,
  onUndo,
  undoRef,
}: {
  readonly status: string
  readonly error: string
  readonly pending: boolean
  readonly onUndo?: (() => void) | undefined
  readonly undoRef?: Ref<HTMLButtonElement>
}) {
  return (
    <>
      <p role="status" className="sr-only">
        {pending && 'Saving vocabulary change…'}
      </p>

      <fieldset
        aria-label="Vocabulary update"
        aria-busy={pending}
        className={
          status || pending
            ? 'm-0 flex min-w-0 flex-wrap items-center gap-3 border-0 p-0'
            : 'sr-only'
        }
      >
        {pending && <Skeleton className="h-5 w-44" />}

        <p className="m-0 empty:hidden" role="status">
          {!pending && status}
        </p>

        {onUndo && (
          <Button
            icon="undo"
            size="compact"
            ref={undoRef}
            variant="ghost"
            aria-disabled={pending}
            onClick={onUndo}
          >
            Undo removal
          </Button>
        )}
      </fieldset>

      {error && <ReaderAlert>{error}</ReaderAlert>}
    </>
  )
}

export function LibraryPagination({
  failed,
  loading,
  saving = false,
  onLoadMore,
}: {
  readonly failed: boolean
  readonly loading: boolean
  readonly saving?: boolean
  readonly onLoadMore: (button: HTMLButtonElement) => void
}) {
  const label = failed ? 'Retry loading more words' : 'Load more words'

  return (
    <>
      {failed && <ReaderAlert>Could not load more learned words.</ReaderAlert>}

      <Button
        icon={failed ? 'retry' : 'more'}
        size="compact"
        variant="ghost"
        aria-disabled={loading || saving}
        onClick={(event) => {
          if (loading || saving) return

          onLoadMore(event.currentTarget)
        }}
      >
        {loading ? 'Loading more words…' : label}
      </Button>
    </>
  )
}

export function LibraryLoading() {
  return (
    <div role="status" className="grid gap-3">
      <p className="m-0">Loading learned words…</p>

      <div aria-hidden="true" className="grid gap-2">
        <Skeleton className="h-4 w-5/6" />

        <Skeleton className="h-4 w-2/3" />

        <Skeleton className="h-4 w-5/6" />

        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  )
}

export function LibraryLoadFailure({
  onRetry,
  onUseAlternate,
}: {
  readonly onRetry: () => void
  readonly onUseAlternate?: (() => void) | undefined
}) {
  return (
    <div className="grid gap-2">
      <ReaderAlert>Could not load learned words.</ReaderAlert>

      <div className="flex flex-wrap gap-2">
        <Button icon="retry" size="compact" variant="ghost" onClick={onRetry}>
          Try again
        </Button>

        {onUseAlternate && (
          <Button variant="outline" onClick={onUseAlternate}>
            Use Quran.com spelling
          </Button>
        )}
      </div>
    </div>
  )
}
