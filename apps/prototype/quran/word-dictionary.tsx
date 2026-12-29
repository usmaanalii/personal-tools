import { useId, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import type { LaneEntry } from '@scratch-pages/api-contracts/quran-lane'
import { getLaneEvidence } from './lane-reading'
import { DictionaryReview } from './dictionary-review'
import { RelatedEntries } from './related-entries'
import {
  createLaneReader,
  type LaneResult,
  type LaneResults,
} from './lane-data'
import {
  type DictionaryReader,
  dictionaryPanelKey,
  useDictionaryLookup,
} from './use-dictionary-lookup'

function getReadingText(text: string) {
  return text.replace(/\([A-Z]{1,2}(?:,\s*[A-Z][a-zA-Z]{0,3})+[,.]?\)/gu, '')
}

function Entry({
  entry,
  match,
  reading,
  relatedForm,
}: {
  readonly entry: LaneEntry
  readonly match: LaneResult['match']
  readonly reading?: string | undefined
  readonly relatedForm: boolean
}) {
  const [full, setFull] = useState(false)
  const [showSources, setShowSources] = useState(false)
  const id = useId()
  const blocks = entry.blocks.filter(
    (block) =>
      block.kind === 'sense' || block.runs.some((run) => run.text.trim()),
  )
  const collapsible = !reading && match?.kind !== 'lemma' && blocks.length > 2
  const visible = collapsible && !full ? blocks.slice(0, 2) : blocks
  const hasSources = visible.some((block) =>
    block.runs.some((run) => getReadingText(run.text) !== run.text),
  )

  return (
    <article
      aria-labelledby={id}
      aria-describedby={`${id}-identity`}
      className="my-4 rounded-ui-control border border-ui-border p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p id={`${id}-identity`} className="m-0 text-xs text-ui-muted">
          Entry {entry.id}
        </p>

        <h3 id={id} lang="ar" dir="rtl" translate="no" className="m-0 text-2xl">
          {entry.headword}
        </h3>
      </div>

      {match?.kind === 'lemma' && !reading && !relatedForm && (
        <p>
          Unconfirmed spelling ·{' '}
          <bdi lang="ar" dir="rtl" translate="no">
            {match.key}
          </bdi>
        </p>
      )}

      {reading && (
        <p className="my-1 text-sm font-semibold text-ui-primary">
          {match?.kind === 'lemma' ? 'Lemma match' : 'Reading match'} ·{' '}
          <bdi lang="ar" dir="rtl" translate="no">
            {reading}
          </bdi>
        </p>
      )}

      {relatedForm && <p>Related verb form</p>}

      {match?.kind === 'root' && (
        <p>
          Related to root ·{' '}
          <bdi lang="ar" dir="rtl" translate="no">
            {match.key}
          </bdi>
        </p>
      )}

      {!match && <p>Match basis unavailable.</p>}

      <div className="my-3">
        {visible.map((block, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: Pinned source blocks keep their original order; expansion only appends blocks.
          <span key={index}>
            {block.kind === 'sense' && (
              <strong className="my-3 block">Sense {block.label}</strong>
            )}

            {block.runs.map((run, ordinal) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: Run ordinals identify immutable spans within the pinned source block.
                key={ordinal}
                lang={run.lang ?? undefined}
                dir={run.lang === 'ar' ? 'rtl' : undefined}
                translate={run.lang === 'ar' ? 'no' : undefined}
                className={run.emphasis ? 'italic' : undefined}
              >
                {showSources ? run.text : getReadingText(run.text)}
              </span>
            ))}
          </span>
        ))}
      </div>

      {collapsible && (
        <Button
          variant="outline"
          aria-expanded={full}
          onClick={() => setFull(!full)}
        >
          {full ? 'Show shorter entry' : 'Read full entry'}
        </Button>
      )}

      {hasSources && (
        <Button
          variant="ghost"
          size="compact"
          aria-pressed={showSources}
          onClick={() => setShowSources(!showSources)}
        >
          {showSources
            ? 'Hide source abbreviations'
            : 'Show source abbreviations'}
        </Button>
      )}
    </article>
  )
}

export function WordDictionary({
  word,
  reader,
}: {
  readonly word: QuranWord
  readonly reader?: DictionaryReader<LaneResults>
}) {
  const [localReader] = useState(createLaneReader)
  return (
    <DictionaryPanel
      key={dictionaryPanelKey(word)}
      word={word}
      reader={reader ?? localReader}
    />
  )
}

function hasAllEntries(result: LaneResults) {
  return !result.partial && result.items.every((item) => item.entry !== null)
}

function getReviewStatus(result: LaneResults) {
  if (result.unknown) return 'unknown'
  if (result.ambiguous) return 'ambiguous'

  return result.items.length ? 'available' : 'missing'
}

function DictionaryPanel({
  word,
  reader,
}: {
  readonly word: QuranWord
  readonly reader: DictionaryReader<LaneResults>
}) {
  const { result, status, section, retryButton, load } = useDictionaryLookup({
    word,
    read: reader,
    initialStatus: 'idle',
    isComplete: hasAllEntries,
  })
  const [expanded, setExpanded] = useState(false)
  const entries = result?.items
  const stems =
    word.grammar?.status === 'available'
      ? word.grammar.segments.filter((segment) => segment.kind === 'stem')
      : []
  const candidates = (entries ?? []).flatMap(({ id, entry, match }) => {
    if (!entry) return []

    const evidence = stems
      .filter((stem) => match && stem[match.kind] === match.key)
      .map((stem) => ({
        lemma: stem.lemma,
        kind: getLaneEvidence(entry, stem),
      }))
    const reading =
      evidence.find((item) => item.kind === 'reading')?.lemma ?? undefined
    const relatedForm =
      !reading && evidence.some((item) => item.kind === 'form')

    return [{ id, entry, match, reading, relatedForm }]
  })
  const hasReading = candidates.some(({ reading }) => reading)
  const hasForm = candidates.some(({ relatedForm }) => relatedForm)
  const hasUnavailableEntries = result !== null && !hasAllEntries(result)
  const cards = candidates.map(
    ({ id, entry, match, reading, relatedForm }) => ({
      direct:
        Boolean(reading) ||
        (!hasReading && relatedForm) ||
        (!hasReading &&
          !hasForm &&
          (match?.kind !== 'root' || hasUnavailableEntries)),
      card: (
        <Entry
          key={id}
          entry={entry}
          match={match}
          reading={reading}
          relatedForm={relatedForm}
        />
      ),
    }),
  )
  const primary = cards.filter(({ direct }) => direct)
  const related = cards.filter(({ direct }) => !direct)
  const unknownMorphology =
    result?.unknown ?? word.grammar?.status !== 'available'

  function loadAndReveal(trigger: HTMLButtonElement) {
    setExpanded(true)
    void load(trigger)
  }

  return (
    <div className="my-5 text-base leading-relaxed wrap-anywhere">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard readers need to focus and scroll the dictionary while retaining the selected word context. */}
      <section ref={section} aria-label="Lane’s dictionary" tabIndex={0}>
        {status === 'loading' && <p role="status">Loading dictionary…</p>}

        {status === 'failed' && !hasUnavailableEntries && (
          <p role="status">Dictionary temporarily unavailable.</p>
        )}

        {entries?.length === 0 && (
          <p role="status">
            {unknownMorphology
              ? 'Verified morphology is unavailable for this word.'
              : 'No verified Lane’s entry is available for this word.'}
          </p>
        )}

        {result?.ambiguous && (
          <p role="status">More than one Lane entry may match.</p>
        )}

        {status === 'ready' && result && (
          <DictionaryReview
            word={word}
            dictionary="lane"
            articles={result.items.map(({ id }) => id)}
            status={getReviewStatus(result)}
          />
        )}

        {primary.map(({ card }) => card)}

        <RelatedEntries
          rootOnly={!primary.length && status === 'ready' && !result?.more}
          expanded={expanded}
          onToggle={setExpanded}
        >
          {related.map(({ card }) => card)}
        </RelatedEntries>

        {result?.more && status !== 'failed' && (
          <Button
            variant="outline"
            aria-disabled={status === 'loading'}
            onClick={(event) => loadAndReveal(event.currentTarget)}
          >
            Load more Lane entries
          </Button>
        )}

        {hasUnavailableEntries && (
          <p role="status">
            Some dictionary entries are temporarily unavailable.
          </p>
        )}

        {(status === 'failed' || status === 'loading') && (
          <Button
            ref={retryButton}
            icon="retry"
            size="compact"
            variant="ghost"
            aria-disabled={status === 'loading'}
            onClick={(event) => loadAndReveal(event.currentTarget)}
          >
            Retry dictionary
          </Button>
        )}

        <div
          role="note"
          aria-label="Dictionary sources"
          className="mt-6 border-t border-ui-border pt-3 text-sm text-ui-muted"
        >
          <p>
            Root-related entries may discuss other words and senses. A lemma
            match identifies a headword. Use the aayah to compare meanings.
          </p>

          <p>
            Dictionary senses are not the contextual verse meaning. Root
            relationships do not establish historical etymology.
          </p>

          {entries?.map((item) =>
            item.entry ? (
              <p key={item.id}>
                <a href={item.entry.sourceUrl}>Original XML · {item.id}</a> ·{' '}
                {item.entry.file}
              </p>
            ) : (
              <p key={item.id}>Entry {item.id} is temporarily unavailable.</p>
            ),
          )}

          <p>
            Lane’s Arabic-English Lexicon · Perseus Digital Library, with
            Alpheios corrections.{' '}
            <a href="https://creativecommons.org/licenses/by-sa/3.0/us/">
              CC BY-SA 3.0 US
            </a>
          </p>
        </div>
      </section>
    </div>
  )
}
