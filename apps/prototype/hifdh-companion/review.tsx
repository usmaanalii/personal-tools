import type { Tilawa } from '@tilawa/core'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { chapters } from '../src/features/recitation/reference'
import { Aayah, Practice } from './practice'

export function SessionReview({
  hints,
  engine,
}: {
  readonly engine?: Tilawa | undefined
  readonly hints: readonly WordReference[]
}) {
  const groups = Object.groupBy(hints, (ref) =>
    ref.slice(0, ref.lastIndexOf(':')),
  )
  const verses = Object.keys(groups)
  const chaptersShown = new Set(hints.map((ref) => ref.split(':')[0]))

  return (
    <section className="min-h-0 flex-1 overflow-auto py-6">
      <h2
        ref={focusReview}
        tabIndex={-1}
        className="m-0 text-center font-ui-heading text-3xl text-green-950"
      >
        Session review
      </h2>

      {hints.length === 0 ? (
        <p className="text-center">No hints used this session.</p>
      ) : (
        <p className="mt-2 mb-6 text-center">
          {hints.length} {hints.length === 1 ? 'word' : 'words'} revealed across{' '}
          {verses.length} {verses.length === 1 ? 'aayah' : 'aayaat'}
        </p>
      )}

      {verses.map((verse) => {
        const [chapter, number] = verse.split(':')
        const surah = Number(chapter)
        const assisted = new Set(groups[verse])
        const prefix = chaptersShown.size > 1 ? `${chapters[surah - 1]} · ` : ''

        return (
          <article key={verse} className="border-t border-ui-border px-1 py-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="m-0 flex items-center gap-2 font-ui-heading text-xl">
                  <span className="size-2.5 shrink-0 rounded-sm bg-amber-500" />
                  {prefix}Aayah {number}
                </h3>

                <span className="ms-4.5 text-sm">
                  {assisted.size} {assisted.size === 1 ? 'word' : 'words'}
                </span>
              </div>

              <Practice
                engine={engine}
                verse={verse}
                assisted={assisted}
                label={`${prefix}aayah ${number}`}
              />
            </div>

            <Aayah verse={verse} assisted={assisted} />
          </article>
        )
      })}
    </section>
  )
}

function focusReview(heading: HTMLHeadingElement | null) {
  heading?.focus()
}
