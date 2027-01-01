import {
  type RefObject,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import type { Tilawa } from '@tilawa/core'
import { prepareMicrophone } from '@tilawa/core/web'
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

function followWord(element: HTMLElement | null) {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

export function Aayah({
  verse,
  assisted,
  round = 0,
  current = 0,
}: Passage & { readonly round?: number; readonly current?: number }) {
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
        const marked = assisted.has(ref)
        const active = current === word
        const underline =
          'aria-current:shadow-[inset_0_-2px_var(--color-green-700)]'

        if (word > current && (round === 2 || (round === 1 && marked)))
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

        const Word = marked ? 'mark' : 'span'

        return (
          <span key={key}>
            <Word
              ref={active ? followWord : undefined}
              aria-current={active || undefined}
              className={
                marked
                  ? `rounded bg-amber-100 text-stone-950 ${underline}`
                  : underline
              }
            >
              {text}
            </Word>{' '}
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

const firstRound = { round: 0, current: 0, shown: false, complete: false }

function preparePractice(stream: MediaStream) {
  const context = new AudioContext()
  void context.resume().catch(() => {})
  const copy = stream.clone()

  return {
    context,
    stream: Promise.resolve(copy),
    release() {
      copy.getTracks().forEach((track) => {
        track.stop()
      })
      void context.close().catch(() => {})
    },
  }
}

export function Practice({
  children,
  confirmation,
  autoStart,
  label,
  engine,
  microphone,
  onPractice,
  ...passage
}: Passage & {
  readonly label: string
  readonly children?: ReactNode
  readonly confirmation?: ReactNode
  readonly autoStart?: boolean
  readonly engine?: Tilawa | undefined
  readonly microphone?: RefObject<MediaStream | null>
  readonly onPractice?: (open: boolean) => void
}) {
  const [chapter, number] = passage.verse.split(':')
  const [open, setOpen] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [{ round, current, shown, complete }, setProgress] =
    useState(firstRound)
  const stop = useRef(() => {})
  const reveal = useRef<HTMLButtonElement>(null)

  useEffect(() => () => stop.current(), [])

  function changeOpen(next: boolean) {
    stop.current()
    setOpen(next)

    if (!next) return onPractice?.(false)

    setProgress(firstRound)
    setUnavailable(false)
    if (!engine) return

    const stream = microphone?.current
    try {
      const prepared = stream ? preparePractice(stream) : prepareMicrophone()
      stop.current = () => prepared.release()
      listen(engine, prepared)
    } catch {
      stop.current()
      setUnavailable(true)
    }

    onPractice?.(true)
  }

  function listen(
    engine: Tilawa,
    prepared: ReturnType<typeof prepareMicrophone>,
  ) {
    const surah = Number(chapter)
    const ayah = Number(number)
    const length = getAayahs(surah)[ayah - 1]?.[2].length
    const session = engine.startMemorization({
      surah,
      fromAyah: ayah,
      toAyah: ayah,
    })
    const unsubscribe = session.subscribe((event) => {
      if (stop.current !== dispose) return
      if (event.type !== 'position' || event.state !== 'locked' || event.hold)
        return

      const match = event.observed[0]
      if (!match || match.word.surah !== surah || match.word.ayah !== ayah)
        return

      const word = match.word.word
      setProgress((previous) => {
        if (previous.complete) return previous
        if (
          word > previous.current + 1 &&
          (match.span.start.word !== 1 || word === length)
        )
          return previous
        return { ...previous, current: word, complete: word === length }
      })
    })

    function dispose() {
      stop.current = () => {}
      unsubscribe()
      session.dispose()
      prepared.release()
    }

    function onError() {
      if (stop.current !== dispose) return

      dispose()
      setUnavailable(true)
    }

    stop.current = dispose
    void engine.listen(session, { prepared, onError }).catch(onError)
  }

  const finishRound = useEffectEvent(() => {
    if (round === rounds.length - 1) return changeOpen(false)

    setProgress({ ...firstRound, round: round + 1 })
  })

  const startPractice = useEffectEvent(() => changeOpen(true))

  useEffect(() => {
    if (!autoStart || open) return

    const timer = window.setTimeout(() => startPractice(), 900)

    return () => window.clearTimeout(timer)
  }, [autoStart, open])

  useEffect(() => {
    if (!open || !complete) return

    const timer = window.setTimeout(() => finishRound(), 900)

    return () => window.clearTimeout(timer)
  }, [complete, open])

  return (
    <DialogRoot open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        aria-label={`Practise ${label}`}
        className={
          children
            ? 'pointer-events-auto relative min-h-0! border-0 bg-transparent p-0 [font:inherit]! before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2'
            : 'min-h-11 rounded-lg border border-green-900 bg-transparent px-3 text-base text-green-950'
        }
      >
        {children ?? 'Practise'}
      </DialogTrigger>

      <DialogContent className="grid gap-4 p-5 max-sm:!top-auto max-sm:!w-full max-sm:!rounded-b-none max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] [&_button]:min-h-11 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:text-base">
        <DialogTitle className="m-0 font-ui-heading text-2xl">
          {chapters[Number(chapter) - 1]} · Aayah {number}
        </DialogTitle>

        {confirmation}

        {unavailable && (
          <p role="alert">
            Voice tracking unavailable. Use Next repetition to continue
            manually.
          </p>
        )}

        {engine && !unavailable && (
          <span className="text-sm">
            {onPractice ? 'Listening · Hints paused' : 'Listening'}
          </span>
        )}

        <div role="status" className="font-medium text-green-900">
          {complete && round === rounds.length - 1
            ? 'Practice complete'
            : rounds[round]}
        </div>

        <div
          key={round}
          className="max-h-[40dvh] overflow-auto pb-3 text-center"
        >
          {round === 2 && !shown && !current ? (
            <p>Recite the whole aayah, then check your recall.</p>
          ) : (
            <Aayah {...passage} current={current} round={shown ? 0 : round} />
          )}
        </div>

        {round > 0 && (
          <button
            ref={reveal}
            type="button"
            className="border border-ui-border bg-transparent text-green-950"
            onClick={() =>
              setProgress((previous) => ({
                ...previous,
                shown: !previous.shown,
              }))
            }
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
              setProgress({ ...firstRound, round: round + 1 })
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
