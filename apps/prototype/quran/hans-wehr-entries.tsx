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
import { DictionarySources } from './word-tools'
import {
  EntryChoice,
  EntryHeading,
  definitionStyle,
  getOpening,
  titleStyle,
} from './entry-choice'
import { disclosureStyle, RelatedEntries } from './related-entries'
import { getHeadwords, readSpellingVariants } from './hans-wehr-reading'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'

function getPlural(body: string) {
  return /^pl\. (\p{Script=Arabic}+ [\p{Script=Latin}‘’-]+(?:(?:, | and )\p{Script=Arabic}+ [\p{Script=Latin}‘’-]+)*) (?=[a-z(])/u.exec(
    body,
  )
}

function getGloss(entry: HansWehrEntry, reading: string) {
  const prefix =
    /^(\S+) ([\p{Script=Latin}‘’-]+(?:, [\p{Script=Latin}‘’-]+)*) /u.exec(
      entry.definition,
    )

  if (prefix?.[1] !== entry.word || !prefix[2]?.split(', ').includes(reading))
    return entry.definition

  const text = entry.definition.slice(prefix[0].length)

  return text.slice(getPlural(text)?.[0].length ?? 0)
}

function getPrintedReading(entry: HansWehrEntry) {
  const [word, reading] = entry.definition.trim().split(/\s+/u, 2)
  const prefix = `${word} ${reading} `

  if (
    word !== entry.word ||
    !reading ||
    !/^[\p{Script=Latin}‘’-]+$/u.test(reading) ||
    !entry.definition.startsWith(prefix)
  )
    return
  if (/^(see|and|in|of|or|on|to|the|with)$/u.test(reading)) return

  return reading
}

function getRelatedPreview(entry: HansWehrEntry, index: number) {
  const reading = getPrintedReading(entry)

  if (!reading)
    return {
      title: `Related entry ${index + 1}`,
      word: entry.word,
      text: entry.definition,
    }

  const body = getGloss(entry, reading).replace(/^[aiu] \([^()]+\) /u, '')

  return {
    title: reading,
    word: entry.word,
    text: body.split(/[;(│]/u)[0] || body,
  }
}

function getChoiceOpening(entry: HansWehrEntry, reading?: string) {
  if (reading)
    return getOpening(
      getGloss(entry, reading).split(/[;│(]/u)[0] || entry.definition,
    )

  const printed = getPrintedReading(entry)

  if (!printed) return getOpening(entry.definition)

  const gloss = getGloss(entry, printed).replace(/^[aiu] \([^()]+\) /u, '')

  return `${printed} · ${getOpening(gloss, 35)}`
}

function Definition({
  text,
  original = text,
  opening,
}: {
  readonly opening?: string | undefined
  readonly text: string
  readonly original?: string
}) {
  const divider = text.indexOf('│')
  const hasExamples = divider > 0 && !/\b[IVX]+ \(/u.test(text.slice(divider))
  const body = hasExamples ? text.slice(0, divider).trimEnd() : text
  const plural = getPlural(body)
  const meanings = body
    .slice(plural?.[0].length ?? 0)
    .replace(/^[^;]+; +/u, (part) => (part === `${opening}; ` ? '' : part))
    .replace(/\bs\.o\.(?!\w)/gu, 'someone')
    .replace(/\bs\.th\.(?!\w)/gu, 'something')

  return (
    <>
      <p
        dir="ltr"
        className={`mt-1 mb-4 whitespace-pre-line ${definitionStyle}`}
      >
        {meanings.replace(/\([^()]*\)|; +/g, (part) =>
          part.startsWith(';') ? ';\n' : part,
        )}
      </p>

      {plural && (
        <details>
          <summary className={disclosureStyle}>Plural forms</summary>

          <p dir="ltr" className="mt-0">
            {plural[1]}
          </p>
        </details>
      )}

      {hasExamples && (
        <details>
          <summary className={disclosureStyle}>Phrases and examples</summary>

          <p dir="ltr" className="whitespace-pre-line">
            {text
              .slice(divider + 1)
              .trim()
              .replaceAll('│', '\n')}
          </p>
        </details>
      )}

      {(original !== text || meanings !== body) && (
        <details>
          <summary className={disclosureStyle}>Original wording</summary>

          <p className="mt-0">{original}</p>
        </details>
      )}
    </>
  )
}

function getReference(
  entry: HansWehrEntry,
  reading: string | undefined,
  related: readonly HansWehrEntry[],
) {
  if (!reading) return

  const root = /^see (\p{Script=Arabic}+)$/u.exec(getGloss(entry, reading))?.[1]

  if (!root || entry.definition !== `${entry.word} ${reading} see ${root}`)
    return

  const prefix = `${entry.word} (${root}) ${reading} `
  const matches = related.filter(
    (item) =>
      item.word === root && item.definition.trimStart().startsWith(prefix),
  )
  const target = matches[0]

  if (!target || matches.length !== 1) return

  return {
    entry: target,
    text: target.definition.trimStart().slice(prefix.length),
  }
}

function Entry({
  entry,
  reading,
  choice = false,
  spelling,
  related = [],
}: {
  readonly related?: readonly HansWehrEntry[]
  readonly entry: HansWehrEntry
  readonly reading?: string | undefined
  readonly choice?: boolean
  readonly spelling?: string | undefined
}) {
  const id = useId()
  const [full, setFull] = useState(false)
  const preview =
    reading || entry.match === 'headword'
      ? entry.definition
      : getDictionaryPreview(entry.definition)
  const action = full ? 'Show shorter entry' : 'Read full entry'
  const definition = full ? entry.definition : preview
  const reference = getReference(entry, reading, related)
  const title = reading ?? spelling
  const prefix = `${entry.word} ${title} `
  const meanings =
    title && definition.startsWith(prefix)
      ? definition.slice(prefix.length)
      : definition

  return (
    <article
      aria-labelledby={id}
      className="[&+article]:border-t [&+article]:border-ui-border"
    >
      <div
        className={
          choice
            ? 'sr-only'
            : 'mt-4 mb-3 flex flex-row-reverse flex-wrap items-center justify-between gap-x-3 text-sm text-ui-muted'
        }
      >
        <h3
          id={id}
          lang="ar"
          dir="rtl"
          translate="no"
          className="m-0 font-['Noto_Naskh_Arabic',serif] text-3xl font-semibold text-ui-foreground"
        >
          {entry.word}
        </h3>

        {title ? (
          <div>
            <p className={`m-0 text-ui-foreground ${titleStyle}`}>{title}</p>

            <span>{reading ? 'Reading match' : 'Spelling match'}</span>
          </div>
        ) : (
          <p className="m-0">
            {entry.match === 'headword' ? 'Headword match' : 'Related to root'}{' '}
            · Entry {entry.id}
          </p>
        )}
      </div>

      {reference ? (
        <>
          <p className={definitionStyle}>
            See{' '}
            <bdi lang="ar" dir="rtl" translate="no" className="text-2xl">
              {reference.entry.word}
            </bdi>
          </p>

          <details>
            <summary className={disclosureStyle}>Read referenced entry</summary>

            <p className="my-1 text-sm text-ui-muted">
              Entry {reference.entry.id}
            </p>

            <Definition
              text={reference.text}
              original={reference.entry.definition}
            />
          </details>

          <details>
            <summary className={disclosureStyle}>Original reference</summary>

            <p>{definition}</p>
          </details>
        </>
      ) : (
        <Definition
          text={meanings}
          original={definition}
          opening={choice ? getChoiceOpening(entry, reading) : undefined}
        />
      )}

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
  scan,
  scanReview,
  lookups,
  read,
}: {
  readonly word: QuranWord
  readonly scan: ReactNode
  readonly scanReview: ReactNode
  readonly read: (
    lookup: HansWehrLookup,
    signal: AbortSignal,
  ) => ReturnType<typeof getPrivateEntries>
  readonly lookups: readonly HansWehrLookup[]
}) {
  const client = useAccountQueryClient()
  const section = useRef<HTMLElement>(null)
  const [expanded, setExpanded] = useState(false)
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

  if (results.every((result) => result.data === null))
    return (
      <>
        {scan}

        {scanReview}
      </>
    )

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
  const first = primary[0]
  const reading = first && readings.get(first.id)
  const tied =
    first &&
    reading &&
    primary.length > 1 &&
    primary.every(
      (entry) =>
        readings.get(entry.id) === reading && entry.word === first.word,
    )
  const sameSpelling =
    first &&
    primary.length > 1 &&
    primary.every(
      (entry) => !readings.has(entry.id) && entry.word === first.word,
    )
  const others = candidates.filter((entry) => !primaryIds.has(entry.id))
  const related = [...distinct.values()].filter(
    (entry) => entry.match === 'root' && !readings.has(entry.id),
  )
  const relatedEntries = related.map((entry) => (
    <Entry key={entry.id} entry={entry} />
  ))
  const forms = groups.flatMap(({ sections }) =>
    sections.map((form) => (
      <article
        key={`${form.id}-${form.offset}`}
        aria-label={form.word}
        className="pt-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="m-0 text-sm text-ui-muted">{form.label}</p>

          <h3
            lang="ar"
            dir="rtl"
            translate="no"
            className="m-0 text-2xl font-medium"
          >
            {form.word}
          </h3>
        </div>

        <Definition text={form.definition} />
      </article>
    )),
  )
  const rootOnly =
    !pending && !failed.length && !candidates.length && !forms.length

  function retry() {
    section.current?.focus()
    void Promise.all(failed.map((result) => result.refetch()))
  }

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label="Hans Wehr entries"
      className="text-base leading-relaxed wrap-anywhere"
    >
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

      {tied && (
        <EntryHeading title={reading} word={first.word}>
          {primary.length} entries match this reading
        </EntryHeading>
      )}

      {sameSpelling && (
        <EntryHeading title="Same spelling" word={first.word}>
          {primary.length} possible entries
        </EntryHeading>
      )}

      {primary.map((entry, index) =>
        tied || sameSpelling ? (
          <EntryChoice
            key={entry.id}
            number={index + 1}
            opening={getChoiceOpening(entry, reading)}
          >
            <Entry entry={entry} reading={reading} choice />
          </EntryChoice>
        ) : (
          <Entry
            key={entry.id}
            entry={entry}
            reading={readings.get(entry.id)}
            spelling={getPrintedReading(entry)}
            related={related}
          />
        ),
      )}

      {forms}

      {others.length > 0 && (
        <details>
          <summary className={disclosureStyle}>
            Other spellings and readings ({others.length})
          </summary>

          {others.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </details>
      )}

      <RelatedEntries
        rootOnly={rootOnly}
        expanded={expanded}
        onToggle={setExpanded}
        root={
          lookups.length === 1 ? (lookups[0]?.root ?? undefined) : undefined
        }
        previews={related.slice(0, 2).map(getRelatedPreview)}
      >
        {relatedEntries}
      </RelatedEntries>

      {!pending && !failed.length && (
        <DictionaryReview
          word={word}
          dictionary="hans-wehr"
          articles={[...distinct.keys()]}
          status={distinct.size ? 'available' : 'missing'}
        />
      )}

      {entries.length ? (
        <DictionarySources label="Source and scan">
          <p className="text-sm text-ui-muted">
            Gibreel Abdullah’s transcription may contain OCR errors.
          </p>

          {scan}
        </DictionarySources>
      ) : (
        scan
      )}
    </section>
  )
}
