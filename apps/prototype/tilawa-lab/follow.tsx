import type { MemorizationPassage, PositionEvent, WordRef } from '@tilawa/core'
import { getAayahs, getPassageLabel, reference } from './reference'

function getPosition(
  passage: MemorizationPassage,
  event: PositionEvent | undefined,
) {
  const word = event?.observed[0]?.word

  if (!word || event?.state !== 'locked') return undefined
  if (
    word.surah !== passage.surah ||
    word.ayah < passage.fromAyah ||
    word.ayah > passage.toAyah
  )
    return undefined

  return word
}

function getStatus(
  word: WordRef | undefined,
  event: PositionEvent | undefined,
) {
  if (word) return `Following ${word.surah}:${word.ayah}`
  if (event?.state === 'lost' || event?.state === 'ambiguous')
    return 'Finding your place again…'
  if (event?.state === 'locked') return 'Outside the selected passage'

  return 'Listening for your place…'
}

function revealWord(word: HTMLSpanElement | null) {
  word?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

export function Follow({
  passage,
  event,
}: {
  readonly passage: MemorizationPassage
  readonly event: PositionEvent | undefined
}) {
  const current = getPosition(passage, event)
  const verses = getAayahs(passage.surah).slice(
    passage.fromAyah - 1,
    passage.toAyah,
  )

  return (
    <div className="grid gap-2">
      <h1 className="m-0 font-serif text-2xl">{getPassageLabel(passage)}</h1>

      <p role="status" className="m-0 text-sm">
        {getStatus(current, event)}
      </p>

      <section
        aria-label="Live passage"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll long passages independently of the recording controls.
        tabIndex={0}
        className="max-h-[44dvh] overflow-y-auto rounded-lg border-y border-stone-300"
      >
        {verses.map(([surah, ayah, words]) => (
          <div
            key={ayah}
            className="flex items-center gap-3 border-b border-stone-200 py-2"
          >
            <small className="tabular-nums">
              {surah}:{ayah}
            </small>

            <div
              lang="ar"
              dir="rtl"
              className="grow font-serif text-3xl leading-loose"
            >
              {words.map((id, index) => {
                const word = index + 1
                const following =
                  current?.ayah === ayah && current.word === word

                return (
                  <span
                    key={word}
                    aria-current={following || undefined}
                    ref={following ? revealWord : undefined}
                    className="scroll-my-12 rounded-md px-1 aria-current:bg-green-900 aria-current:text-white aria-current:underline aria-current:underline-offset-8"
                  >
                    {reference.dict[id]?.[0]}{' '}
                  </span>
                )
              })}
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
