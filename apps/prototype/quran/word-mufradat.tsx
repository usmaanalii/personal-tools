import { useId, useState } from 'react'
import {
  occurrenceKey,
  type QuranWord,
} from '@scratch-pages/api-contracts/quran-reading'
import { dictionaryLookups } from '@scratch-pages/api-contracts/dictionary-lookups'
import type { MufradatArticle } from '@scratch-pages/api-contracts/quran-mufradat'
import { createMufradatReader, type MufradatResult } from './mufradat-data'
import {
  type DictionaryReader,
  dictionaryPanelKey,
  getDictionaryPreview,
  useDictionaryLookup,
} from './use-dictionary-lookup'
import { Button } from '@scratch-pages/ui'
import { DictionaryReview } from './dictionary-review'
import { disclosureStyle, RelatedEntries } from './related-entries'

export function WordMufradat({
  word,
  reader: suppliedReader,
}: {
  readonly word: QuranWord
  readonly reader?: DictionaryReader<MufradatResult>
}) {
  const [localReader] = useState(createMufradatReader)
  const reader = suppliedReader ?? localReader
  return (
    <MufradatPanel key={dictionaryPanelKey(word)} word={word} reader={reader} />
  )
}

function hasAllEntries(result: MufradatResult) {
  return result.status !== 'failed'
}

function getArticleSpelling(text: string) {
  return text
    .normalize()
    .replaceAll('ٱ', 'ا')
    .replaceAll('ىٰ', 'ى')
    .replaceAll('ٰ', 'ا')
    .replace(/[ً-ْـ]/gu, '')
}

function getMention(entry: MufradatArticle, word: QuranWord) {
  const grammar = word.grammar
  const segments = grammar?.status === 'available' ? grammar.segments : []
  const mention = entry.mentions?.find((item) =>
    segments.some(
      (segment) =>
        segment.kind === 'stem' &&
        segment.lemma === item.lemma &&
        segment.root === item.root &&
        segment.partOfSpeech === item.partOfSpeech,
    ),
  )
  if (entry.mentions && !mention) return undefined

  const lookups = dictionaryLookups(grammar)

  const targets = new Set(
    lookups.flatMap(({ lemma }) => {
      if (!lemma) return []

      const spelling = getArticleSpelling(lemma)

      return [spelling, `ال${spelling}`, `وال${spelling}`]
    }),
  )

  for (const [number, paragraph] of entry.paragraphs.entries()) {
    if (mention && mention.paragraph !== number) continue

    const tokens = [...paragraph.matchAll(/[\p{L}\p{M}]+/gu)]
    const index = tokens.findIndex((token) =>
      mention
        ? token.index === mention.offset && token[0] === mention.word
        : targets.has(getArticleSpelling(token[0])),
    )
    const token = tokens[index]

    if (!token) continue

    const start = tokens[index - 8]?.index ?? 0
    const end = tokens[index + 18]?.index ?? paragraph.length

    return {
      before: (start ? '… ' : '') + paragraph.slice(start, token.index),
      word: token[0],
      related: mention?.kind === 'related',
      after:
        paragraph.slice(token.index + token[0].length, end) +
        (end < paragraph.length ? '…' : ''),
    }
  }

  return undefined
}

function MufradatPanel({
  word,
  reader,
}: {
  readonly word: QuranWord
  readonly reader: DictionaryReader<MufradatResult>
}) {
  const { result, status, section, retryButton, load } = useDictionaryLookup({
    word,
    read: reader,
    initialStatus: 'loading',
    isComplete: hasAllEntries,
  })

  const [expanded, setExpanded] = useState(false)
  const entries = result?.items ?? []
  const lookups = dictionaryLookups(word.grammar)
  const cards = entries.map((entry) => {
    const mention = getMention(entry, word)
    const quote = entry.quotes?.find((item) =>
      item.positions.includes(occurrenceKey(word)),
    )?.text
    const isRoot = lookups.some(({ root }) => root === entry.headword)
    const headword = lookups.some(
      ({ lemma }) =>
        lemma &&
        getArticleSpelling(lemma) === getArticleSpelling(entry.headword),
    )
    const related = mention ? mention.related : !headword

    return {
      isRoot,
      related: related && !quote,
      card: (
        <MufradatEntryArticle
          key={entry.id}
          entry={entry}
          mention={mention}
          quote={quote}
          isRoot={isRoot}
        />
      ),
    }
  })
  const primary = cards.filter((item) => !item.related)
  const related = cards.filter((item) => item.related)

  return (
    <div className="mb-5 text-base leading-relaxed wrap-anywhere">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: The dictionary receives focus after retry and supports keyboard scrolling. */}
      <section ref={section} aria-label="Mufradāt dictionary" tabIndex={0}>
        {status === 'loading' && <p role="status">Loading Mufradāt…</p>}

        {status === 'failed' && (
          <p role="status">Mufradāt temporarily unavailable.</p>
        )}

        {result?.status === 'unknown' && (
          <p role="status">Verified morphology is unavailable for this word.</p>
        )}

        {result?.status === 'missing' && (
          <p role="status">
            No verified Mufradāt entry is available for this word.
          </p>
        )}

        {result?.status === 'ambiguous' && (
          <p role="status" className="mb-0 text-sm text-ui-muted">
            More than one Mufradāt entry may match. No entry has been selected.
          </p>
        )}

        {status !== 'ready' && (
          <Button
            ref={retryButton}
            icon="retry"
            size="compact"
            variant="ghost"
            aria-disabled={status === 'loading'}
            onClick={(event) => void load(event.currentTarget)}
          >
            Retry Mufradāt
          </Button>
        )}

        {entries.length > 0 &&
          word.grammar?.status === 'available' &&
          word.grammar.segments.filter((segment) => segment.kind === 'stem')
            .length > 1 && (
            <p className="text-sm text-ui-muted">
              Matches may refer to just one part of this word.
            </p>
          )}

        {primary.map((item) => item.card)}

        <RelatedEntries
          expanded={expanded}
          onToggle={setExpanded}
          rootOnly={
            !primary.length &&
            status === 'ready' &&
            !result?.more &&
            related.every((item) => item.isRoot)
          }
        >
          {related.map((item) => item.card)}
        </RelatedEntries>

        {result?.more && status !== 'failed' && (
          <Button
            variant="outline"
            aria-disabled={status === 'loading'}
            onClick={(event) => {
              setExpanded(true)
              void load(event.currentTarget)
            }}
          >
            Load more Mufradāt entries
          </Button>
        )}

        {status === 'ready' && result && (
          <DictionaryReview
            word={word}
            dictionary="mufradat"
            articles={entries.map(({ id }) => id)}
            status={result.status}
          />
        )}
      </section>
    </div>
  )
}

function MufradatEntryArticle({
  entry,
  isRoot,
  mention,
  quote,
}: {
  readonly quote: string | undefined
  readonly entry: MufradatArticle
  readonly isRoot: boolean
  readonly mention: ReturnType<typeof getMention>
}) {
  const id = useId()
  const [full, setFull] = useState(false)
  const excerpt = entry.paragraphs[0] ?? ''
  const preview = getDictionaryPreview(excerpt)
  const visibleParagraphs = full ? entry.paragraphs : [preview]

  return (
    <>
      <article aria-labelledby={id} className="pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <div className="flex flex-wrap gap-x-2 text-sm text-ui-muted">
            {isRoot && <span>Root article</span>}

            {isRoot && !full && mention && <span aria-hidden="true">·</span>}

            {!full && mention && (
              <span>
                {mention.related
                  ? 'Related word form'
                  : 'Mention in the article'}
              </span>
            )}
          </div>

          <h3
            id={id}
            lang="ar"
            dir="rtl"
            translate="no"
            className="m-0 text-2xl font-medium"
          >
            {entry.headword}
          </h3>
        </div>

        {!full && mention && (
          <p
            lang="ar"
            dir="rtl"
            translate="no"
            className="mt-1 mb-4 text-2xl leading-relaxed"
          >
            {mention.before}

            <mark className="bg-ui-primary/15 text-ui-foreground">
              {mention.word}
            </mark>

            {mention.after}
          </p>
        )}

        {!full && quote && (
          <details open={!mention}>
            <summary className={disclosureStyle}>Quran quotation</summary>

            <p
              lang="ar"
              dir="rtl"
              translate="no"
              className="mt-0 text-xl leading-loose"
            >
              {quote}
            </p>
          </details>
        )}

        {(full || (!mention && !quote)) &&
          visibleParagraphs.map((text, index) => (
            <p
              // biome-ignore lint/suspicious/noArrayIndexKey: Pinned source paragraphs retain their order; expansion only appends paragraphs.
              key={`${entry.id}:${index}`}
              lang="ar"
              dir="rtl"
              translate="no"
              className="text-xl leading-loose"
            >
              {text}
            </p>
          ))}

        <Button
          variant="ghost"
          className={`${disclosureStyle} w-full justify-start rounded-none! px-0!`}
          aria-expanded={full}
          onClick={() => setFull(!full)}
        >
          {full ? 'Show shorter Arabic entry' : 'Read full Arabic entry'}
        </Button>
      </article>

      <details className="text-sm text-ui-muted">
        <summary className={disclosureStyle}>Where this appears</summary>

        <p>Al-Rāghib al-Iṣfahānī · المفردات في غريب القرآن · OpenITI</p>

        <p>
          <a href={entry.sourceUrl}>OpenITI original · {entry.id}</a>
        </p>

        <p>{entry.pages.join(' · ')}</p>

        <p>
          <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">
            CC BY-NC-SA 4.0
          </a>{' '}
          · Non-commercial use · Arabic excerpt adaptation
        </p>

        <p>
          This source’s lexical explanation is separate from the contextual
          meaning. Root relationships do not establish historical etymology.
        </p>
      </details>
    </>
  )
}
