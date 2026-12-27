import { vocabularyLibraryPath } from '../paths'
import { ReaderAlert } from '../reader-alert'

export function OccurrenceReturn({
  unavailable,
  libraryReferrer,
}: {
  readonly unavailable: boolean
  readonly libraryReferrer?: string | undefined
}) {
  return (
    <div className="grid justify-items-start gap-2 px-3 py-2">
      {unavailable && (
        <ReaderAlert>
          <strong className="block">Original occurrence unavailable.</strong>{' '}
          Your known word is still saved.
        </ReaderAlert>
      )}

      <a
        href={libraryReferrer ?? vocabularyLibraryPath}
        className="inline-flex min-h-11 items-center rounded-ui-control border border-ui-border px-3 font-semibold text-ui-primary no-underline focus-visible:outline-3 focus-visible:outline-ui-focus"
      >
        Back to Vocabulary
      </a>
    </div>
  )
}
