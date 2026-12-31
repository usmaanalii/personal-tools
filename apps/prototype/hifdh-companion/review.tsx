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
  renderPage = (props) => (
    <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size] [--mushaf-available-height:100cqh] [&>.mushaf-sheet]:max-w-(--mushaf-width-limit)">
      <MushafPage {...props} />
    </div>
  ),
  engine,
  number,
  source,
  pageOf = getQulPassagePage,
}: Pick<MushafPageProps, 'number' | 'source'> & {
  readonly renderPage?: (props: MushafPageProps) => ReactNode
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
            {hints.length} {hints.length === 1 ? 'word' : 'words'} marked across{' '}
            {verses.size} {verses.size === 1 ? 'aayah' : 'aayaat'}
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
    <section className="flex min-h-0 flex-1 flex-col">
      {renderHeader ? renderHeader(summary) : summary}

      {renderPage({
        number: page,
        onPageSwipe: multiple ? swipe : undefined,
        source,
        highlightedWords: hints,
        renderHighlightedWord: (ref, text, content) => {
          const [chapter, aayah, word] = ref.split(':')
          const prefix =
            chaptersShown.size > 1 ? `${chapters[Number(chapter) - 1]} · ` : ''

          return (
            <Practice
              engine={engine}
              confirmation={
                confirm && (
                  <button
                    type="button"
                    data-counted={mistakes?.includes(ref)}
                    className="border border-green-900 bg-transparent text-green-950 data-[counted=true]:bg-green-900 data-[counted=true]:text-white"
                    onClick={() => confirm(ref)}
                  >
                    {mistakes?.includes(ref)
                      ? 'Exclude mistake'
                      : 'Restore mistake'}{' '}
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
        },
      })}
    </section>
  )
}
