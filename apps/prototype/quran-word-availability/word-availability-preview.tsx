import { useState } from 'react'
import { availabilitySnapshots } from './word-availability-snapshots'
import {
  describeWordAvailability,
  WordAvailabilityCircles,
  wordAvailabilitySourceOrder,
} from '../src/features/word-availability'
import { prototypeShellClassName } from '../src/app/prototype-shell'
import {
  ArabicFont,
  ayahMarkClassName,
  quranWordClassName,
  verseArabicClassName,
} from '../src/features/quran/arabic-presentation'

const filled = '●'
const hollow = '○'

export default function WordAvailabilityPreview() {
  const [selected, setSelected] = useState<{
    reference: string
    position: number
  } | null>(null)
  return (
    <main
      className={`${prototypeShellClassName} mx-auto min-h-dvh max-w-[48rem] px-4 py-8 font-ui-body text-ui-foreground sm:px-8`}
    >
      <ArabicFont />
      <a
        className="inline-flex min-h-11 items-center text-ui-primary focus-visible:outline-3 focus-visible:outline-ui-focus"
        href={import.meta.env.BASE_URL}
      >
        ← All prototypes
      </a>
      <h1 className="mt-4 mb-2 font-ui-heading text-3xl font-bold">
        Quran word availability
      </h1>
      <p className="mt-0 mb-2 text-sm text-ui-muted">
        Left to right: {wordAvailabilitySourceOrder}.
      </p>
      <div className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ui-muted">
        <span>{filled} Available</span>
        <span>{hollow} Unavailable</span>
      </div>
      <div className="grid gap-4">
        {availabilitySnapshots.map((snapshot) => {
          const selection =
            selected?.reference === snapshot.reference ? selected : null
          const words = snapshot.words.map(
            ([arabic, corpus, lane, mufradat]) => ({
              arabic,
              availability: { corpus, lane, mufradat },
            }),
          )
          const selectedWord = selection && words[selection.position - 1]

          return (
            <section
              key={snapshot.reference}
              aria-label={snapshot.heading}
              className="rounded-ui-card border border-ui-border bg-ui-surface p-3 sm:p-5"
            >
              <h2 className="m-0 font-ui-heading text-lg font-semibold">
                {snapshot.heading}
              </h2>
              <p
                className={verseArabicClassName}
                lang="ar"
                dir="rtl"
                translate="no"
              >
                {words.map(({ arabic, availability }, index) => {
                  const position = index + 1
                  const id = `word-source-${snapshot.reference}:${position}`
                  const description = describeWordAvailability(
                    availability,
                    'binary',
                  )
                  return (
                    <span key={id}>
                      <button
                        type="button"
                        className={quranWordClassName}
                        aria-label={`${arabic} · ${snapshot.reference}:${position}`}
                        aria-describedby={id}
                        aria-pressed={selection?.position === position}
                        onClick={() =>
                          setSelected({
                            reference: snapshot.reference,
                            position,
                          })
                        }
                      >
                        {arabic}
                        <WordAvailabilityCircles availability={availability} />
                      </button>{' '}
                      <span id={id} lang="en" hidden>
                        {description}
                      </span>
                    </span>
                  )
                })}
                <span className={ayahMarkClassName}>
                  ۝{snapshot.reference.split(':')[1]}
                </span>
              </p>
              {selection && selectedWord && (
                <p
                  role="status"
                  className="mt-2 mb-0 text-sm leading-relaxed text-ui-muted"
                >
                  Word {selection.position} ·{' '}
                  {describeWordAvailability(
                    selectedWord.availability,
                    'binary',
                  )}
                </p>
              )}
            </section>
          )
        })}
      </div>
    </main>
  )
}
