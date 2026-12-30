import {
  Button,
  Input,
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogClose,
  IconButton,
} from '@scratch-pages/ui'
import { chapters as chapterNames } from '../src/features/mushaf/surah-names'
import { ReferenceButton } from './reference-button'
import { useReadingEdition } from '../src/app/reading-settings'
import { canRestoreFormFocus } from '../src/components/form-focus'
import { useLayoutEffect, useState, useRef, type FormEvent } from 'react'
import { getChapters } from '../src/features/quran/quran-api'
import { z } from 'zod'
import { arabicFontClassName } from '../src/features/quran/arabic-presentation'
import { loadComparisonText } from './study-comparison-text'
import {
  formatPassage,
  parseStudyPassage,
  passageSchema,
} from '@prototype/src/features/study/study-passages'

const resultSchema = z.enum(['Try again', 'Recalled'])
const transitionsSchema = z.array(
  z.object({
    passage: passageSchema.refine(({ start, end }) => end === start + 1),
    result: resultSchema.optional(),
  }),
)
type Transition = z.infer<typeof transitionsSchema>[number]
type TransitionCue = {
  readonly item: Transition
  readonly cue: string
  readonly opening: string
  readonly trigger: HTMLButtonElement
}

function readTransitions(key: string) {
  return transitionsSchema.parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
}

function focusReviewButton(button: HTMLButtonElement | null) {
  button?.focus()
}

export function StudyTransitions({
  accountId,
  questionId,
  adding,
  onToggle,
}: {
  readonly adding: boolean
  readonly onToggle: () => void
  readonly accountId: string
  readonly questionId: string
}) {
  const key = `study-transitions:${accountId}:${questionId}`
  const edition = useReadingEdition()
  const [items, setItems] = useState(() => {
    try {
      return readTransitions(key)
    } catch {
      return null
    }
  })
  const [review, setReview] = useState<TransitionCue>()
  const [error, setError] = useState('')
  const [duplicate, setDuplicate] = useState(false)
  const focusReview = useRef<string | null>(null)
  const startInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  useLayoutEffect(() => {
    if (adding) startInput.current?.focus()
  }, [adding])

  function save(item: Transition) {
    try {
      const current = readTransitions(key)
      const reference = formatPassage(item.passage)
      const savedIndex = current.findIndex(
        ({ passage }) => formatPassage(passage) === reference,
      )

      if (!item.result && savedIndex !== -1) {
        setItems(current)
        setError('')
        setDuplicate(true)

        return true
      }

      const updated =
        savedIndex === -1
          ? [item, ...current]
          : [
              ...current.slice(0, savedIndex),
              item,
              ...current.slice(savedIndex + 1),
            ]

      localStorage.setItem(key, JSON.stringify(updated))
      setItems(updated)
      setError('')

      return true
    } catch {
      setError('Could not save. Check browser storage and try again.')

      return false
    }
  }

  async function addTransition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (busy) return

    setDuplicate(false)
    const form = event.currentTarget
    const data = new FormData(form)
    const start = parseStudyPassage(String(data.get('start')))

    if (!start || start.start !== start.end) {
      setError('Enter one preceding aayah, such as 19:65.')
      startInput.current?.focus()
      return
    }

    setBusy(true)
    const chapters = await getChapters(new AbortController().signal).catch(
      () => undefined,
    )
    setBusy(false)

    if (!form.isConnected) return
    if (!chapters) {
      setError('Could not check the Surah. Try again.')
      return
    }

    const chapter = chapters.find(({ id }) => id === start.surah)
    const restoreFocus = canRestoreFormFocus(form)
    const invalidInput = restoreFocus ? startInput.current : null

    if (!chapter || start.start > chapter.verses) {
      setError('Enter a valid aayah in this Surah.')

      invalidInput?.focus()

      return
    }

    if (start.start === chapter.verses) {
      setError('This is the final aayah of the Surah. Choose an earlier aayah.')

      invalidInput?.focus()

      return
    }

    const passage = { ...start, end: start.start + 1 }

    if (!save({ passage })) return

    if (restoreFocus) focusReview.current = formatPassage(passage)

    onToggle()
  }

  async function startReview(item: Transition, trigger: HTMLButtonElement) {
    if (busy) return

    setDuplicate(false)
    const { surah, start, end } = item.passage
    setBusy(true)
    setError('')
    const texts = await loadComparisonText(
      { surah, start, end: start },
      { surah, start: end, end },
      new AbortController().signal,
      edition,
    ).catch(() => undefined)
    setBusy(false)
    const cue = texts?.[0].aayahs[0]?.words
      .slice(-4)
      .map((word) => word.text)
      .join(' ')
    const opening = texts?.[1].aayahs[0]?.words
      .slice(0, 3)
      .map((word) => word.text)
      .join(' ')

    if (!cue || !opening) {
      setError('Transition text unavailable. Choose Review to try again.')
      return
    }

    setReview({ item, cue, opening, trigger })
  }

  return (
    <section className="mt-4 min-w-0 border-t border-ui-border pt-4 wrap-anywhere">
      {!items && (
        <p role="alert">Could not read transitions in this browser.</p>
      )}

      {items && (
        <div className="grid min-w-0 gap-3">
          {duplicate && (
            <p role="status" aria-label="Transition saved">
              Already saved. Choose Review to practise.
            </p>
          )}

          {items.length > 0 && !adding && (
            <>
              <h3
                id="saved-transitions"
                className="my-0 font-ui-heading text-lg font-semibold text-ui-primary"
              >
                Saved transitions
              </h3>

              <div className="flex items-start gap-2 border-b border-ui-border py-1">
                {items.length > 1 && (
                  <span className="inline-flex min-h-11 items-center text-sm text-ui-muted">
                    Review
                  </span>
                )}

                <ul
                  aria-labelledby="saved-transitions"
                  className="m-0 flex min-w-0 flex-1 list-none flex-wrap items-start gap-2 p-0"
                >
                  {items.map((item) => {
                    const reference = formatPassage(item.passage)

                    return (
                      <li
                        key={reference}
                        className="flex flex-wrap items-center justify-between gap-x-2 only:flex-1"
                      >
                        <ReferenceButton
                          ref={(button) => {
                            if (!button || focusReview.current !== reference)
                              return

                            focusReview.current = null
                            button.focus()
                          }}
                          aria-disabled={busy}
                          aria-label={`Review ${reference}`}
                          onClick={(event) =>
                            void startReview(item, event.currentTarget)
                          }
                        >
                          {items.length === 1 && <span>Review</span>}{' '}
                          <bdi>{reference}</bdi>
                        </ReferenceButton>

                        {item.result && (
                          <span className="text-sm text-ui-muted">
                            Last result: {item.result}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            </>
          )}

          {busy && !adding && <p role="status">Loading transition…</p>}

          <Button
            size="compact"
            className="justify-self-start text-ui-primary!"
            variant="ghost"
            icon={adding ? 'close' : 'add'}
            disabled={busy}
            aria-expanded={adding}
            onClick={() => {
              setError('')
              onToggle()
            }}
          >
            {adding ? 'Cancel' : 'Add transition'}
          </Button>

          {adding && (
            <form className="grid min-w-0 gap-2" onSubmit={addTransition}>
              <label htmlFor="transition-start">Preceding aayah</label>

              <Input
                ref={startInput}
                readOnly={busy}
                aria-describedby={error ? 'transition-error' : undefined}
                id="transition-start"
                name="start"
                placeholder="19:65"
                required
              />

              <Button disabled={busy} type="submit">
                Save transition
              </Button>
            </form>
          )}
        </div>
      )}

      {review && (
        <TransitionPractice
          review={review}
          error={error}
          onRate={(result) => save({ ...review.item, result })}
          onBack={() => {
            setReview(undefined)
            setError('')
          }}
        />
      )}

      {error && !review && (
        <p id="transition-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function TransitionPractice({
  review,
  error,
  onRate,
  onBack,
}: {
  readonly review: TransitionCue
  readonly error: string
  readonly onRate: (result: z.infer<typeof resultSchema>) => boolean
  readonly onBack: () => void
}) {
  const {
    item: { passage },
    trigger,
  } = review
  const reveal = useRef<HTMLButtonElement>(null)
  const [stage, setStage] = useState<
    'cue' | 'revealed' | z.infer<typeof resultSchema>
  >('cue')
  const rated = stage !== 'cue' && stage !== 'revealed'

  return (
    <DialogRoot open onOpenChange={onBack}>
      <DialogContent
        overlayClassName="bg-ui-background!"
        className="grid min-h-[min(42rem,90dvh)] grid-rows-[auto_1fr_auto] gap-5 border-0! p-4 shadow-none! [&_p]:my-0"
        onOpenAutoFocus={(event) => {
          event.preventDefault()

          if (
            document.activeElement === document.body ||
            document.activeElement === trigger
          )
            reveal.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.focus({ preventScroll: true })
        }}
      >
        <div className="flex items-start gap-2 text-ui-primary">
          <DialogClose asChild>
            <IconButton
              label="Back"
              icon="back"
              ref={rated ? focusReviewButton : undefined}
            />
          </DialogClose>

          <div className="min-w-0">
            <DialogTitle className="mt-2 mb-1 font-ui-heading text-xl font-semibold">
              Practise transition
            </DialogTitle>

            <p>
              {chapterNames[passage.surah - 1]} · {formatPassage(passage)}
            </p>
          </div>
        </div>

        <div>
          <div
            id="transition-cue"
            className="grid gap-3 border-b border-ui-border pb-6"
          >
            <p className="font-ui-heading text-ui-primary">
              End of {passage.start}
            </p>

            <p
              lang="ar"
              dir="rtl"
              className={`${arabicFontClassName} wrap-anywhere text-3xl leading-loose`}
            >
              {review.cue}
            </p>

            <p>Recite the opening of the next aayah.</p>
          </div>

          {stage !== 'cue' && (
            <div className="grid gap-3 pt-6" id="transition-opening">
              <p className="font-ui-heading text-ui-primary">
                Opening of {passage.end}
              </p>

              <p
                lang="ar"
                dir="rtl"
                className={`${arabicFontClassName} wrap-anywhere text-3xl leading-loose underline decoration-orange-400 decoration-2 underline-offset-8`}
              >
                {review.opening}
              </p>
            </div>
          )}

          {error && <p role="alert">{error}</p>}
        </div>

        {stage === 'cue' && (
          <Button
            icon="read"
            ref={reveal}
            aria-describedby="transition-cue"
            onClick={() => setStage('revealed')}
          >
            Reveal next opening
          </Button>
        )}

        {stage === 'revealed' && (
          <div className="flex flex-wrap justify-between gap-2">
            {resultSchema.options.map((result) => (
              <Button
                size="compact"
                ref={result === 'Recalled' ? focusReviewButton : undefined}
                key={result}
                aria-describedby="transition-opening"
                variant={result === 'Recalled' ? 'primary' : 'ghost'}
                icon={result === 'Recalled' ? 'check' : 'reset'}
                onClick={() => {
                  if (onRate(result)) setStage(result)
                }}
              >
                {result}
              </Button>
            ))}
          </div>
        )}

        {rated && <p role="status">Saved · {stage}</p>}
      </DialogContent>
    </DialogRoot>
  )
}
