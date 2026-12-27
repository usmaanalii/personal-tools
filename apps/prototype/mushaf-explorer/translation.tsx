import { Button } from '@scratch-pages/ui'
import { useQuery } from '@tanstack/react-query'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getSupabaseConfig } from '../src/app/supabase-config'
import { createReaderClient } from '../src/features/quran/reader-client'

function focusResponse(element: HTMLElement | null) {
  if (document.activeElement === document.body)
    element?.focus({ preventScroll: true })
}

export function Translation({
  ayah,
  inspect,
}: {
  readonly ayah: string
  readonly inspect: boolean
}) {
  const client = useAccountQueryClient()
  const result = useQuery(
    {
      queryKey: ['translation', 20, ayah],
      queryFn: ({ signal }) =>
        createReaderClient(getSupabaseConfig()).getExplorerTranslation(
          ayah,
          signal,
        ),
    },
    client,
  )

  if (result.isPending)
    return <p role="status">Loading translation for {ayah}…</p>
  const row = result.data?.translations[0]

  if (result.isError || !row)
    return (
      <div>
        <p role="alert">Translation unavailable for {ayah}.</p>

        <Button onClick={() => void result.refetch()}>Retry translation</Button>
      </div>
    )

  return (
    <section
      aria-label="English translation"
      className="my-4 border-0 border-b border-solid border-ui-border pb-3"
    >
      <h2 className="m-0 text-sm font-medium text-ui-primary">
        {row.resource_name} · ID {row.resource_id} · {ayah}
      </h2>

      <p lang="en" className="my-2 text-base leading-relaxed">
        {row.text}
      </p>

      <details open={inspect} className="text-sm">
        <summary
          ref={focusResponse}
          className="cursor-pointer py-3 font-medium focus-visible:outline-ui-focus"
        >
          API response · 200 OK
        </summary>

        <code className="block wrap-anywhere">
          GET /content/api/v4/translations/20/by_ayah/{ayah}
          ?fields=verse_key,resource_id,resource_name
        </code>

        <p className="text-ui-muted">
          Quran Foundation · {result.data.environment} · Selected fields with
          plain text
        </p>

        <figure className="m-0" aria-label="Translation response">
          <pre className="whitespace-pre-wrap wrap-anywhere rounded-ui-control bg-ui-background p-3">
            {JSON.stringify(result.data, null, 2)}
          </pre>
        </figure>
      </details>
    </section>
  )
}
