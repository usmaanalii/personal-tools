import { useMutation } from '@tanstack/react-query'
import { type Ref, useRef } from 'react'
import { Icon } from '@scratch-pages/ui'
import { SaveButton } from '../save-button'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import type { WordReference } from '@prototype/src/features/mushaf/mushaf-source'
import type { ReviewClient } from './client'

export function AddToReview({
  ref,
  client,
  word,
}: {
  readonly ref?: Ref<HTMLButtonElement>
  readonly client: ReviewClient
  readonly word: WordReference
}) {
  const cache = useAccountQueryClient()
  const addFocused = useRef(false)
  const add = useMutation(
    { mutationFn: () => client.add(word), networkMode: 'always' },
    cache,
  )

  if (add.isSuccess)
    return (
      <p
        role="status"
        tabIndex={-1}
        ref={(status) => {
          if (!status || !addFocused.current) return

          addFocused.current = false
          status.focus()
        }}
        className="m-0 flex min-h-11 flex-1 basis-32 items-center justify-center gap-2 text-sm font-semibold text-ui-primary"
      >
        <Icon name="check" />
        In review
      </p>
    )

  return (
    <div className="grid flex-1 basis-32 gap-2">
      <SaveButton
        ref={ref}
        busy={add.isPending}
        icon="add"
        size="compact"
        aria-disabled={add.isPending}
        onFocus={() => {
          addFocused.current = true
        }}
        onBlur={() => {
          addFocused.current = false
        }}
        onClick={() => {
          if (!add.isPending) add.mutate()
        }}
      >
        Add to review
      </SaveButton>

      <span role="status" className="sr-only">
        {add.isPending && 'Adding to review…'}
      </span>

      {add.isError && (
        <p role="alert">Could not confirm this word was added. Try again.</p>
      )}
    </div>
  )
}
