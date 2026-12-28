import { useId, useRef, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import { queryOptions, useQueries } from '@tanstack/react-query'
import {
  getHansWehrEntries,
  type HansWehrEntry,
  type HansWehrLookup,
} from './hans-wehr-data'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getDictionaryPreview } from './use-dictionary-lookup'

function Entry({ entry }: { readonly entry: HansWehrEntry }) {
  const id = useId()
  const [full, setFull] = useState(false)
  const preview = getDictionaryPreview(entry.definition)
  const action = full ? 'Show shorter entry' : 'Read full entry'

  return (
    <article
      aria-labelledby={id}
      className="my-4 rounded-ui-control border border-ui-border p-4"
    >
      <h3 id={id} lang="ar" dir="rtl" translate="no" className="mt-0 text-xl">
        {entry.word}
      </h3>

      <p className="text-sm text-ui-muted">
        {entry.match === 'headword' ? 'Headword match' : 'Related to root'} ·
        Entry {entry.id}
      </p>

      <p dir="ltr" className="whitespace-pre-line">
        {full ? entry.definition : preview}
      </p>

      {preview !== entry.definition && (
        <Button
          variant="outline"
          aria-label={`${action} · ${entry.word} · ${entry.id}`}
          aria-expanded={full}
          onClick={() => setFull(!full)}
        >
          {action}
        </Button>
      )}
    </article>
  )
}

export function HansWehrEntries({
  lookups,
}: {
  readonly lookups: readonly HansWehrLookup[]
}) {
  const client = useAccountQueryClient()
  const section = useRef<HTMLElement>(null)
  const results = useQueries(
    {
      queries: lookups.map((lookup) =>
        queryOptions({
          queryKey: ['hans-wehr', lookup],
          queryFn: ({ signal }) => getHansWehrEntries(lookup, signal),
        }),
      ),
    },
    client,
  )
  const failed = results.filter((result) => result.isError)
  const pending = results.some((result) => result.isPending)
  const entries = results.flatMap((result) => result.data ?? [])
  const headwords = entries.filter((entry) => entry.match === 'headword')
  const distinct = new Map(
    [...entries, ...headwords].map((entry) => [entry.id, entry]),
  )

  function retry() {
    section.current?.focus()
    void Promise.all(failed.map((result) => result.refetch()))
  }

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label="Hans Wehr dictionary"
      className="my-5 text-base leading-relaxed wrap-anywhere"
    >
      <h3 className="my-1 text-base font-semibold">
        A Dictionary of Modern Written Arabic
      </h3>

      <p className="text-sm text-ui-muted">
        Hans Wehr · Gibreel Abdullah’s transcription may contain OCR errors.
        Modern usage can differ from the meaning in this aayah.
      </p>

      {pending && <p role="status">Looking up Hans Wehr…</p>}

      {!pending && !failed.length && !entries.length && (
        <p role="status">No matching Hans Wehr entry for this word.</p>
      )}

      {failed.length > 0 && (
        <>
          <p role="status">Hans Wehr temporarily unavailable.</p>

          <Button variant="outline" onClick={retry}>
            Retry Hans Wehr
          </Button>
        </>
      )}

      {[...distinct.values()].map((entry) => (
        <Entry key={entry.id} entry={entry} />
      ))}
    </section>
  )
}
