import type { Tilawa } from '@tilawa/core'
import { IconButton } from '@scratch-pages/ui'
import { type ReactNode, useState } from 'react'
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
  selectedPage,
  mistakes,
  confirm,
  renderHeader,
  engine,
  number,
  source,
  pageOf = getQulPassagePage,
}: Pick<MushafPageProps, 'number' | 'source'> & {
  readonly renderHeader?: (summary: ReactNode) => ReactNode
  readonly pageOf?: Plan['pageOf']
  readonly engine?: Tilawa | undefined
  readonly hints: readonly WordReference[]
  readonly selectedPage?: number | undefined
  readonly mistakes?: readonly WordReference[]
  readonly confirm?: (ref: WordReference) => void
}) {
  const assisted = new Set(hints)
  const verses = new Set(hints.map((ref) => ref.slice(0, ref.lastIndexOf(':'))))
  const chaptersShown = new Set(hints.map((ref) => ref.split(':')[0]))
  const pages = [
    ...new Set([
      ...hints.map((ref) => pageOf(ref)),
      ...(selectedPage ? [selectedPage] : []),
    ]),
  ].sort((a, b) => a - b)
  const [index, setIndex] = useState(
    selectedPage ? pages.indexOf(selectedPage) : 0,
  )
  const page = pages[index] ?? number
  const multiple = pages.length > 1

  function swipe(destination: number | undefined) {
    if (!destination) return

    const next = index + Math.sign(destination - page)

    if (pages[next]) setIndex(next)
  }

  const summary =
    hints.length === 0 ? (
      <p className="m-0 text-center text-sm">No hints used this session.</p>
    ) : (
      <div className="flex items-center justify-center gap-1 text-center text-[13px] leading-tight">
        {multiple && (
          <IconButton
            icon="previous"
            label="Next marked page"
            disabled={index === pages.length - 1}
            onClick={() => setIndex(index + 1)}
          />
        )}

        <div>
          <p
            className={
              multiple
                ? 'm-0 font-semibold max-sm:sr-only'
                : 'm-0 font-semibold'
            }
          >
            {hints.length} {hints.length === 1 ? 'word' : 'words'} revealed
            across {verses.size} {verses.size === 1 ? 'aayah' : 'aayaat'}
          </p>

          <p className="m-0" aria-live="polite">
            Page {page}
            <span className={multiple ? 'max-sm:sr-only' : undefined}>
              {' '}
              · Tap to practise
            </span>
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
    )

  return (
    <section className="min-h-0 flex-col [@media(min-height:43rem)]:flex [@media(min-height:43rem)]:flex-1">
      {renderHeader ? renderHeader(summary) : summary}

      {/* Below 43rem the controls follow the print in the document scroll.
          At phone heights reuse the blank top margin on ordinary pages. */}
      <div className="flex flex-1 items-center-safe justify-center [--mushaf-available-height:100cqh] [@media(min-height:43rem)]:[container-type:size] [@media(min-height:43rem)]:[&>.mushaf-sheet]:max-w-(--mushaf-width-limit) [@media(36rem<=height<43rem)]:overflow-clip [@media(36rem<=height<43rem)]:[&>[data-layout=ordinary]]:-mt-4 [@media(36rem<=height<43rem)]:[&>[data-layout=ordinary]]:max-w-80">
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
                confirmation={
                  confirm && (
                    <button
                      type="button"
                      aria-pressed={mistakes?.includes(ref)}
                      className="border border-green-900 bg-transparent text-green-950 aria-pressed:bg-green-900 aria-pressed:text-white"
                      onClick={() => confirm(ref)}
                    >
                      {mistakes?.includes(ref)
                        ? 'Mistake confirmed · Remove'
                        : 'Count as mistake'}{' '}
                      · Word {word}
                    </button>
                  )
                }
                verse={`${chapter}:${aayah}`}
                assisted={assisted}
                label={`${prefix}aayah ${aayah}, word ${word} · ${text}`}
              >
                <mark
                  data-confirmed={mistakes?.includes(ref)}
                  className="rounded-sm bg-amber-200 text-stone-950 underline decoration-amber-800 underline-offset-4 data-[confirmed=true]:bg-orange-300 data-[confirmed=true]:decoration-double"
                >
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
