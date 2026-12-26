import { useId, useState } from 'react'
import type { QuranWord } from '@scratch-pages/api-contracts/quran-reading'
import type { MufradatArticle } from '@scratch-pages/api-contracts/quran-mufradat'
import { createMufradatReader, type MufradatResult } from './mufradat-data'
import {
  type DictionaryReader,
  dictionaryPanelKey,
  useDictionaryLookup,
} from './use-dictionary-lookup'
import { Button } from '@scratch-pages/ui'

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

  const entries = result?.items ?? []

  return (
    <div className="my-5 text-base leading-relaxed wrap-anywhere">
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
          <p role="status">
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

        {entries.map((entry) => (
          <MufradatEntryArticle key={entry.id} entry={entry} />
        ))}

        {result?.more && status !== 'failed' && (
          <Button
            variant="outline"
            aria-disabled={status === 'loading'}
            onClick={(event) => void load(event.currentTarget)}
          >
            Load more Mufradāt entries
          </Button>
        )}
      </section>
    </div>
  )
}

function MufradatEntryArticle({ entry }: { readonly entry: MufradatArticle }) {
  const id = useId()
  const [full, setFull] = useState(false)
  const excerpt = entry.paragraphs[0] ?? ''
  const preview = excerpt.length > 320 ? `${excerpt.slice(0, 320)}…` : excerpt
  const visibleParagraphs = full ? entry.paragraphs : [preview]

  return (
    <>
      <article aria-labelledby={id}>
        <h3 id={id} lang="ar" dir="rtl" translate="no" className="text-xl">
          {entry.headword}
        </h3>

        {visibleParagraphs.map((text, index) => (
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
          variant="outline"
          aria-expanded={full}
          onClick={() => setFull(!full)}
        >
          {full ? 'Show shorter Arabic entry' : 'Read full Arabic entry'}
        </Button>
      </article>

      <div
        role="note"
        aria-label="Mufradat sources"
        className="mt-6 border-t border-ui-border pt-3 text-sm text-ui-muted"
      >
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
      </div>
    </>
  )
}
