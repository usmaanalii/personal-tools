import type { WordReference } from '../src/features/mushaf/mushaf-source'
import {
  chapters,
  getAayahs,
  reference,
} from '../src/features/recitation/reference'

export function SessionReview({
  hints,
}: {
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
        const words = getAayahs(surah)[Number(number) - 1]?.[2]
        const assisted = new Set(groups[verse])

        if (!words) throw new Error('Missing review aayah')

        return (
          <article key={verse} className="border-t border-ui-border px-1 py-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 flex items-center gap-2 font-ui-heading text-xl">
                <span className="size-2.5 rounded-sm bg-amber-500" />
                {chaptersShown.size > 1 && `${chapters[surah - 1]} · `}Aayah{' '}
                {number}
              </h3>

              <span>
                {assisted.size} {assisted.size === 1 ? 'word' : 'words'}
              </span>
            </div>

            <p
              dir="rtl"
              lang="ar"
              className="mt-3 mb-0 font-serif text-3xl leading-loose"
            >
              {words.map((id, i) => {
                const text = reference.dict[id]?.[0]
                const word = verse === '37:130' && i === 3 ? 3 : i + 1
                const ref: WordReference = `${surah}:${Number(number)}:${word}`

                if (!text) throw new Error('Missing review word')

                return (
                  <span key={`${ref}-${id}`}>
                    {assisted.has(ref) ? (
                      <mark className="rounded bg-amber-100 text-stone-950">
                        {text}
                      </mark>
                    ) : (
                      text
                    )}{' '}
                  </span>
                )
              })}
            </p>
          </article>
        )
      })}
    </section>
  )
}

function focusReview(heading: HTMLHeadingElement | null) {
  heading?.focus()
}
