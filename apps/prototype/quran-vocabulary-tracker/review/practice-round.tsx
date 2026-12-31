import { Button } from '@scratch-pages/ui'
import { type ReactNode, useState } from 'react'
import { ChoiceAnswers } from './choice-answers'
import { getAayahReference } from '@prototype/src/features/study/study-mushaf-location'
import type { Word } from './practice-words'
import { type Attempt, useReviewRound } from './use-review-round'
import { SaveButton } from '../save-button'
import { getMeaningChoices, orderChoices } from './meaning-choices'
import { focusTitle } from './focus-title'

export function Results({
  attempts,
  title,
}: {
  readonly attempts: readonly Pick<Attempt<Word>, 'rating' | 'hinted'>[]
  readonly title: string
}) {
  const recognised = attempts.filter((item) => item.rating === 'recognised')

  return (
    <section aria-label={title} className="my-6 border-y border-ui-border py-4">
      <h3 className="mt-0">{title}</h3>

      <div className="flex flex-wrap justify-center gap-4 text-sm">
        <span>
          {attempts.filter((item) => item.rating === 'remembered').length}{' '}
          remembered
        </span>

        {recognised.length > 0 && <span>{recognised.length} recognised</span>}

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
      choices={renderPassage ? undefined : { advance: rate }}
    />
  )
}

type RateChoice = (rating: 'recognised' | 'missed', hinted: boolean) => void

type Prompt =
  | { readonly stage: 'recall' | 'revealed' }
  | {
      readonly stage: 'choices'
      readonly answer: string
      readonly choices: readonly string[]
      readonly selected?: string | null
    }

export function Card({
  locked = false,
  saving,
  word,
  aayah,
  position,
  total,
  rate,
  choices: choiceActions,
  passage,
}: {
  readonly passage: ReactNode
  readonly locked?: boolean
  readonly saving?: Attempt<Word>['rating'] | undefined
  readonly word: Word
  readonly aayah: readonly Word[]
  readonly position: number
  readonly total: number
  readonly rate: (
    rating: Exclude<Attempt<Word>['rating'], 'recognised'>,
    hinted: boolean,
  ) => void
  readonly choices?:
    | { readonly select?: RateChoice; readonly advance: RateChoice }
    | undefined
}) {
  const [prompt, setPrompt] = useState<Prompt>({ stage: 'recall' })
  const [hinted, setHinted] = useState(false)
  const revealed = prompt.stage === 'revealed'
  const choices = prompt.stage === 'choices'
  const answered = choices && prompt.selected !== undefined
  const answer = word.meaning
  const options = choiceActions && getMeaningChoices(answer)
  const [surah, verse, number] = word.ref.split(':')
  const question = (
    <p
      tabIndex={-1}
      ref={choices ? focusTitle : undefined}
      className="m-0 text-center text-lg font-semibold"
    >
      {choices ? 'Which meaning fits here?' : 'What does this word mean?'}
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

        {!answered && (
          <SaveButton
            busy={saving === 'skipped'}
            variant="ghost"
            size="compact"
            disabled={locked}
            onClick={() => rate('skipped', hinted)}
          >
            Skip
          </SaveButton>
        )}
      </div>

      <progress
        aria-label="Round progress"
        value={position}
        max={total}
        className="h-1 w-full shrink-0 accent-ui-primary"
      />

      <div
        className={
          passage ? 'flex flex-1 flex-col text-center' : 'my-auto text-center'
        }
      >
        {!revealed && !passage && !answered && question}

        {passage ? (
          passage
        ) : (
          <>
            <p
              lang="ar"
              dir="rtl"
              className={
                choices
                  ? 'my-4 font-serif text-6xl leading-relaxed [@media(max-height:40rem)]:my-1 [@media(max-height:40rem)]:text-5xl'
                  : 'mt-6 mb-3 font-serif text-6xl leading-relaxed'
              }
            >
              {word.text}
            </p>

            {!choices && (
              <p className="mt-0 mb-6 text-sm font-semibold text-ui-muted">
                Surah {surah}, aayah {verse} · Word {number}
              </p>
            )}
          </>
        )}

        {revealed && (
          <h2 ref={focusTitle} tabIndex={-1} className="m-0 text-center">
            {word.meaning}
          </h2>
        )}

        {!passage && !revealed && !hinted && !answered && (
          <Button
            disabled={locked}
            variant="outline"
            icon="read"
            onClick={() => setHinted(true)}
          >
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

      {choices && choiceActions && (
        <ChoiceAnswers
          busy={!!saving}
          locked={locked}
          answer={prompt.answer}
          choices={prompt.choices}
          selected={prompt.selected}
          onSelect={(selected) => {
            setPrompt({ ...prompt, selected })
            choiceActions.select?.(
              selected === prompt.answer ? 'recognised' : 'missed',
              hinted,
            )
          }}
          onContinue={(correct) =>
            choiceActions.advance(correct ? 'recognised' : 'missed', hinted)
          }
          continueLabel={position === total ? 'See results' : 'Next word'}
        />
      )}

      {revealed && (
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
      )}

      {prompt.stage === 'recall' && (
        <>
          {passage && question}

          {answer && options && (
            <Button
              disabled={locked}
              variant="outline"
              onClick={() =>
                setPrompt({
                  stage: 'choices',
                  answer,
                  choices: orderChoices(options, Math.random()),
                })
              }
            >
              Show choices
            </Button>
          )}

          <Button
            disabled={locked}
            onClick={() => setPrompt({ stage: 'revealed' })}
          >
            Reveal meaning
          </Button>
        </>
      )}
    </>
  )
}
