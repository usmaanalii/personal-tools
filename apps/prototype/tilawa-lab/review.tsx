import { useEffect, useRef, useState } from 'react'
import { Icon } from '@scratch-pages/ui'
import { getAayahs, getPassageLabel, reference } from './reference'
import { getDuration, type SavedTake, type ReviewEdit } from './takes'

export function Review({
  take,
  name,
  save,
}: {
  readonly take: SavedTake
  readonly name: string
  readonly save: (edit: ReviewEdit) => void
}) {
  const [marking, setMarking] = useState(false)
  const markButton = useRef<HTMLButtonElement>(null)
  const missedAt = useRef<HTMLSelectElement>(null)
  const restoreFocus = useRef(false)

  useEffect(() => {
    if (marking) {
      restoreFocus.current = true
      missedAt.current?.focus()
      return
    }

    if (restoreFocus.current) markButton.current?.focus()
  }, [marking])
  const [verse, setVerse] = useState('')
  const player = useRef<HTMLAudioElement>(null)
  const [playbackError, setPlaybackError] = useState(false)
  const [src, setSrc] = useState('')

  useEffect(() => {
    const url = URL.createObjectURL(take.audio)
    setSrc(url)

    return () => URL.revokeObjectURL(url)
  }, [take.audio])

  function replay(time: number) {
    const audio = player.current

    if (!audio) return

    audio.currentTime = Math.max(0, time / 1000 - 5)
    void audio.play().catch((reason) => {
      if (reason.name !== 'AbortError') setPlaybackError(true)
    })
  }

  return (
    <section>
      <h1 className="mt-5 font-serif text-3xl">
        {getPassageLabel(take.passage)}
      </h1>

      <p className="mt-1">
        {name} · {getDuration(take.duration)}
      </p>

      {take.verses.map(({ surah, ayah }) => (
        <div
          className="flex items-center gap-4 border-b border-stone-200 py-2"
          key={`${surah}:${ayah}`}
        >
          <small>
            {surah}:{ayah}
          </small>

          <div
            dir="rtl"
            lang="ar"
            className="grow font-serif text-3xl leading-loose"
          >
            {getAayahs(surah)[ayah - 1]?.[2].map((id, i) => {
              const word = i + 1
              const flagged = take.flags.some(
                ({ location }) =>
                  location.surah === surah &&
                  location.ayah === ayah &&
                  location.word === word,
              )

              return (
                <span
                  key={`${surah}:${ayah}:${word}`}
                  className={
                    flagged
                      ? 'underline decoration-amber-600 decoration-2 underline-offset-8'
                      : ''
                  }
                >
                  {reference.dict[id]?.[0]}{' '}
                </span>
              )
            })}
          </div>
        </div>
      ))}

      {!take.matched && <p>No passage recognised. Try a clearer recording.</p>}

      {take.matched && take.flags.length === 0 && (
        <p>No flags. Listen back for mistakes Tilawa may have missed.</p>
      )}

      {take.flags.map((flag) => (
        <div
          className="my-4 grid gap-2 rounded-xl bg-amber-100 p-4"
          key={flag.id}
        >
          <strong>
            {flag.errorClass === 'omitted_word'
              ? 'Possible omission'
              : `Possible ${flag.errorClass.replaceAll('_', ' ')}`}{' '}
            · {flag.location.surah}:{flag.location.ayah}
          </strong>

          <button
            className="flex items-center gap-2 border-0 bg-transparent text-left text-base text-green-950"
            type="button"
            onClick={() => replay(flag.timeMs)}
          >
            <Icon name="play" />
            Replay context
          </button>

          <div className="grid grid-cols-2 gap-2">
            {(['Agree', 'False alarm'] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={take.decisions[flag.id] === value}
                className="border border-green-900 bg-white aria-pressed:bg-green-900 aria-pressed:text-white"
                onClick={() =>
                  save((current) => ({
                    ...current,
                    decisions: { ...current.decisions, [flag.id]: value },
                  }))
                }
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      ))}

      {take.missed.map(({ verse, time, id }) => (
        <div key={id} className="my-2 flex flex-wrap items-center gap-2">
          <strong>Missed mistake · {verse}</strong>

          <button type="button" onClick={() => replay(time)}>
            Replay {getDuration(time / 1000)}
          </button>

          <button
            type="button"
            onClick={() =>
              save((current) => ({
                ...current,
                missed: current.missed.filter((item) => item.id !== id),
              }))
            }
          >
            Remove
          </button>
        </div>
      ))}

      {marking ? (
        <div className="grid gap-2">
          <label>
            Missed at
            <select
              ref={missedAt}
              className="ml-3 rounded-lg bg-white p-3"
              value={verse}
              onChange={(e) => setVerse(e.target.value)}
            >
              <option value="">Playback position</option>

              {take.verses.map(({ surah, ayah }) => (
                <option key={`${surah}:${ayah}`}>
                  {surah}:{ayah}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              const time = Math.round((player.current?.currentTime ?? 0) * 1000)

              save((current) => ({
                ...current,
                missed: [
                  ...current.missed,
                  {
                    id: crypto.randomUUID(),
                    verse: verse || getDuration(time / 1000),
                    time,
                  },
                ],
              }))
              setMarking(false)
            }}
          >
            Save missed mistake
          </button>

          <button type="button" onClick={() => setMarking(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          ref={markButton}
          className="w-full border border-green-900 bg-transparent text-green-950"
          type="button"
          onClick={() => {
            player.current?.pause()
            setMarking(true)
          }}
        >
          Mark missed mistake
        </button>
      )}

      <div className="my-4 rounded-xl bg-green-950 p-2">
        {/* biome-ignore lint/a11y/useMediaCaption: This is a local user recording. The Arabic above is the reference passage, not a verified transcript. */}
        <audio
          ref={player}
          aria-label="Recitation playback"
          className="block w-full"
          controls
          src={src || undefined}
        />

        {playbackError && (
          <p role="alert" className="text-white">
            Use the audio controls to start playback.
          </p>
        )}
      </div>

      <a href="https://tanzil.net" className="text-sm underline">
        Quran text · Tanzil Project (CC BY 3.0)
      </a>
    </section>
  )
}
