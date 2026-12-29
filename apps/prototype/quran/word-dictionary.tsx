import { useId, useState } from 'react'
import { Button } from '@scratch-pages/ui'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import type { LaneEntry } from '@scratch-pages/api-contracts/quran-lane'
import { getLaneEvidence } from './lane-reading'
import { DictionaryReview } from './dictionary-review'
import { DictionarySources } from './word-tools'
import {
  EntryChoice,
  EntryHeading,
  definitionStyle,
  getOpening,
} from './entry-choice'
import { getReading } from './dictionary-reading'
import {
  getLaneExcerpt,
  getLaneOpening,
  getReadingText,
  getRelatedGloss,
  getContinuation,
} from './lane-excerpts'
import { disclosureStyle, RelatedEntries } from './related-entries'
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

function getLaneReading(lemma: string) {
  const spelling = lemma
    .normalize()
    .replace(/ِي([َُِ]?)ّ/gu, 'iyy$1')
    .replace(/ُو([َُِ]?)ّ/gu, 'uww$1')

  return getReading(spelling)
}

function Entry({
  entry,
  match,
  reading,
  relatedForm,
  choice,
  provisional,
}: {
  readonly choice: boolean
  readonly provisional: boolean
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
  const excerpt =
    reading || relatedForm ? getLaneExcerpt(entry, relatedForm) : undefined
  const lead = choice && excerpt ? getContinuation(entry, excerpt) : excerpt
  const collapsible =
    !reading && !excerpt && match?.kind !== 'lemma' && blocks.length > 2
  const visible = collapsible && !full ? blocks.slice(0, 2) : blocks
  const hasSources = visible.some((block) =>
    block.runs.some((run) => getReadingText(run.text) !== run.text),
  )
  const sourceTools = (
    <div className="flex flex-wrap items-center justify-between gap-x-2">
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

      <p id={`${id}-identity`} className="my-2 ms-auto text-xs text-ui-muted">
        Entry {entry.id}
      </p>
    </div>
  )
  const wording = (
    <div className={`mb-4 ${definitionStyle}`}>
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
  )

  return (
    <article
      aria-labelledby={id}
      aria-describedby={`${id}-identity`}
      className="pt-2 [&+article]:border-t [&+article]:border-ui-border"
    >
      {reading && !choice && (
        <EntryHeading title={getLaneReading(reading)} word={entry.headword}>
          {provisional ? (
            '1 reading match so far'
          ) : (
            <span>
              {match?.kind === 'lemma' ? 'Lemma match' : 'Reading match'}

              <span className="sr-only">
                {' '}
                ·{' '}
                <bdi lang="ar" dir="rtl" translate="no">
                  {reading}
                </bdi>
              </span>
            </span>
          )}
        </EntryHeading>
      )}

      <div
        className={
          reading
            ? 'sr-only'
            : 'flex flex-row-reverse flex-wrap items-baseline justify-between gap-x-3 text-sm text-ui-muted [&>p]:m-0'
        }
      >
        <h3
          id={id}
          lang="ar"
          dir="rtl"
          translate="no"
          className="m-0 text-2xl font-medium text-ui-foreground"
        >
          {entry.headword}
        </h3>

        {match?.kind === 'lemma' && !reading && !relatedForm && (
          <p>
            Unconfirmed spelling ·{' '}
            <bdi lang="ar" dir="rtl" translate="no">
              {match.key}
            </bdi>
          </p>
        )}

        {relatedForm && <p>Related verb form</p>}

        {!reading && match?.kind === 'root' && (
          <p>
            Related to root ·{' '}
            <bdi lang="ar" dir="rtl" translate="no">
              {match.key}
            </bdi>
          </p>
        )}

        {!match && <p>Match basis unavailable.</p>}
      </div>

      {excerpt ? (
        <>
          {lead && <p className={`mt-0 mb-4 ${definitionStyle}`}>{lead}</p>}

          <details>
            <summary className={disclosureStyle}>More from Lane</summary>

            {sourceTools}

            {wording}
          </details>
        </>
      ) : (
        wording
      )}

      {collapsible && (
        <Button
          variant="outline"
          aria-expanded={full}
          onClick={() => setFull(!full)}
        >
          {full ? 'Show shorter entry' : 'Read full entry'}
        </Button>
      )}

      {!excerpt && sourceTools}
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
  const provisional = Boolean(result?.more || hasUnavailableEntries)
  const shared =
    candidates.length > 0 &&
    candidates.filter((item) => item.reading).length > 1 &&
    new Set(candidates.flatMap((item) => item.reading ?? [])).size === 1
  const cards = candidates.map(
    ({ id, entry, match, reading, relatedForm }) => ({
      entry,
      reading,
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
          choice={shared}
          provisional={provisional}
        />
      ),
    }),
  )
  const primary = cards.filter(({ direct }) => direct)
  const related = cards.filter(({ direct }) => !direct)
  const roots = new Set(related.map(({ entry }) => entry.root))
  const first = primary[0]
  const unknownMorphology =
    result?.unknown ?? word.grammar?.status !== 'available'

  function loadAndReveal(trigger: HTMLButtonElement) {
    setExpanded(true)
    void load(trigger)
  }

  return (
    <div className="mb-5 text-base leading-relaxed wrap-anywhere">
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

        {status === 'ready' &&
          !primary.length &&
          related.length > 0 &&
          result?.more && (
            <p role="status" className="text-sm text-ui-muted">
              Only related entries so far.
            </p>
          )}

        {result?.ambiguous && !hasReading && primary.length > 0 && (
          <p role="status" className="mb-0 text-sm text-ui-muted">
            More than one Lane entry may match.
          </p>
        )}

        {shared && first?.reading && (
          <EntryHeading
            title={getLaneReading(first.reading)}
            word={first.entry.headword}
          >
            {primary.length} entries match this reading
            {provisional && ' so far'}
          </EntryHeading>
        )}

        {primary.map(({ card, entry, reading }, index) => {
          if (!shared || primary.length === 1) return card
          const opening = (
            getLaneExcerpt(entry, false) ??
            getReadingText(getLaneOpening(entry, false))
          ).replace(/^\(same as [^)]+\) /u, '')

          return (
            <EntryChoice
              key={entry.id}
              number={index + 1}
              opening={getOpening(opening || reading || entry.headword, 62)}
            >
              {card}
            </EntryChoice>
          )
        })}

        <RelatedEntries
          rootOnly={!primary.length && status === 'ready' && !result?.more}
          root={roots.size === 1 ? related[0]?.entry.root : undefined}
          more={Boolean(result?.more)}
          previews={related.slice(0, 2).map(({ entry }, index) => ({
            title: `Related entry ${index + 1}`,
            word: entry.headword,
            text: getRelatedGloss(entry),
          }))}
          expanded={expanded}
          onToggle={setExpanded}
        >
          {related.map(({ card }) => card)}
        </RelatedEntries>

        {result?.more && status !== 'failed' && (
          <Button
            variant="ghost"
            className="my-1 px-0! text-sm text-ui-primary"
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

        {status === 'ready' && result && (
          <DictionaryReview
            word={word}
            dictionary="lane"
            articles={result.items.map(({ id }) => id)}
            status={getReviewStatus(result)}
          />
        )}

        <DictionarySources
          label="Source notes"
          expanded={hasUnavailableEntries}
        >
          <section
            aria-label="Dictionary sources"
            className="text-sm text-ui-muted"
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
          </section>
        </DictionarySources>
      </section>
    </div>
  )
}
