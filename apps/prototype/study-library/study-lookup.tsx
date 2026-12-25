import { StudyButton } from './study-button'

export type LookupState =
  | 'ready'
  | 'loading'
  | 'empty'
  | 'failure'
  | 'signed-out'

export function StudyLookup({
  state,
  onRecover,
}: {
  readonly state: Exclude<LookupState, 'ready'>
  readonly onRecover: () => void
}) {
  return (
    <div className="mb-3 grid w-full justify-items-start gap-3 [&_[role=alert]]:font-[650] [&_[role=alert]]:text-study-error">
      {state === 'loading' && <div role="status">Loading page learnings…</div>}
      {state === 'empty' && <div role="status">No learnings on this page.</div>}
      {state === 'failure' && (
        <div role="alert">Could not load page learnings.</div>
      )}
      {state === 'signed-out' && (
        <p>
          Sign in to access your private learnings. You can still read the
          Mushaf.
        </p>
      )}
      {state !== 'empty' && (
        <StudyButton
          icon={state === 'failure' ? 'retry' : undefined}
          variant="ghost"
          onClick={onRecover}
        >
          {
            {
              loading: 'Finish sample lookup',
              failure: 'Retry lookup',
              'signed-out': 'Use sample account',
            }[state]
          }
        </StudyButton>
      )}
    </div>
  )
}
