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
import { DictionarySources } from './word-tools'
import {
  EntryChoice,
  EntryHeading,
  arabicStyle,
  getOpening,
  titleStyle,
} from './entry-choice'
import { disclosureStyle, RelatedEntries } from './related-entries'

export function WordMufradat({
  word,
  reader: suppliedReader,
  compareLane,
}: {
  readonly compareLane?: () => void
  readonly word: QuranWord
  readonly reader?: DictionaryReader<MufradatResult>
}) {
  const [localReader] = useState(createMufradatReader)
  const reader = suppliedReader ?? localReader
  return (
    <MufradatPanel
      key={dictionaryPanelKey(word)}
      word={word}
      reader={reader}
      compareLane={compareLane}
    />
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

function getArticleOpening(entry: MufradatArticle) {
  const paragraph = entry.paragraphs[0] ?? entry.headword
  const prefix = `${entry.headword} : `
  const text = paragraph.startsWith(prefix)
    ? paragraph.slice(prefix.length)
    : paragraph
  const clause = text.split(/\s*[،؛]/u)[0] || text
  const opening = getOpening(clause, 35).replace(/ …$/u, '')
  const rest = text.slice(opening.length).replace(/^\s*[،؛]?\s*/u, '')

  return { opening: rest ? `${opening} …` : opening, rest }
}

function MufradatPanel({
  word,
  reader,
  compareLane,
}: {
  readonly compareLane: (() => void) | undefined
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
      entry,
      mention,
      isRoot,
      related: related && !quote,
      quote,
      rootArticle: Boolean(
        isRoot &&
          related &&
          !mention &&
          !quote &&
          !result?.more &&
          entries.length === 1,
      ),
    }
  })
  const primary = cards.filter((item) => !item.related)
  const related = cards.filter((item) => item.related)
  const roots = new Set(related.map(({ entry }) => entry.headword))
  const headword = primary[0]?.entry.headword
  const tied =
    primary.length > 1 &&
    primary.every((item) => item.entry.headword === headword)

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
          <>
            <h3 className={`mb-2 ${titleStyle}`}>No verified article</h3>

            <p role="status" className="my-3 text-lg">
              No verified Mufradāt entry is available for this word.
            </p>

            {compareLane && (
              <Button
                variant="ghost"
                className="w-full justify-between! bg-ui-primary/10! text-ui-primary"
                onClick={compareLane}
              >
                Compare Lane’s entries
              </Button>
            )}
          </>
        )}

        {result?.status === 'ambiguous' && !tied && (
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

        {tied && headword && (
          <EntryHeading
            title={
              primary.length === 2
                ? 'Two articles'
                : `${primary.length} articles`
            }
            word={headword}
          >
            Same headword
          </EntryHeading>
        )}

        {primary.map((item, index) => {
          const id = item.entry.id

          if (!tied) return <MufradatEntryArticle key={id} {...item} />

          const { opening, rest } = getArticleOpening(item.entry)

          return (
            <EntryChoice key={id} number={index + 1} arabic opening={opening}>
              <MufradatEntryArticle {...item} continuation={rest} />
            </EntryChoice>
          )
        })}

        <RelatedEntries
          expanded={expanded}
          article
          root={roots.size === 1 ? related[0]?.entry.headword : undefined}
          previews={related.slice(0, 2).map(({ entry }) => ({
            title: 'Root article',
            word: entry.headword,
            text: entry.paragraphs[0] ?? '',
          }))}
          onToggle={setExpanded}
          rootOnly={
            !primary.length &&
            status === 'ready' &&
            !result?.more &&
            related.every((item) => item.isRoot && !item.mention)
          }
        >
          {related.map((item) => (
            <MufradatEntryArticle key={item.entry.id} {...item} />
          ))}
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

        <DictionarySources
          label={entries.length ? 'Source pages' : 'About Mufradāt'}
        >
          {!entries.length && (
            <p>Al-Rāghib al-Iṣfahānī · المفردات في غريب القرآن · OpenITI</p>
          )}

          {entries.map((entry) => (
            <ArticleSource key={entry.id} entry={entry} />
          ))}
        </DictionarySources>
      </section>
    </div>
  )
}

function MufradatEntryArticle({
  entry,
  isRoot,
  mention,
  quote,
  rootArticle,
  continuation,
}: {
  readonly continuation?: string
  readonly rootArticle: boolean
  readonly quote: string | undefined
  readonly entry: MufradatArticle
  readonly isRoot: boolean
  readonly mention: ReturnType<typeof getMention>
}) {
  const id = useId()
  const [requested, setFull] = useState(false)
  const full = requested || rootArticle
  const excerpt = continuation || entry.paragraphs[0] || ''
  const preview = getDictionaryPreview(excerpt)
  const visibleParagraphs = full ? entry.paragraphs : [preview]

  return (
    <>
      <article
        aria-labelledby={id}
        className={continuation === undefined ? 'pt-3' : undefined}
      >
        <div
          className={
            continuation === undefined
              ? 'mt-1 mb-3 flex flex-wrap items-center justify-between gap-x-3'
              : 'sr-only'
          }
        >
          <div className="text-sm text-ui-muted">
            <div className={`${titleStyle} text-ui-foreground`}>
              {isRoot ? 'Root article' : 'Article'}
            </div>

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
            className="m-0 font-['Noto_Naskh_Arabic',serif] text-3xl font-semibold"
          >
            {entry.headword}
          </h3>
        </div>

        {!full && mention && (
          <p
            lang="ar"
            dir="rtl"
            translate="no"
            className={`mt-1 mb-4 ${arabicStyle}`}
          >
            {mention.before}

            <mark className="rounded-sm bg-amber-300/40 px-0.5 text-ui-foreground">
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
              className={arabicStyle}
            >
              {text}
            </p>
          ))}

        {!rootArticle && (
          <Button
            variant="ghost"
            className={`${disclosureStyle} w-full justify-between! rounded-none! px-0! aria-expanded:after:-rotate-[135deg]`}
            aria-expanded={full}
            onClick={() => setFull(!full)}
          >
            {full ? 'Show shorter Arabic entry' : 'Read full Arabic entry'}
          </Button>
        )}
      </article>

      <details className="text-sm text-ui-muted">
        <summary className={disclosureStyle}>Where this appears</summary>

        <ArticleSource entry={entry} />
      </details>
    </>
  )
}

function ArticleSource({ entry }: { readonly entry: MufradatArticle }) {
  return (
    <section>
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
    </section>
  )
}
