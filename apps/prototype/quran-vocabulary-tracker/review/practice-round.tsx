import { Button } from '@scratch-pages/ui'
import { type ReactNode, useState } from 'react'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import type { Word } from './practice-words'
import { type Attempt, useReviewRound } from './use-review-round'
import { SaveButton } from '../save-button'

function focusTitle(element: HTMLElement | null) {
  element?.focus()
}

export function Results({
  attempts,
  title,
}: {
  readonly attempts: readonly Pick<Attempt<Word>, 'rating' | 'hinted'>[]
  readonly title: string
}) {
  return (
    <section aria-label={title} className="my-6 border-y border-ui-border py-4">
      <h3 className="mt-0">{title}</h3>

      <div className="flex flex-wrap justify-center gap-4 text-sm">
        <span>
          {attempts.filter((item) => item.rating === 'remembered').length}{' '}
          remembered
        </span>

        <span>
          {attempts.filter((item) => item.rating === 'missed').length} missed
        </span>

        <span>
          {attempts.filter((item) => item.rating === 'skipped').length} skipped
        </span>
      </div>

      <p className="mb-0 text-sm text-ui-muted">
        Hints used: {attempts.filter((item) => item.hinted).length}
      </p>
    </section>
  )
}

export function PracticeRound({
  selection,
  words,
  renderPassage,
  onFinish,
}: {
  readonly onFinish: () => void
  readonly renderPassage: ((word: Word) => ReactNode) | undefined
  readonly selection: readonly Word[]
  readonly words: readonly Word[]
}) {
  const { current, attempts, rate, first, total, retry } =
    useReviewRound(selection)

  if (!current)
    return (
      <section className="my-auto text-center">
        <h2 tabIndex={-1} ref={focusTitle}>
          Round complete
        </h2>

        <Results title="First attempt" attempts={first ?? attempts} />

        {first && <Results title="Latest retry" attempts={attempts} />}

        <div className="grid gap-3">
          {retry && (
            <Button icon="retry" onClick={retry}>
              Retry missed words
            </Button>
          )}

          <Button
            icon="read"
            variant={retry ? 'outline' : 'primary'}
            onClick={onFinish}
          >
            Back to reading
          </Button>
        </div>
      </section>
    )

  const aayah = words.filter(
    (word) => getAayahReference(word.ref) === getAayahReference(current.ref),
  )

  return (
    <Card
      key={current.ref}
      word={current}
      passage={renderPassage?.(current)}
      aayah={aayah}
      position={attempts.length + 1}
      total={total}
      rate={rate}
    />
  )
}

export function Card({
  locked = false,
  saving,
  word,
  aayah,
  position,
  total,
  rate,
  passage,
}: {
  readonly passage: ReactNode
  readonly locked?: boolean
  readonly saving?: Attempt<Word>['rating'] | undefined
  readonly word: Word
  readonly aayah: readonly Word[]
  readonly position: number
  readonly total: number
  readonly rate: ReturnType<typeof useReviewRound<Word>>['rate']
}) {
  const [revealed, setRevealed] = useState(false)
  const [hinted, setHinted] = useState(false)
  const [surah, verse, number] = word.ref.split(':')
  const question = (
    <p className="m-0 text-center text-lg font-semibold">
      What does this word mean?
    </p>
  )

  return (
    <>
      <div className="flex items-center justify-between">
        <h2 ref={focusTitle} tabIndex={-1} className="m-0 text-base">
          Word {position} of {total}
          {passage && (
            <span className="sr-only" dir="rtl" lang="ar">
              {word.text}
            </span>
          )}
        </h2>

        <SaveButton
          busy={saving === 'skipped'}
          variant="ghost"
          size="compact"
          disabled={locked}
          onClick={() => rate('skipped', hinted)}
        >
          Skip
        </SaveButton>
      </div>

      <progress
        aria-label="Round progress"
        value={position}
        max={total}
        className="h-1 w-full accent-ui-primary"
      />

      <div className="my-auto text-center">
        {!revealed && !passage && question}

        {passage ? (
          <>
            <p className="text-sm font-semibold text-ui-muted">
              {getAayahReference(word.ref)} · Word {number}
            </p>

            {passage}
          </>
        ) : (
          <>
            <p
              lang="ar"
              dir="rtl"
              className="mt-6 mb-3 font-serif text-6xl leading-relaxed"
            >
              {word.text}
            </p>

            <p className="mt-0 mb-6 text-sm font-semibold text-ui-muted">
              Surah {surah}, aayah {verse} · Word {number}
            </p>
          </>
        )}

        {revealed && (
          <h2 ref={focusTitle} tabIndex={-1} className="m-0 text-center">
            {word.meaning}
          </h2>
        )}

        {!passage && !revealed && !hinted && (
          <Button variant="outline" icon="read" onClick={() => setHinted(true)}>
            Show the aayah
          </Button>
        )}

        {hinted && (
          <p
            tabIndex={-1}
            ref={focusTitle}
            lang="ar"
            dir="rtl"
            className="border-y border-ui-border py-3 font-serif text-2xl leading-loose"
          >
            {aayah.map((token) => (
              <span key={token.ref}>
                {token.ref === word.ref ? (
                  <mark className="rounded-sm bg-[#d9ed9e] text-[#152821]">
                    {token.text}
                  </mark>
                ) : (
                  token.text
                )}{' '}
              </span>
            ))}
          </p>
        )}
      </div>

      {revealed ? (
        <div className="grid grid-cols-1 gap-2 min-[23rem]:grid-cols-2">
          <SaveButton
            busy={saving === 'missed'}
            disabled={locked}
            variant="outline"
            onClick={() => rate('missed', hinted)}
          >
            Review again
          </SaveButton>

          <SaveButton
            busy={saving === 'remembered'}
            disabled={locked}
            icon="check"
            onClick={() => rate('remembered', hinted)}
          >
            I remembered
          </SaveButton>
        </div>
      ) : (
        <>
          {passage && question}

          <Button disabled={locked} onClick={() => setRevealed(true)}>
            Reveal meaning
          </Button>
        </>
      )}
    </>
  )
}
