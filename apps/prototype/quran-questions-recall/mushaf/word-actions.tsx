import { Button, IconButton } from '@scratch-pages/ui'
import { useState } from 'react'
import {
  getAayahReference,
  getVisibleStudyLocation,
} from '@prototype/src/features/study/study-mushaf-location'
import {
  getSavedAnswer,
  type StudyQuestion,
} from '@prototype/src/features/study/study-question-client'
import { ComparisonAnswer } from '../comparison-answer'
import { SavedAnswerText } from '../qaf-answer'
import { StudyAnswerSources, StudyQafEvidence } from '../study-answer-sources'
import { comparisonSchema } from '@prototype/src/features/study/qaf-comparison'
import { Excerpts } from './reading-comparison'
import { WordSheet } from './word-sheet'
import { SimilarWords } from './similar-words'
import type { Rate } from './protected-page'
import type { ComparisonSource } from '../study-comparison-text'
import { getSignInHref } from '@prototype/src/app/account-location'
import type {
  MushafPageProps,
  MushafWordActivation,
} from '@prototype/src/features/mushaf/mushaf-page'

function focusAction(button: HTMLButtonElement | null) {
  button?.focus({ preventScroll: true })
}

export function WordActions({
  word,
  source,
  questions,
  reading,
  onRate,
  recordMistake,
  onAsk,
  onClose,
}: {
  readonly word: MushafWordActivation
  readonly source: ComparisonSource
  readonly questions: readonly StudyQuestion[] | undefined
  readonly reading: MushafPageProps['reading']
  readonly onRate: Rate | undefined
  readonly recordMistake: MushafPageProps['onWordActivate']
  readonly onAsk: MushafPageProps['onWordActivate']
  readonly onClose: () => void
}) {
  const [action, choose] = useState<'find' | 'more' | StudyQuestion>()
  const reference = getAayahReference(word.ref)

  if (action === 'find')
    return (
      <SimilarWords
        word={word}
        source={source}
        onClose={onClose}
        reading={reading}
        questions={questions}
        onRate={onRate}
      />
    )

  if (action === 'more') {
    const items = questions?.filter((question) => {
      const data = question.capture_details?.comparison?.entry.data

      return (
        data?.left === reference ||
        data?.right === reference ||
        getVisibleStudyLocation(question, [word], source.edition)
      )
    })

    return (
      <WordSheet
        title={`Word actions · ${reference}`}
        word={word}
        onClose={onClose}
      >
        {items?.map((question) => (
          <Button
            key={question.id}
            variant="ghost"
            className="w-full justify-start! text-start text-ui-primary!"
            onClick={() => choose(question)}
          >
            Study <bdi>{question.question}</bdi>
          </Button>
        ))}

        {recordMistake ? (
          <Button
            variant="ghost"
            icon="alert"
            onClick={() => {
              onClose()
              recordMistake(word)
            }}
          >
            Log mistake
          </Button>
        ) : (
          <a
            className="flex min-h-11 items-center text-ui-primary underline"
            href={getSignInHref(new URL(window.location.href))}
          >
            Sign in to study or log mistakes
          </a>
        )}
      </WordSheet>
    )
  }

  if (action) {
    const saved = getSavedAnswer(action)
    const comparison = action.capture_details?.comparison

    return (
      <WordSheet title={`Study ${reference}`} word={word} onClose={onClose}>
        {!saved && (
          <p dir="rtl" lang="ar" className="m-0 text-2xl leading-loose">
            <mark className="bg-orange-200/60 text-ui-foreground underline decoration-ui-primary underline-offset-8">
              {word.text}
            </mark>
          </p>
        )}

        <h3 dir="auto" className="m-0 text-lg font-semibold">
          {action.question}
        </h3>

        <Takeaway question={action} />

        {questions
          ?.filter(
            (item) =>
              item.parent_id === action.id &&
              item.capture_details?.summary.includes(' · Correction to '),
          )
          .map((item) => (
            <section
              key={item.id}
              className="border-s-2 border-ui-primary ps-3"
            >
              <h4 className="my-1 font-semibold text-ui-primary">Correction</h4>

              <SavedAnswerText question={item} />
            </section>
          ))}

        {saved && (
          <ComparisonAnswer
            comparison={saved}
            support={action.answer_support}
            reader={{
              answer: action.answer,
              renderExcerpts: (pair) =>
                comparison && (
                  <Excerpts pair={pair} data={comparison.entry.data} />
                ),
            }}
          />
        )}
      </WordSheet>
    )
  }

  return (
    <fieldset
      aria-label="Word actions"
      className="absolute inset-x-0 bottom-[env(safe-area-inset-bottom)] mx-auto flex max-w-xl items-center gap-1 border-0 px-2 py-1 text-ui-primary [&_button]:px-2! [&_button]:text-inherit! [&_button]:focus-visible:-outline-offset-3"
    >
      <Button variant="ghost" ref={focusAction} onClick={() => choose('find')}>
        Find similar
      </Button>

      {onAsk ? (
        <Button
          variant="ghost"
          onClick={() => {
            onClose()
            onAsk(word)
          }}
        >
          Ask
        </Button>
      ) : (
        <a
          className="flex min-h-11 min-w-11 items-center justify-center font-semibold text-ui-primary"
          aria-label="Ask, sign in"
          href={getSignInHref(new URL(window.location.href))}
        >
          Ask
        </a>
      )}

      <IconButton
        className="ms-auto"
        icon="more"
        label="More actions"
        onClick={() => choose('more')}
      />

      <IconButton icon="close" label="Close selection" onClick={onClose} />
    </fieldset>
  )
}

function getTakeaway(text: StudyQuestion['answer']) {
  if (!text) return 'Unanswered'

  const line = text
    .split(/\r?\n/u)
    .find((part) => part.trim() && !/^\s*[#|]/u.test(part))

  if (!line) return undefined
  if (comparisonSchema.shape.answer.safeParse(line).success) return line

  const first = new Intl.Segmenter(undefined, { granularity: 'sentence' })
    .segment(line)
    .containing(0)

  const sentence = first?.segment.trim()
  const limit = comparisonSchema.shape.answer.maxLength

  if (!sentence || !limit || sentence.length <= limit) return sentence

  const excerpt = sentence.slice(0, limit).replace(/\s*\S+$/u, '')

  return excerpt ? `${excerpt}…` : undefined
}

function Takeaway({ question }: { readonly question: StudyQuestion }) {
  const [expanded, expand] = useState(false)
  const text = question.answer
  const takeaway = getTakeaway(text)
  const support = question.answer_support
  const works = question.capture_details?.qaf_works ?? []
  const imported = getSavedAnswer(question)
  const hasSources = Boolean(support?.sources.length || works.length)
  const summary = 'min-h-11 cursor-pointer py-2 font-semibold text-ui-primary'

  return (
    <>
      {takeaway && (
        <p dir="auto" className="my-2 wrap-anywhere">
          {takeaway}
        </p>
      )}

      {text && (text !== takeaway || question.capture_details?.qaf_layout) && (
        <details onToggle={(event) => expand(event.currentTarget.open)}>
          <summary className={summary}>Full answer</summary>

          {expanded && <SavedAnswerText question={question} />}
        </details>
      )}

      {!imported && support?.memory_cue && (
        <details>
          <summary className={summary}>Memory aid</summary>

          <p dir="auto">{support.memory_cue}</p>
        </details>
      )}

      {!imported && hasSources && (
        <details>
          <summary className={summary}>Sources and works</summary>

          {Boolean(support?.sources.length) && (
            <StudyAnswerSources support={support} />
          )}

          {works.length > 0 && <StudyQafEvidence works={works} />}
        </details>
      )}
    </>
  )
}
