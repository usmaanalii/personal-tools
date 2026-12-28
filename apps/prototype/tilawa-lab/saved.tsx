import { useEffect, useState, type ReactNode } from 'react'
import type { SavedTake } from './takes'

export function Saved({
  take,
  again,
  recordings,
  review,
  children,
  busy,
}: {
  readonly children: ReactNode
  readonly busy: string
  readonly take: SavedTake
  readonly again: () => void
  readonly recordings: () => void
  readonly review: () => void
}) {
  const [src, setSrc] = useState('')

  useEffect(() => {
    const url = URL.createObjectURL(take.audio)
    setSrc(url)

    return () => URL.revokeObjectURL(url)
  }, [take.audio])

  return (
    <section className="absolute inset-x-0 bottom-0 grid max-h-full gap-3 overflow-auto rounded-t-3xl border-t border-ui-border bg-ui-surface p-4 text-center shadow-[0_-8px_32px_rgb(0_0_0/0.08)]">
      <h2 className="m-0 font-serif text-2xl">Recitation saved</h2>

      {/* biome-ignore lint/a11y/useMediaCaption: Playback of the reader's own local audio. */}
      <audio
        className="w-full"
        controls
        aria-label="Recitation playback"
        src={src || undefined}
      />

      {children}

      <button
        type="button"
        disabled={!!busy}
        onClick={again}
        className="border-0 bg-green-900 p-3 text-base text-white"
      >
        Recite again
      </button>

      <div className="flex justify-evenly">
        <button
          type="button"
          disabled={!!busy}
          onClick={review}
          className="border-0 bg-transparent text-base text-inherit underline"
        >
          Review
        </button>

        <button
          type="button"
          disabled={!!busy}
          onClick={recordings}
          className="border-0 bg-transparent text-base text-inherit underline"
        >
          View recordings
        </button>
      </div>
    </section>
  )
}
