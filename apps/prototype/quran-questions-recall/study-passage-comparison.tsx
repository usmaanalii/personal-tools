import { useReadingEdition } from '../src/app/reading-settings'
import { Button, IconButton } from '@scratch-pages/ui'
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import type { WordReference } from '../src/features/mushaf/mushaf-source'
import { arabicFontClassName } from '../src/features/quran/arabic-presentation'
import {
  type ComparisonText,
  getComparisonMatches,
  loadComparisonText,
} from './study-comparison-text'
import {
  formatPassage,
  type StudyPassage,
} from '@prototype/src/features/study/study-passages'
import { StudySimilarPassages } from './study-similar-passages'

type PassagePair = readonly [StudyPassage, StudyPassage]
type ComparedTexts = readonly [ComparisonText, ComparisonText]
type ComparisonState = { readonly pair: PassagePair } & (
  | {
      readonly status: 'loading' | 'failed'
      readonly texts?: ComparedTexts | undefined
    }
  | { readonly status: 'ready'; readonly texts: ComparedTexts }
)

function getComparisonError({ pair, texts }: ComparisonState) {
  if (!texts) return 'Could not load the passage text.'

  const first = formatPassage(pair[0])
  const missing = first === texts[0].label ? formatPassage(pair[1]) : first

  return `Could not load passage ${missing}.`
}

function PassageText({
  text,
  matches,
  concealed,
  highlights,
}: {
  readonly text: ComparisonText
  readonly matches: ReadonlySet<WordReference> | undefined
  readonly concealed: boolean
  readonly highlights: readonly WordReference[] | undefined
}) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="grid min-w-0 content-start gap-2 border-t border-ui-border pt-2"
    >
      <h4
        id={headingId}
        className={
          highlights
            ? 'm-0 text-right font-serif text-base text-ui-primary'
            : 'm-0 font-semibold'
        }
      >
        <bdi>{text.label}</bdi>
      </h4>

      {text.aayahs.map((aayah) => (
        <p
          key={aayah.reference}
          lang="ar"
          dir="rtl"
          className={`${arabicFontClassName} m-0 wrap-anywhere ${highlights ? 'text-2xl leading-loose' : 'text-xl leading-relaxed'}`}
        >
          {aayah.words.map(({ ref, text: word }, index) => {
            const shared = matches?.has(ref) ?? true
            const highlighted = highlights?.includes(ref)

            return (
              <Fragment key={ref}>
                {index > 0 && ' '}

                {shared && !highlighted && word}

                {shared && highlighted && (
                  <mark className="bg-orange-200/60 text-ui-foreground underline decoration-ui-primary underline-offset-8">
                    {word}
                  </mark>
                )}

                {!shared && concealed && (
                  <span
                    role="img"
                    aria-label="Hidden word"
                    lang="en"
                    className="inline-block w-6 border-b-2 border-current"
                  />
                )}

                {!shared && !concealed && (
                  // biome-ignore lint/a11y/useSemanticElements: A fieldset cannot label an inline run of Qur’anic text.
                  <span role="group" aria-label="Different wording" lang="en">
                    <mark
                      lang="ar"
                      className={
                        highlighted
                          ? 'bg-orange-200/60 text-inherit underline decoration-2 underline-offset-4'
                          : 'bg-transparent text-inherit underline decoration-2 underline-offset-4'
                      }
                    >
                      {word}
                    </mark>
                  </span>
                )}
              </Fragment>
            )
          })}
        </p>
      ))}
    </section>
  )
}

export function ComparedPassages({
  texts,
  highlights,
}: {
  readonly texts: ComparedTexts
  readonly highlights?: readonly WordReference[]
}) {
  const [mode, setMode] = useState<'reading' | 'shown' | 'hidden'>(
    highlights ? 'reading' : 'shown',
  )
  const concealed = mode === 'hidden'
  const textId = useId()
  const matches = mode === 'reading' ? undefined : getComparisonMatches(texts)
  const labels = {
    reading: 'Show differences',
    shown: 'Hide differences',
    hidden: 'Reveal differences',
  }

  return (
    <>
      {!highlights && <p className="m-0 text-sm">Passage wording</p>}

      {mode !== 'reading' && (
        <p role="status" className="m-0 text-sm">
          {concealed
            ? 'Different words are hidden.'
            : 'Underlined words mark differences.'}
        </p>
      )}

      <Button
        className={
          highlights
            ? 'order-last self-center text-ui-primary!'
            : 'justify-self-start'
        }
        variant={highlights ? 'ghost' : 'outline'}
        aria-controls={textId}
        onClick={() => setMode(mode === 'shown' ? 'hidden' : 'shown')}
      >
        {labels[mode]}
      </Button>

      <div id={textId} className="grid gap-4 md:grid-cols-2">
        {texts.map((text, index) => (
          <PassageText
            key={text.label}
            text={text}
            matches={matches?.[index]}
            highlights={highlights}
            concealed={concealed}
          />
        ))}
      </div>
    </>
  )
}

function PassageSelect({
  label,
  value,
  other,
  passages,
  onSelect,
}: {
  readonly label: string
  readonly value: StudyPassage
  readonly other: StudyPassage
  readonly passages: readonly StudyPassage[]
  readonly onSelect: (passage: StudyPassage) => void
}) {
  const options = new Map(
    [...passages, value].map((passage) => [formatPassage(passage), passage]),
  )

  return (
    <label className="grid gap-1">
      {label}

      <select
        className="ui-field w-full"
        value={formatPassage(value)}
        onChange={(event) => {
          const passage = options.get(event.currentTarget.value)
          if (passage) onSelect(passage)
        }}
      >
        {[...options.keys()].map((reference) => (
          <option
            key={reference}
            value={reference}
            disabled={reference === formatPassage(other)}
          >
            {reference}
          </option>
        ))}
      </select>
    </label>
  )
}

export function StudyPassageComparison({
  passages,
}: {
  readonly passages: readonly StudyPassage[]
}) {
  const edition = useReadingEdition()
  const [first, second] = passages
  const [state, setState] = useState<ComparisonState>()
  const request = useRef<AbortController>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const focusHeading = useCallback((element: HTMLHeadingElement | null) => {
    heading.current = element
    element?.focus()
  }, [])

  useEffect(() => () => request.current?.abort(), [])

  async function compare(pair: PassagePair) {
    if (formatPassage(pair[0]) === formatPassage(pair[1])) return

    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const previous = state?.texts
    setState({ status: 'loading', pair, texts: previous })

    try {
      const texts = await loadComparisonText(
        pair[0],
        pair[1],
        controller.signal,
        edition,
      )
      if (!controller.signal.aborted) setState({ status: 'ready', pair, texts })
    } catch {
      if (!controller.signal.aborted)
        setState({ status: 'failed', pair, texts: previous })
    }
  }

  function close() {
    request.current?.abort()
    setState(undefined)
    trigger.current?.focus()
  }

  if (!first || !second) return null

  return (
    <div className="my-3 grid gap-3">
      <Button
        ref={trigger}
        className="justify-self-start"
        variant="ghost"
        size="compact"
        aria-expanded={Boolean(state)}
        onClick={() => {
          if (state) {
            close()
            return
          }

          void compare([first, second])
        }}
      >
        Compare passages
      </Button>

      {state && (
        <section aria-labelledby={headingId} className="grid gap-3">
          <h3
            id={headingId}
            tabIndex={-1}
            ref={focusHeading}
            className="m-0 text-lg font-semibold"
          >
            Compare passages
          </h3>

          {passages.length > 2 && (
            <div className="grid gap-2 md:grid-cols-2">
              <PassageSelect
                label="First passage"
                value={state.pair[0]}
                other={state.pair[1]}
                passages={passages}
                onSelect={(passage) => {
                  void compare([passage, state.pair[1]])
                }}
              />

              <PassageSelect
                label="Second passage"
                value={state.pair[1]}
                other={state.pair[0]}
                passages={passages}
                onSelect={(passage) => {
                  void compare([state.pair[0], passage])
                }}
              />
            </div>
          )}

          {state.status === 'loading' && (
            <p role="status">Loading passage text…</p>
          )}

          {state.status === 'failed' && (
            <div className="grid gap-2">
              <p role="alert">{getComparisonError(state)}</p>

              <Button
                icon="retry"
                size="compact"
                className="justify-self-start"
                variant="ghost"
                onClick={() => {
                  heading.current?.focus()
                  void compare(state.pair)
                }}
              >
                Retry comparison
              </Button>
            </div>
          )}

          {state.texts && (
            <ComparedPassages
              key={state.texts.map((text) => text.label).join('/')}
              texts={state.texts}
            />
          )}

          <StudySimilarPassages
            compared={state.pair}
            onSelect={(passage) => {
              void compare([state.pair[0], passage])
            }}
          />

          <IconButton
            icon="close"
            label="Close comparison"
            className="justify-self-start"
            onClick={close}
          />
        </section>
      )}
    </div>
  )
}
