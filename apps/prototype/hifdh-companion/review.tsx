import type { Tilawa } from '@tilawa/core'
import { IconButton } from '@scratch-pages/ui'
import { useState } from 'react'
import { getQulPassagePage } from '../src/features/mushaf/qul-passage-page'
import type { Plan } from '../src/features/recitation/recall'
import {
  MushafPage,
  type MushafPageProps,
} from '../src/features/mushaf/mushaf-page'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { chapters } from '../src/features/recitation/reference'
import { Practice } from './practice'

export function SessionReview({
  hints,
  engine,
  number,
  source,
  pageOf = getQulPassagePage,
}: Pick<MushafPageProps, 'number' | 'source'> & {
  readonly pageOf?: Plan['pageOf']
  readonly engine?: Tilawa | undefined
  readonly hints: readonly WordReference[]
}) {
  const assisted = new Set(hints)
  const verses = new Set(hints.map((ref) => ref.slice(0, ref.lastIndexOf(':'))))
  const chaptersShown = new Set(hints.map((ref) => ref.split(':')[0]))
  const pages = [...new Set(hints.map((ref) => pageOf(ref)))].sort(
    (a, b) => a - b,
  )
  const [index, setIndex] = useState(0)
  const page = pages[index] ?? number
  const multiple = pages.length > 1

  function swipe(destination: number | undefined) {
    if (!destination) return

    const next = index + Math.sign(destination - page)

    if (pages[next]) setIndex(next)
  }

  return (
    <section className="min-h-0 flex-col [@media(min-height:36rem)]:flex [@media(min-height:36rem)]:flex-1">
      {hints.length === 0 ? (
        <p className="text-center">No hints used this session.</p>
      ) : (
        <div className="flex items-center justify-center gap-2 py-1 text-center text-sm">
          {multiple && (
            <IconButton
              icon="previous"
              label="Next marked page"
              disabled={index === pages.length - 1}
              onClick={() => setIndex(index + 1)}
            />
          )}

          <div>
            <p className="m-0 font-semibold">
              {hints.length} {hints.length === 1 ? 'word' : 'words'} revealed
              across {verses.size} {verses.size === 1 ? 'aayah' : 'aayaat'}
            </p>

            <p className="m-0" aria-live="polite">
              Page {page} · Tap a highlight to practise
            </p>
          </div>

          {multiple && (
            <IconButton
              icon="next"
              label="Previous marked page"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            />
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 items-center-safe justify-center overflow-y-auto [--mushaf-available-height:100cqh] [@media(min-height:36rem)]:[container-type:size] [@media(min-height:36rem)]:[&>.mushaf-sheet]:max-w-(--mushaf-width-limit) [&>.mushaf-sheet]:min-w-[min(100%,20rem)]">
        <MushafPage
          number={page}
          onPageSwipe={multiple ? swipe : undefined}
          source={source}
          highlightedWords={hints}
          renderHighlightedWord={(ref, text, content) => {
            const [chapter, aayah, word] = ref.split(':')
            const prefix =
              chaptersShown.size > 1
                ? `${chapters[Number(chapter) - 1]} · `
                : ''

            return (
              <Practice
                engine={engine}
                verse={`${chapter}:${aayah}`}
                assisted={assisted}
                label={`${prefix}aayah ${aayah}, word ${word} · ${text}`}
              >
                <mark className="rounded-sm bg-amber-200 text-stone-950 underline decoration-amber-800 underline-offset-4">
                  {content}
                </mark>
              </Practice>
            )
          }}
        />
      </div>
    </section>
  )
}
