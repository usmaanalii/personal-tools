import { useEffect, useRef, useState } from 'react'
import { Icon } from '@scratch-pages/ui'
import { WordMarks } from './word-marks'
import { getAayahs, reference } from '../src/features/recitation/reference'
import { getRecordingLabel } from './takes'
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
  const [selected, setSelected] = useState<{
    readonly verse: string
    readonly word: number
    readonly text: string
  }>()
  const trigger = useRef<HTMLButtonElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  const [playbackError, setPlaybackError] = useState(false)
  const [src, setSrc] = useState('')

  function closeMarks() {
    setSelected(undefined)
    trigger.current?.focus()
  }

  function mark(verse: string, word?: number, detail?: string) {
    const audio = player.current
    audio?.pause()
    const time = Math.round((audio?.currentTime ?? 0) * 1000)
    const mistake = {
      id: crypto.randomUUID(),
      verse: verse || getDuration(time / 1000),
      time,
      ...(word && detail ? { word, detail } : {}),
    }

    save((current) => {
      const previous = current.missed.find(
        (item) =>
          item.verse === verse && item.word === word && item.detail === detail,
      )
      const missed = previous
        ? current.missed.filter((item) => item.id !== previous.id)
        : [...current.missed, mistake]

      return { ...current, missed }
    })
  }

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
      <h1 className="mt-5 font-serif text-3xl">{getRecordingLabel(take)}</h1>

      <p className="mt-1">
        {name} · {getDuration(take.duration)}
      </p>

      {take.verses.length > 0 && (
        <p className="text-sm">
          Tap a number to mark an aayah, or a word to mark a vowel. Repeat to
          undo.
        </p>
      )}

      {take.verses.map(({ surah, ayah }) => (
        <div
          className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 border-b border-stone-200 py-2"
          key={`${surah}:${ayah}`}
        >
          <button
            type="button"
            className="min-w-14 border border-green-900/30 bg-transparent text-green-950 aria-pressed:bg-amber-200 aria-pressed:underline"
            aria-label={`Mark aayah ${surah}:${ayah}`}
            aria-pressed={take.missed.some(
              (item) => item.verse === `${surah}:${ayah}` && !item.word,
            )}
            onClick={() => mark(`${surah}:${ayah}`)}
          >
            {surah}:{ayah}
          </button>

          <div
            dir="rtl"
            lang="ar"
            className="grow font-serif text-3xl leading-loose"
          >
            {getAayahs(surah)[ayah - 1]?.[2].map((id, i) => {
              const word = i + 1
              const verse = `${surah}:${ayah}`
              const text = reference.dict[id]?.[0]

              if (!text) throw new Error('Missing Tilawa reference word')

              const marked = take.missed.some(
                (item) => item.verse === verse && item.word === word,
              )
              const flagged = take.flags.some(
                ({ location }) =>
                  location.surah === surah &&
                  location.ayah === ayah &&
                  location.word === word,
              )

              return (
                <button
                  type="button"
                  key={`${surah}:${ayah}:${word}`}
                  aria-expanded={
                    selected?.verse === verse && selected.word === word
                  }
                  className={`min-w-11 border-0 px-1 font-serif text-3xl leading-loose text-green-950 hover:bg-green-100 aria-expanded:bg-green-100 ${marked ? 'bg-amber-200' : 'bg-transparent'} ${flagged ? 'underline decoration-amber-600 decoration-2 underline-offset-8' : ''}`}
                  onClick={(event) => {
                    player.current?.pause()
                    trigger.current = event.currentTarget
                    setSelected({ verse, word, text })
                  }}
                >
                  {text}
                </button>
              )
            })}
          </div>

          {selected?.verse === `${surah}:${ayah}` && (
            <WordMarks
              key={selected.word}
              text={selected.text}
              cancel={closeMarks}
              choose={(label) => {
                mark(
                  selected.verse,
                  selected.word,
                  `${selected.text} · ${label}`,
                )
                closeMarks()
              }}
            />
          )}
        </div>
      ))}

      {take.checked !== false && !take.matched && (
        <p>No passage recognised. Try a clearer recording.</p>
      )}

      {take.checked !== false && take.matched && take.flags.length === 0 && (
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

      {take.missed.map(({ verse, time, id, detail }) => (
        <div key={id} className="my-2 flex flex-wrap items-center gap-2">
          <strong>
            Missed mistake · {verse}
            {detail && ` · ${detail}`}
          </strong>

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

      {take.verses.length === 0 && (
        <button type="button" onClick={() => mark('')}>
          Mark at playback position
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
