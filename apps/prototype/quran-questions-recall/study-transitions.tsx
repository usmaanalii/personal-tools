import { Button, Input } from '@scratch-pages/ui'
import { ReferenceButton } from './reference-button'
import { useReadingEdition } from '../src/app/reading-settings'
import { canRestoreFormFocus } from '../src/components/form-focus'
import { useState, useRef, type FormEvent } from 'react'
import { getChapters } from '../src/features/quran/quran-api'
import { z } from 'zod'
import { arabicFontClassName } from '../src/features/quran/arabic-presentation'
import { loadComparisonText } from './study-comparison-text'
import {
  formatPassage,
  parseStudyPassage,
  passageSchema,
} from '@prototype/src/features/study/study-passages'

const resultSchema = z.enum(['Recalled', 'Try again'])
const transitionsSchema = z.array(
  z.object({
    passage: passageSchema.refine(({ start, end }) => end === start + 1),
    result: resultSchema.optional(),
  }),
)
type Transition = z.infer<typeof transitionsSchema>[number]

function readTransitions(key: string) {
  return transitionsSchema.parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
}

function focusReviewButton(button: HTMLButtonElement | null) {
  button?.focus()
}

export function StudyTransitions({
  accountId,
  questionId,
}: {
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
  const [review, setReview] = useState<{
    readonly item: Transition
    readonly cue: string
    readonly opening: string
    readonly stage: 'cue' | 'revealed' | 'rated'
  }>()
  const [error, setError] = useState('')
  const [duplicate, setDuplicate] = useState(false)
  const focusReview = useRef<string | null>(null)
  const startInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  function save(item: Transition) {
    try {
      const current = readTransitions(key)
      const reference = formatPassage(item.passage)
      const others = current.filter(
        ({ passage }) => formatPassage(passage) !== reference,
      )

      if (!item.result && others.length !== current.length) {
        setItems(current)
        setError('')
        setDuplicate(true)

        return true
      }

      const updated = [item, ...others]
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

    if (save({ passage }) && restoreFocus)
      focusReview.current = formatPassage(passage)
  }

  async function startReview(item: Transition) {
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
    const cue = texts?.[0].aayahs[0]?.words.map((word) => word.text).join(' ')
    const opening = texts?.[1].aayahs[0]?.words
      .slice(0, 3)
      .map((word) => word.text)
      .join(' ')

    if (!cue || !opening) {
      setError('Transition text unavailable. Choose Review to try again.')
      return
    }

    setReview({ item, cue, opening, stage: 'cue' })
  }

  return (
    <details className="min-w-0 wrap-anywhere">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-ui-primary">
        Practise transitions
      </summary>

      {!items && (
        <p role="alert">Could not read transitions in this browser.</p>
      )}

      {items && !review && (
        <div className="grid min-w-0 gap-3">
          {duplicate && (
            <p role="status" aria-label="Transition saved">
              Already saved. Choose Review to practise.
            </p>
          )}

          {items.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 text-sm text-ui-muted">
              <span>Review</span>

              {items.map(({ passage, result }) => {
                const reference = formatPassage(passage)

                return (
                  <div key={reference} className="flex flex-wrap items-center">
                    <ReferenceButton
                      ref={(button) => {
                        if (!button || focusReview.current !== reference) return

                        focusReview.current = null
                        button.focus()
                      }}
                      disabled={busy}
                      aria-label={`Review ${reference}`}
                      onClick={() => void startReview({ passage, result })}
                    >
                      <bdi>{reference}</bdi>
                    </ReferenceButton>

                    {result && <span>Last result: {result}</span>}
                  </div>
                )
              })}
            </div>
          )}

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
        </div>
      )}

      {review && (
        <div className="grid min-w-0 gap-3">
          <p
            lang="ar"
            dir="rtl"
            className={`${arabicFontClassName} wrap-anywhere text-xl leading-relaxed`}
          >
            {review.cue}
          </p>

          {review.stage === 'cue' && (
            <Button
              ref={(button) => {
                if (document.activeElement === document.body) button?.focus()
              }}
              onClick={() => setReview({ ...review, stage: 'revealed' })}
            >
              Reveal next opening
            </Button>
          )}

          {review.stage !== 'cue' && (
            <p
              lang="ar"
              dir="rtl"
              className={`${arabicFontClassName} wrap-anywhere text-xl leading-relaxed`}
            >
              {review.opening}
            </p>
          )}

          {review.stage === 'revealed' &&
            resultSchema.options.map((result) => (
              <Button
                ref={result === 'Recalled' ? focusReviewButton : undefined}
                key={result}
                onClick={() => {
                  if (save({ ...review.item, result }))
                    setReview({ ...review, stage: 'rated' })
                }}
              >
                {result}
              </Button>
            ))}

          <Button
            ref={review.stage === 'rated' ? focusReviewButton : undefined}
            variant="outline"
            onClick={() => {
              setReview(undefined)
              document.getElementById('study-analysis')?.focus()
            }}
          >
            Return to explanation
          </Button>
        </div>
      )}

      {error && (
        <p id="transition-error" role="alert">
          {error}
        </p>
      )}
    </details>
  )
}
