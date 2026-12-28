import { useRef, useState } from 'react'
import {
  DialogRoot,
  DialogTrigger,
  DialogTitle,
  DialogContent,
  DialogClose,
} from '@scratch-pages/ui'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import {
  chapters,
  getAayahs,
  reference,
} from '../src/features/recitation/reference'

type Passage = {
  readonly verse: string
  readonly assisted: ReadonlySet<WordReference>
}

export function Aayah({
  verse,
  assisted,
  gaps,
}: Passage & { readonly gaps?: boolean }) {
  const [chapter, aayah] = verse.split(':')
  const surah = Number(chapter)
  const number = Number(aayah)
  const words = getAayahs(surah)[number - 1]?.[2]

  if (!words) throw new Error('Missing practice aayah')

  return (
    <p
      dir="rtl"
      lang="ar"
      className="mt-3 mb-0 font-serif text-3xl leading-loose"
    >
      {words.map((id, i) => {
        const text = reference.dict[id]?.[0]
        const word = verse === '37:130' && i === 3 ? 3 : i + 1
        const ref: WordReference = `${surah}:${number}:${word}`
        const key = `${ref}-${id}`

        if (!text) throw new Error('Missing practice word')
        if (!assisted.has(ref)) return <span key={key}>{text} </span>
        if (gaps)
          return (
            <span key={key}>
              <span
                role="img"
                lang="en"
                aria-label="Hidden word"
                className="inline-block w-14 border-b-2 border-amber-700"
              />{' '}
            </span>
          )

        return (
          <span key={key}>
            <mark className="rounded bg-amber-100 text-stone-950">
              {text}
            </mark>{' '}
          </span>
        )
      })}
    </p>
  )
}

const rounds = [
  '1 of 3 · Read aloud',
  '2 of 3 · Fill the gaps',
  '3 of 3 · Recite from memory',
]

export function Practice({
  label,
  onPractice,
  ...passage
}: Passage & {
  readonly label: string
  readonly onPractice?: (open: boolean) => void
}) {
  const [chapter, number] = passage.verse.split(':')
  const [round, setRound] = useState(0)
  const [shown, setShown] = useState(false)
  const reveal = useRef<HTMLButtonElement>(null)

  return (
    <DialogRoot
      onOpenChange={(open) => {
        onPractice?.(open)

        if (!open) return

        setRound(0)
        setShown(false)
      }}
    >
      <DialogTrigger
        aria-label={`Practise ${label}`}
        className="min-h-11 rounded-lg border border-green-900 bg-transparent px-3 text-base text-green-950"
      >
        Practise
      </DialogTrigger>

      <DialogContent className="grid gap-4 p-5 max-sm:!top-auto max-sm:!w-full max-sm:!rounded-b-none max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:text-base">
        <DialogTitle className="m-0 font-ui-heading text-2xl">
          {chapters[Number(chapter) - 1]} · Aayah {number}
        </DialogTitle>

        {onPractice && (
          <span className="text-sm">Microphone muted · Hints paused</span>
        )}

        <div role="status" className="font-medium text-green-900">
          {rounds[round]}
        </div>

        <div
          key={round}
          className="max-h-[40dvh] overflow-auto pb-3 text-center"
        >
          {round === 2 && !shown ? (
            <p>Recite the whole aayah, then check your recall.</p>
          ) : (
            <Aayah {...passage} gaps={round === 1 && !shown} />
          )}
        </div>

        {round > 0 && (
          <button
            ref={reveal}
            type="button"
            className="border border-ui-border bg-transparent text-green-950"
            onClick={() => setShown(!shown)}
          >
            {shown ? 'Hide aayah' : 'Show aayah'}
          </button>
        )}

        {round < 2 && (
          <button
            type="button"
            className="border-0 bg-green-900 text-white"
            onClick={() => {
              reveal.current?.focus()
              setShown(false)
              setRound(round + 1)
            }}
          >
            Next repetition
          </button>
        )}

        <DialogClose className="border-0 bg-transparent text-green-950">
          {onPractice ? 'Resume recitation' : 'Back to review'}
        </DialogClose>
      </DialogContent>
    </DialogRoot>
  )
}
