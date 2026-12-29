import { useMutation } from '@tanstack/react-query'
import { Button } from '@scratch-pages/ui'
import { useAccountQueryClient } from '@prototype/src/app/use-account-query-client'
import type { WordReference } from '@prototype/src/features/mushaf/mushaf-source'
import type { ReviewClient } from './client'

export function AddToReview({
  client,
  word,
}: {
  readonly client: ReviewClient
  readonly word: WordReference
}) {
  const cache = useAccountQueryClient()
  const add = useMutation(
    { mutationFn: () => client.add(word), networkMode: 'always' },
    cache,
  )

  if (add.isSuccess) return <p role="status">In review</p>

  return (
    <>
      <Button
        variant="outline"
        disabled={add.isPending}
        onClick={() => add.mutate()}
      >
        Add to review
      </Button>

      {add.isError && (
        <p role="alert">Could not confirm this word was added. Try again.</p>
      )}
    </>
  )
}
