import { Button, IconButton } from '@scratch-pages/ui'
import { plannerPath } from '@prototype/src/app/account-location'
import { useEffect, useRef, useState } from 'react'
import type { useStudyMushaf } from '../mushaf/use-study-mushaf'
import {
  type StudyQuestion,
  studyPath,
} from '@prototype/src/features/study/study-question-client'
import { StudyQuestionEditor } from '../study-question-editor'
import { QuestionAnswer } from './question-answer'
import { QuestionLinks } from './question-links'
import { QuestionPassages } from './question-passages'
import { PassageLink } from '../reference-button'
import { getStudyPassageWord } from '@prototype/src/features/study/study-mushaf-location'
import { isQafHistory } from '../qaf-answer'
import { RemoveQuestion, type useQuestionRemoval } from './question-removal'
import type { useStudyQuestions } from '@prototype/src/features/study/use-study-questions'

export function QuestionDetail({
  accountId,
  detail,
  questions,
  comparing,
  mushaf,
  showOriginalPage,
  updateQuestion,
  removalActions,
  onFollowUp,
  onClose,
}: {
  readonly accountId: string
  readonly detail: StudyQuestion
  readonly questions: readonly StudyQuestion[] | undefined
  readonly comparing: boolean
  readonly mushaf: Pick<
    ReturnType<typeof useStudyMushaf>,
    'originStatus' | 'openPassage' | 'openOriginalPage' | 'cancelQuestionPage'
  >
  readonly showOriginalPage: boolean
  readonly updateQuestion: ReturnType<
    typeof useStudyQuestions
  >['updateQuestion']
  readonly removalActions: ReturnType<typeof useQuestionRemoval>
  readonly onFollowUp: ((trigger: HTMLButtonElement) => void) | undefined
  readonly onClose: (() => void) | undefined
}) {
  const { originStatus, openPassage, openOriginalPage } = mushaf
  const detailId = detail.id
  const [favouriteStatus, setFavouriteStatus] = useState<
    'idle' | 'saving' | 'failed'
  >('idle')
  const detailHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    setFavouriteStatus('idle')
    if (comparing) {
      const frame = requestAnimationFrame(() => detailHeading.current?.focus())

      return () => cancelAnimationFrame(frame)
    }

    if (detailId) detailHeading.current?.focus()

    return undefined
  }, [detailId, comparing])

  async function toggleFavourite(question: StudyQuestion) {
    setFavouriteStatus('saving')

    try {
      await updateQuestion(question, { favourite: !question.favourite })
      setFavouriteStatus('idle')
    } catch {
      setFavouriteStatus('failed')
    }
  }

  return (
    <section
      aria-labelledby="study-question-title"
      className="min-w-0 rounded-ui-card border border-ui-border bg-ui-surface p-4"
    >
      <h2
        id="study-question-title"
        className="wrap-anywhere font-ui-heading text-xl font-bold"
        ref={detailHeading}
        tabIndex={-1}
        dir="auto"
      >
        {detail.display_title ?? detail.question}
      </h2>

      {detail.reading?.[0] && (
        <a
          className="flex min-h-11 items-center text-ui-primary underline"
          href={`${plannerPath}?question=${detail.id}`}
        >
          Back to page {detail.reading[0].page} in Planner
        </a>
      )}

      {detail.answer?.trim() && (
        <a
          href={`${studyPath}?view=recall&question=${detail.id}`}
          className="inline-block min-h-11 py-2 text-ui-primary underline"
        >
          Practise this answer
        </a>
      )}

      {detail.display_title && (
        <p className="wrap-anywhere" dir="auto">
          {detail.question}
        </p>
      )}

      {detail.capture_details?.summary && (
        <p
          className="whitespace-pre-wrap wrap-anywhere font-semibold"
          dir="auto"
        >
          {isQafHistory(detail)
            ? detail.capture_details.summary.replace(
                / · Original edition · (?:Unknown|QUL 1405H|QUL 1421H|Quran Foundation 1441H)(?: · Imported · (?:QUL 1405H|QUL 1421H|Quran Foundation 1441H))?/u,
                '',
              )
            : detail.capture_details.summary}
        </p>
      )}

      <QuestionPassages
        accountId={accountId}
        detail={detail}
        opening={originStatus === 'loading'}
        openPassage={openPassage}
      />

      <QuestionAnswer
        detail={detail}
        renderLocation={(target) => {
          const passage =
            typeof target === 'string'
              ? detail.passages?.find(
                  (item) => getStudyPassageWord(item) === target,
                )
              : target

          if (!passage) return null

          return (
            <PassageLink
              action="Open passage"
              passage={passage}
              inline={Boolean(detail.capture_details?.sequence)}
              opening={originStatus === 'loading'}
              openPassage={openPassage}
            />
          )
        }}
        onUpdate={(support) =>
          updateQuestion(detail, { answer_support: support })
        }
      />

      {Boolean(detail.topics?.length) && (
        <ul aria-label="Topics" className="flex list-none flex-wrap gap-2 p-0">
          {detail.topics?.map((topic) => (
            <li
              key={topic}
              className="rounded-ui-control bg-ui-background px-2 py-1"
            >
              <bdi>{topic}</bdi>
            </li>
          ))}
        </ul>
      )}

      {detail.personal_note && (
        <section aria-label="Personal note">
          <h3 className="font-semibold">Personal note</h3>

          <p className="whitespace-pre-wrap wrap-anywhere" dir="auto">
            {detail.personal_note}
          </p>
        </section>
      )}

      {detail.image_data && detail.image_description && (
        <img
          src={detail.image_data}
          alt={detail.image_description}
          className="max-h-80 max-w-full object-contain"
        />
      )}

      <QuestionLinks detail={detail} questions={questions} />

      <fieldset
        aria-label="Question actions"
        className="mx-0 my-2 flex min-w-0 flex-wrap items-center gap-2 border-0 border-t border-solid border-ui-border p-0 pt-2 [&_form]:w-full"
      >
        <Button
          icon="add"
          variant="ghost"
          size="compact"
          disabled={!onFollowUp}
          onClick={(event) => onFollowUp?.(event.currentTarget)}
        >
          Add follow-up
        </Button>

        <IconButton
          icon="favourite"
          label="Favourite"
          aria-pressed={Boolean(detail.favourite)}
          disabled={favouriteStatus === 'saving'}
          onClick={() => void toggleFavourite(detail)}
        />

        {favouriteStatus === 'failed' && (
          <p role="alert">Could not change favourite. Try again.</p>
        )}

        <StudyQuestionEditor
          key={detail.id}
          question={detail}
          onStartEdit={() => mushaf.cancelQuestionPage(detail.id)}
          onUpdate={(changes) => updateQuestion(detail, changes)}
        />
      </fieldset>

      <RemoveQuestion actions={removalActions} detail={detail} />

      {showOriginalPage && detail.page !== null && (
        <Button
          variant="outline"
          disabled={originStatus === 'loading'}
          onClick={() => void openOriginalPage(detail)}
        >
          {originStatus === 'loading'
            ? 'Opening original page…'
            : 'Open original page'}
        </Button>
      )}

      {originStatus === 'failed' && (
        <p role="alert">Could not verify the original page. Try again.</p>
      )}

      {onClose && (
        <IconButton icon="close" label="Close question" onClick={onClose} />
      )}
    </section>
  )
}
