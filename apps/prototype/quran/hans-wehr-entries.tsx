import { type ReactNode, useId, useRef, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import { queryOptions, useQueries } from '@tanstack/react-query'
import type {
  getPrivateEntries,
  HansWehrEntry,
  HansWehrLookup,
} from './hans-wehr-data'
import { useAccountQueryClient } from '../src/app/use-account-query-client'
import { getDictionaryPreview } from './use-dictionary-lookup'
import { DictionaryReview } from './dictionary-review'
import { getHeadwords, readSpellingVariants } from './hans-wehr-reading'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'

function Definition({ text }: { readonly text: string }) {
  const divider = text.indexOf('│')
  const hasExamples = divider > 0 && !/\b[IVX]+ \(/u.test(text.slice(divider))
  const meanings = hasExamples ? text.slice(0, divider).trimEnd() : text

  return (
    <>
      <p dir="ltr" className="whitespace-pre-line">
        {meanings.replace(/\([^()]*\)|; +/g, (part) =>
          part.startsWith(';') ? ';\n' : part,
        )}
      </p>

      {hasExamples && (
        <details>
          <summary className="cursor-pointer py-3 font-semibold">
            Phrases and examples
          </summary>

          <p dir="ltr" className="whitespace-pre-line">
            {text
              .slice(divider + 1)
              .trim()
              .replaceAll('│', '\n')}
          </p>
        </details>
      )}
    </>
  )
}

function Entry({
  entry,
  reading,
}: {
  readonly entry: HansWehrEntry
  readonly reading?: string | undefined
}) {
  const id = useId()
  const [full, setFull] = useState(false)
  const preview =
    reading || entry.match === 'headword'
      ? entry.definition
      : getDictionaryPreview(entry.definition)
  const action = full ? 'Show shorter entry' : 'Read full entry'
  const definition = full ? entry.definition : preview
  const prefix = `${entry.word} ${reading} `
  const meanings =
    reading && definition.startsWith(prefix)
      ? definition.slice(prefix.length)
      : definition

  return (
    <article
      aria-labelledby={id}
      className="my-4 rounded-ui-control border border-ui-border p-4"
    >
      <h3 id={id} lang="ar" dir="rtl" translate="no" className="mt-0 text-xl">
        {entry.word}
      </h3>

      {reading ? (
        <p className="font-semibold">Reading match · {reading}</p>
      ) : (
        <p className="text-sm text-ui-muted">
          {entry.match === 'headword' ? 'Headword match' : 'Related to root'} ·
          Entry {entry.id}
        </p>
      )}

      <Definition text={meanings} />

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
  word,
  scanReview,
  lookups,
  read,
}: {
  readonly word: QuranWord
  readonly scanReview: ReactNode
  readonly read: (
    lookup: HansWehrLookup,
    signal: AbortSignal,
  ) => ReturnType<typeof getPrivateEntries>
  readonly lookups: readonly HansWehrLookup[]
}) {
  const client = useAccountQueryClient()
  const section = useRef<HTMLElement>(null)
  const results = useQueries(
    {
      queries: lookups.map((lookup) =>
        queryOptions({
          queryKey: ['hans-wehr', lookup],
          queryFn: ({ signal }) => readSpellingVariants(read, lookup, signal),
        }),
      ),
    },
    client,
  )
  const failed = results.filter((result) => result.isError)
  const pending = results.some((result) => result.isPending)

  if (results.every((result) => result.data === null)) return scanReview

  const entries = results.flatMap((result) => result.data ?? [])
  const headwords = entries.filter((entry) => entry.match === 'headword')
  const distinct = new Map(
    [...entries, ...headwords].map((entry) => [entry.id, entry]),
  )
  const groups = results.map(({ data }, index) =>
    getHeadwords(
      data ?? [],
      lookups[index]?.lemma,
      word.grammar,
      lookups[index]?.root,
    ),
  )
  const readings = new Map(
    groups.flatMap(({ matches }) =>
      matches.map(({ id, reading }) => [id, reading] as const),
    ),
  )
  const candidates = [...distinct.values()].filter(
    (entry) => entry.match === 'headword' || readings.has(entry.id),
  )
  const primaryIds = new Set(
    groups.flatMap((group) => group.primary.map(({ id }) => id)),
  )
  const primary = candidates.filter((entry) => primaryIds.has(entry.id))
  const others = candidates.filter((entry) => !primaryIds.has(entry.id))
  const related = [...distinct.values()].filter(
    (entry) => entry.match === 'root' && !readings.has(entry.id),
  )
  const relatedEntries = related.map((entry) => (
    <Entry key={entry.id} entry={entry} />
  ))
  const forms = groups.flatMap(({ sections }) =>
    sections.map((form) => (
      <article key={`${form.id}-${form.offset}`} aria-label={form.word}>
        <h3 lang="ar" dir="rtl" translate="no">
          {form.word}
        </h3>

        <p className="text-sm text-ui-muted">{form.label}</p>

        <Definition text={form.definition} />
      </article>
    )),
  )
  const showRelated = !primary.length && !forms.length

  function retry() {
    section.current?.focus()
    void Promise.all(failed.map((result) => result.refetch()))
  }

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label="Hans Wehr entries"
      className="my-5 text-base leading-relaxed wrap-anywhere"
    >
      {pending && <p role="status">Looking up Hans Wehr…</p>}

      {!pending && !failed.length && (
        <DictionaryReview
          word={word}
          dictionary="hans-wehr"
          articles={[...distinct.keys()]}
          status={distinct.size ? 'available' : 'missing'}
        />
      )}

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

      {groups.some(({ matches }) => matches.length > 1) && (
        <p>Several entries match this reading.</p>
      )}

      {primary.map((entry) => (
        <Entry key={entry.id} entry={entry} reading={readings.get(entry.id)} />
      ))}

      {forms}

      {others.length > 0 && (
        <details>
          <summary className="cursor-pointer py-3 font-semibold">
            Other spellings and readings ({others.length})
          </summary>

          {others.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </details>
      )}

      {showRelated && relatedEntries}

      {!showRelated && related.length > 0 && (
        <details>
          <summary className="cursor-pointer py-3 font-semibold">
            Related entries ({related.length})
          </summary>

          {relatedEntries}
        </details>
      )}

      <p className="text-sm text-ui-muted">
        Gibreel Abdullah’s transcription may contain OCR errors.
      </p>
    </section>
  )
}
